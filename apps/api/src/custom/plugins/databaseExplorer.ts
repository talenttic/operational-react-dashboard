import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router, type Request, type Response } from "express";
import mysql from "mysql2/promise";
import { Pool as PgPool, type PoolClient } from "pg";
import type { AppUser } from "@shared";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import { FixedWindowRateLimiter } from "../../rateLimiter";

type DatabaseEngine = "sqlite" | "mysql" | "postgres";

type ConnectorStatus = "untested" | "healthy" | "failing";

type DatabaseConnectorRecord = {
  id: string;
  name: string;
  engine: DatabaseEngine;
  host: string | null;
  port: number | null;
  databaseName: string | null;
  username: string | null;
  path: string | null;
  sslMode: string | null;
  status: ConnectorStatus;
  lastTestedAt: string | null;
  lastTestMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

type ConnectorTestRecord = {
  id: string;
  connectorId: string;
  success: boolean;
  latencyMs: number;
  message: string;
  testedByUserId: string | null;
  testedByEmail: string | null;
  createdAt: string;
};

type ConnectorInput = {
  name: string;
  engine: DatabaseEngine;
  host: string | null;
  port: number | null;
  databaseName: string | null;
  username: string | null;
  path: string | null;
  sslMode: string | null;
  password: string | null;
};

type DatabaseAuditEvent = {
  id: string;
  timestamp: string;
  action: string;
  status: "success" | "failure";
  actorEmail: string | null;
  sourceIp: string;
  payload: Record<string, unknown>;
};

type PluginRequest = Request & { authUser?: AppUser };

const TEST_TIMEOUT_MS = 8_000;
const CONNECTOR_POOL_IDLE_MS = Math.min(
  Math.max(Number(process.env.DB_CONNECTOR_POOL_IDLE_MS ?? 600000) || 600000, 30_000),
  60 * 60 * 1000,
);
const QUERY_TIMEOUT_MS = Math.min(
  Math.max(Number(process.env.DB_CONNECTOR_QUERY_TIMEOUT_MS ?? 6000) || 6000, 500),
  60_000,
);
const RETRY_MAX = Math.min(Math.max(Number(process.env.DB_CONNECTOR_RETRY_MAX ?? 1) || 1, 0), 3);
const METADATA_CACHE_TTL_MS = Math.min(
  Math.max(Number(process.env.DB_CONNECTOR_METADATA_TTL_MS ?? 15000) || 15000, 1000),
  300_000,
);
const SLOW_QUERY_MS = Math.min(
  Math.max(Number(process.env.DB_CONNECTOR_SLOW_QUERY_MS ?? 1200) || 1200, 200),
  30_000,
);
const MUTATION_RATE_LIMIT_MAX = 40;
const MUTATION_RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_MUTATION_PAYLOAD_BYTES = 32 * 1024;
const MAX_MUTATION_FIELDS = 100;
const MAX_FILTER_LENGTH = 200;
const PROTECTED_TABLES = new Set([
  "app_settings",
  "roles",
  "permissions",
  "role_permissions",
  "user_roles",
  "file_permissions",
  "rbac_audit_logs",
  "activity_audit_logs",
  "audit_logs",
  "db_connectors",
  "db_connector_tests",
]);

const asEngine = (value: unknown): DatabaseEngine | null => {
  if (value === "sqlite" || value === "mysql" || value === "postgres") {
    return value;
  }
  return null;
};

const asNonEmpty = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const asPort = (value: unknown): number | null => {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  const int = Math.floor(parsed);
  if (int < 1 || int > 65535) {
    return null;
  }
  return int;
};

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
  let timeout: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error("Connection test timed out")), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
};

const deriveEncryptionKey = (sqlitePath: string): Buffer => {
  const configured = process.env.DB_CONNECTOR_ENCRYPTION_KEY?.trim();
  const material = configured && configured.length > 0 ? configured : `dev-key:${sqlitePath}`;
  return createHash("sha256").update(material).digest();
};

const encryptSecret = (plain: string | null, sqlitePath: string): string | null => {
  if (!plain) {
    return null;
  }
  const key = deriveEncryptionKey(sqlitePath);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
};

const decryptSecret = (encrypted: string | null, sqlitePath: string): string | null => {
  if (!encrypted) {
    return null;
  }
  const [ivRaw, tagRaw, cipherRaw] = encrypted.split(":");
  if (!ivRaw || !tagRaw || !cipherRaw) {
    return null;
  }
  try {
    const key = deriveEncryptionKey(sqlitePath);
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivRaw, "base64"));
    decipher.setAuthTag(Buffer.from(tagRaw, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(cipherRaw, "base64")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
};

class DatabaseExplorerAuditStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS activity_audit_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        category TEXT NOT NULL,
        action TEXT NOT NULL,
        status TEXT NOT NULL,
        actor_user_id TEXT,
        actor_email TEXT,
        actor_role TEXT,
        target_user_id TEXT,
        target_email TEXT,
        source_ip TEXT NOT NULL,
        payload TEXT NOT NULL
      );
    `);
  }

  record(input: {
    req: Request;
    actor?: AppUser;
    action: string;
    status: "success" | "failure";
    payload?: unknown;
  }) {
    this.db
      .prepare(
        `
          INSERT INTO activity_audit_logs (
            id,
            timestamp,
            category,
            action,
            status,
            actor_user_id,
            actor_email,
            actor_role,
            target_user_id,
            target_email,
            source_ip,
            payload
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `activity_${randomUUID()}`,
        new Date().toISOString(),
        "admin",
        input.action,
        input.status,
        input.actor?.id ?? null,
        input.actor?.email ?? null,
        input.actor?.role ?? null,
        null,
        null,
        input.req.ip ?? "",
        JSON.stringify(input.payload ?? {}),
      );
  }

  listConnectorEvents(connectorId: string, limit = 50): DatabaseAuditEvent[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            timestamp,
            action,
            status,
            actor_email AS actorEmail,
            source_ip AS sourceIp,
            payload
          FROM activity_audit_logs
          WHERE action IN (
            'db.connector.created',
            'db.connector.updated',
            'db.connector.deleted',
            'db.connector.tested',
            'db.row.created',
            'db.row.updated',
            'db.row.deleted'
          )
          ORDER BY timestamp DESC
          LIMIT ?
        `,
      )
      .all(safeLimit * 5) as Array<{
      id: string;
      timestamp: string;
      action: string;
      status: string;
      actorEmail: string | null;
      sourceIp: string;
      payload: string;
    }>;

    const events: DatabaseAuditEvent[] = [];
    for (const row of rows) {
      if (events.length >= safeLimit) {
        break;
      }
      let payload: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(row.payload) as unknown;
        payload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
      } catch {
        payload = {};
      }
      if (String(payload.connectorId ?? "") !== connectorId) {
        continue;
      }
      events.push({
        id: row.id,
        timestamp: row.timestamp,
        action: row.action,
        status: row.status === "failure" ? "failure" : "success",
        actorEmail: row.actorEmail,
        sourceIp: row.sourceIp,
        payload,
      });
    }

    return events;
  }
}

class DatabaseExplorerStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS db_connectors (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        engine TEXT NOT NULL,
        host TEXT,
        port INTEGER,
        database_name TEXT,
        username TEXT,
        path TEXT,
        ssl_mode TEXT,
        encrypted_secret TEXT,
        status TEXT NOT NULL,
        last_tested_at TEXT,
        last_test_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS db_connector_tests (
        id TEXT PRIMARY KEY,
        connector_id TEXT NOT NULL,
        success INTEGER NOT NULL,
        latency_ms INTEGER NOT NULL,
        message TEXT NOT NULL,
        tested_by_user_id TEXT,
        tested_by_email TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (connector_id) REFERENCES db_connectors(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_db_connectors_engine ON db_connectors(engine);
      CREATE INDEX IF NOT EXISTS idx_db_connector_tests_connector ON db_connector_tests(connector_id, created_at DESC);
    `);
  }

  private mapConnectorRow(row: {
    id: string;
    name: string;
    engine: string;
    host: string | null;
    port: number | null;
    databaseName: string | null;
    username: string | null;
    path: string | null;
    sslMode: string | null;
    status: string;
    lastTestedAt: string | null;
    lastTestMessage: string | null;
    createdAt: string;
    updatedAt: string;
  }): DatabaseConnectorRecord {
    return {
      id: row.id,
      name: row.name,
      engine: asEngine(row.engine) ?? "sqlite",
      host: row.host,
      port: row.port === null ? null : Number(row.port),
      databaseName: row.databaseName,
      username: row.username,
      path: row.path,
      sslMode: row.sslMode,
      status:
        row.status === "healthy" || row.status === "failing" ? row.status : "untested",
      lastTestedAt: row.lastTestedAt,
      lastTestMessage: row.lastTestMessage,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  listConnectors(): DatabaseConnectorRecord[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            engine,
            host,
            port,
            database_name AS databaseName,
            username,
            path,
            ssl_mode AS sslMode,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM db_connectors
          ORDER BY name ASC
        `,
      )
      .all() as Array<{
      id: string;
      name: string;
      engine: string;
      host: string | null;
      port: number | null;
      databaseName: string | null;
      username: string | null;
      path: string | null;
      sslMode: string | null;
      status: string;
      lastTestedAt: string | null;
      lastTestMessage: string | null;
      createdAt: string;
      updatedAt: string;
    }>;
    return rows.map((row) => this.mapConnectorRow(row));
  }

  getConnector(id: string): (DatabaseConnectorRecord & { encryptedSecret: string | null }) | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            engine,
            host,
            port,
            database_name AS databaseName,
            username,
            path,
            ssl_mode AS sslMode,
            encrypted_secret AS encryptedSecret,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM db_connectors
          WHERE id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          name: string;
          engine: string;
          host: string | null;
          port: number | null;
          databaseName: string | null;
          username: string | null;
          path: string | null;
          sslMode: string | null;
          encryptedSecret: string | null;
          status: string;
          lastTestedAt: string | null;
          lastTestMessage: string | null;
          createdAt: string;
          updatedAt: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      ...this.mapConnectorRow(row),
      encryptedSecret: row.encryptedSecret,
    };
  }

  createConnector(input: ConnectorInput, sqlitePath: string): DatabaseConnectorRecord {
    const now = new Date().toISOString();
    const id = `dbc_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO db_connectors (
            id, name, engine, host, port, database_name, username, path, ssl_mode,
            encrypted_secret, status, last_tested_at, last_test_message, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'untested', NULL, NULL, ?, ?)
        `,
      )
      .run(
        id,
        input.name,
        input.engine,
        input.host,
        input.port,
        input.databaseName,
        input.username,
        input.path,
        input.sslMode,
        encryptSecret(input.password, sqlitePath),
        now,
        now,
      );

    const created = this.getConnector(id);
    if (!created) {
      throw new Error("Failed to load created connector");
    }

    const { encryptedSecret: _encryptedSecret, ...publicRecord } = created;
    return publicRecord;
  }

  updateConnector(id: string, input: Partial<ConnectorInput>, sqlitePath: string): DatabaseConnectorRecord | null {
    const existing = this.getConnector(id);
    if (!existing) {
      return null;
    }

    const now = new Date().toISOString();
    const nextSecret =
      input.password === undefined
        ? existing.encryptedSecret
        : encryptSecret(input.password, sqlitePath);

    this.db
      .prepare(
        `
          UPDATE db_connectors
          SET
            name = ?,
            host = ?,
            port = ?,
            database_name = ?,
            username = ?,
            path = ?,
            ssl_mode = ?,
            encrypted_secret = ?,
            status = CASE WHEN status = 'untested' THEN status ELSE 'untested' END,
            updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        input.name ?? existing.name,
        input.host !== undefined ? input.host : existing.host,
        input.port !== undefined ? input.port : existing.port,
        input.databaseName !== undefined ? input.databaseName : existing.databaseName,
        input.username !== undefined ? input.username : existing.username,
        input.path !== undefined ? input.path : existing.path,
        input.sslMode !== undefined ? input.sslMode : existing.sslMode,
        nextSecret,
        now,
        id,
      );

    const updated = this.getConnector(id);
    if (!updated) {
      return null;
    }

    const { encryptedSecret: _encryptedSecret, ...publicRecord } = updated;
    return publicRecord;
  }

  deleteConnector(id: string): boolean {
    const result = this.db.prepare("DELETE FROM db_connectors WHERE id = ?").run(id);
    return Number(result.changes ?? 0) > 0;
  }

  recordTestResult(input: {
    connectorId: string;
    success: boolean;
    latencyMs: number;
    message: string;
    testedByUserId: string | null;
    testedByEmail: string | null;
  }) {
    const now = new Date().toISOString();

    this.db
      .prepare(
        `
          INSERT INTO db_connector_tests (
            id, connector_id, success, latency_ms, message, tested_by_user_id, tested_by_email, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `dbct_${randomUUID()}`,
        input.connectorId,
        input.success ? 1 : 0,
        Math.max(0, Math.floor(input.latencyMs)),
        input.message,
        input.testedByUserId,
        input.testedByEmail,
        now,
      );

    this.db
      .prepare(
        `
          UPDATE db_connectors
          SET
            status = ?,
            last_tested_at = ?,
            last_test_message = ?,
            updated_at = ?
          WHERE id = ?
        `,
      )
      .run(input.success ? "healthy" : "failing", now, input.message, now, input.connectorId);
  }

  listTests(connectorId: string, limit = 20): ConnectorTestRecord[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 100);
    return this.db
      .prepare(
        `
          SELECT
            id,
            connector_id AS connectorId,
            success,
            latency_ms AS latencyMs,
            message,
            tested_by_user_id AS testedByUserId,
            tested_by_email AS testedByEmail,
            created_at AS createdAt
          FROM db_connector_tests
          WHERE connector_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(connectorId, safeLimit)
      .map((row) => {
        const typed = row as {
          id: string;
          connectorId: string;
          success: number;
          latencyMs: number;
          message: string;
          testedByUserId: string | null;
          testedByEmail: string | null;
          createdAt: string;
        };
        return {
          id: typed.id,
          connectorId: typed.connectorId,
          success: typed.success === 1,
          latencyMs: Number(typed.latencyMs),
          message: typed.message,
          testedByUserId: typed.testedByUserId,
          testedByEmail: typed.testedByEmail,
          createdAt: typed.createdAt,
        } satisfies ConnectorTestRecord;
      });
  }
}

const storesByPath = new Map<string, DatabaseExplorerStore>();
const auditStoresByPath = new Map<string, DatabaseExplorerAuditStore>();

const getStore = (sqlitePath: string): DatabaseExplorerStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new DatabaseExplorerStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const getAuditStore = (sqlitePath: string): DatabaseExplorerAuditStore => {
  const existing = auditStoresByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new DatabaseExplorerAuditStore(sqlitePath);
  auditStoresByPath.set(sqlitePath, created);
  return created;
};

const getMetadataCache = (sqlitePath: string): DatabaseExplorerMetadataCache => {
  const existing = metadataCachesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new DatabaseExplorerMetadataCache(METADATA_CACHE_TTL_MS);
  metadataCachesByPath.set(sqlitePath, created);
  return created;
};

const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
  return value !== null && typeof value === "object" && !Array.isArray(value);
};

const isConnectorCreateBody = (value: unknown): value is Record<string, unknown> => {
  if (!isPlainRecord(value)) {
    return false;
  }
  return "engine" in value && "name" in value;
};

const isConnectorUpdateBody = (value: unknown): value is Record<string, unknown> => {
  return isPlainRecord(value);
};

const isRowMutationBody = (value: unknown): value is { values?: Record<string, unknown> } | Record<string, unknown> => {
  if (!isPlainRecord(value)) {
    return false;
  }
  if ("values" in value) {
    const record = value as { values?: unknown };
    return record.values === undefined || isPlainRecord(record.values);
  }
  return true;
};

const validateConnectorInput = (
  body: unknown,
  mode: "create" | "update",
): { ok: true; data: Partial<ConnectorInput> } | { ok: false; error: string } => {
  const source = (body ?? {}) as Record<string, unknown>;

  const engine = source.engine === undefined ? undefined : asEngine(source.engine);
  if (source.engine !== undefined && !engine) {
    return { ok: false, error: "engine must be one of sqlite|mysql|postgres" };
  }

  const name = source.name === undefined ? undefined : asNonEmpty(source.name);
  if (source.name !== undefined && !name) {
    return { ok: false, error: "name is required" };
  }

  const port = source.port === undefined ? undefined : asPort(source.port);
  if (source.port !== undefined && port === null && source.port !== null && source.port !== "") {
    return { ok: false, error: "port must be between 1 and 65535" };
  }

  const data: Partial<ConnectorInput> = {
    engine: engine ?? undefined,
    name: name ?? undefined,
    host: source.host === undefined ? undefined : asNonEmpty(source.host),
    port,
    databaseName: source.databaseName === undefined ? undefined : asNonEmpty(source.databaseName),
    username: source.username === undefined ? undefined : asNonEmpty(source.username),
    path: source.path === undefined ? undefined : asNonEmpty(source.path),
    sslMode: source.sslMode === undefined ? undefined : asNonEmpty(source.sslMode),
    password:
      source.password === undefined
        ? undefined
        : typeof source.password === "string"
          ? source.password
          : null,
  };

  if (mode === "create") {
    if (!data.engine || !data.name) {
      return { ok: false, error: "name and engine are required" };
    }

    if (data.engine === "sqlite" && !data.path) {
      return { ok: false, error: "sqlite connector requires path" };
    }

    if ((data.engine === "mysql" || data.engine === "postgres") && (!data.host || !data.databaseName || !data.username)) {
      return {
        ok: false,
        error: "mysql/postgres connectors require host, databaseName, and username",
      };
    }
  }

  return { ok: true, data };
};

const testConnectorConnection = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
): Promise<{ success: boolean; message: string; latencyMs: number }> => {
  const started = Date.now();

  try {
    if (connector.engine === "sqlite") {
      const targetPath = connector.path ?? "";
      if (!targetPath) {
        throw new Error("sqlite path is required");
      }
      await withTimeout(
        Promise.resolve().then(() => {
          const db = new DatabaseSync(targetPath);
          db.prepare("SELECT 1 as ok").get();
          db.close();
        }),
        TEST_TIMEOUT_MS,
      );
    }

    if (connector.engine === "mysql") {
      await withTimeout(
        (async () => {
          const pool = connectorPoolManager.getMySqlPool(connector, sqlitePath);
          const connection = await pool.getConnection();
          try {
            await connection.query("SELECT 1");
          } finally {
            connection.release();
          }
        })(),
        TEST_TIMEOUT_MS,
      );
    }

    if (connector.engine === "postgres") {
      await withTimeout(
        (async () => {
          const pool = connectorPoolManager.getPgPool(connector, sqlitePath);
          const client = await pool.connect();
          try {
            await client.query("SELECT 1");
          } finally {
            client.release();
          }
        })(),
        TEST_TIMEOUT_MS,
      );
    }

    const latencyMs = Date.now() - started;
    return {
      success: true,
      message: `${connector.engine} connection test passed`,
      latencyMs,
    };
  } catch (error) {
    const latencyMs = Date.now() - started;
    const message = error instanceof Error ? error.message : "Connection test failed";
    return { success: false, message, latencyMs };
  }
};

type DatabaseTableColumn = {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
};

type TableRowsResult = {
  rows: Array<Record<string, unknown>>;
  total: number;
  limit: number;
  offset: number;
};

type NormalizedPluginError = {
  status: number;
  code:
    | "connection_failed"
    | "permission_denied"
    | "constraint_violation"
    | "timeout"
    | "not_found"
    | "validation_failed";
  message: string;
};

type RequestValidationResult = { ok: true } | { ok: false; message: string };

type DatabaseConnectorAdapter = {
  engine: DatabaseEngine;
  connect: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
  ) => Promise<void>;
  ping: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
  ) => Promise<{ success: boolean; message: string; latencyMs: number }>;
  listSchemas: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
  ) => Promise<string[]>;
  listTables: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
    schema: string,
  ) => Promise<string[]>;
  listColumns: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
    schema: string,
    table: string,
  ) => Promise<DatabaseTableColumn[]>;
  listRows: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
    schema: string,
    table: string,
    options: { limit: number; offset: number; sortBy?: string; sortDir: "ASC" | "DESC"; filter?: string },
  ) => Promise<TableRowsResult>;
  createRow: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
    schema: string,
    table: string,
    values: Record<string, unknown>,
  ) => Promise<void>;
  updateRow: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
    schema: string,
    table: string,
    primaryKey: string,
    primaryKeyValue: string,
    values: Record<string, unknown>,
  ) => Promise<void>;
  deleteRow: (
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
    schema: string,
    table: string,
    primaryKey: string,
    primaryKeyValue: string,
  ) => Promise<void>;
};

type PoolEntry<T> = {
  pool: T;
  fingerprint: string;
  lastUsed: number;
};

type CacheEntry<T> = { value: T; expiresAt: number };

class DatabaseExplorerMetadataCache {
  private readonly ttlMs: number;
  private readonly entries = new Map<string, CacheEntry<unknown>>();

  constructor(ttlMs: number) {
    this.ttlMs = ttlMs;
  }

  getOrSet<T>(key: string, loader: () => Promise<T>): Promise<T> {
    const existing = this.entries.get(key);
    const now = Date.now();
    if (existing && existing.expiresAt > now) {
      return Promise.resolve(existing.value as T);
    }
    return loader().then((value) => {
      this.entries.set(key, { value, expiresAt: now + this.ttlMs });
      return value;
    });
  }

  invalidateByPrefix(prefix: string) {
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix)) {
        this.entries.delete(key);
      }
    }
  }

  invalidateAll() {
    this.entries.clear();
  }
}

class DatabaseConnectorPoolManager {
  private readonly mysqlPools = new Map<string, PoolEntry<mysql.Pool>>();
  private readonly pgPools = new Map<string, PoolEntry<PgPool>>();

  private cleanupPools() {
    const now = Date.now();
    for (const [key, entry] of this.mysqlPools.entries()) {
      if (now - entry.lastUsed > CONNECTOR_POOL_IDLE_MS) {
        entry.pool.end().catch(() => undefined);
        this.mysqlPools.delete(key);
      }
    }
    for (const [key, entry] of this.pgPools.entries()) {
      if (now - entry.lastUsed > CONNECTOR_POOL_IDLE_MS) {
        entry.pool.end().catch(() => undefined);
        this.pgPools.delete(key);
      }
    }
  }

  private buildFingerprint(
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
  ): string {
    const password = decryptSecret(connector.encryptedSecret, sqlitePath) ?? "";
    const raw = [
      connector.engine,
      connector.host ?? "",
      connector.port ?? "",
      connector.databaseName ?? "",
      connector.username ?? "",
      connector.sslMode ?? "",
      connector.path ?? "",
      password,
    ].join("|");
    return createHash("sha256").update(raw).digest("hex");
  }

  getMySqlPool(
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
  ): mysql.Pool {
    this.cleanupPools();
    const key = `${sqlitePath}:${connector.id}`;
    const fingerprint = this.buildFingerprint(connector, sqlitePath);
    const existing = this.mysqlPools.get(key);
    if (existing && existing.fingerprint === fingerprint) {
      existing.lastUsed = Date.now();
      return existing.pool;
    }
    if (existing) {
      existing.pool.end().catch(() => undefined);
      this.mysqlPools.delete(key);
    }
    const password = decryptSecret(connector.encryptedSecret, sqlitePath) ?? "";
    const pool = mysql.createPool({
      host: connector.host ?? undefined,
      port: connector.port ?? 3306,
      user: connector.username ?? undefined,
      password,
      database: connector.databaseName ?? undefined,
      ssl: connector.sslMode === "require" ? {} : undefined,
      waitForConnections: true,
      connectionLimit: 4,
      enableKeepAlive: true,
    });
    this.mysqlPools.set(key, { pool, fingerprint, lastUsed: Date.now() });
    return pool;
  }

  getPgPool(
    connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
    sqlitePath: string,
  ): PgPool {
    this.cleanupPools();
    const key = `${sqlitePath}:${connector.id}`;
    const fingerprint = this.buildFingerprint(connector, sqlitePath);
    const existing = this.pgPools.get(key);
    if (existing && existing.fingerprint === fingerprint) {
      existing.lastUsed = Date.now();
      return existing.pool;
    }
    if (existing) {
      existing.pool.end().catch(() => undefined);
      this.pgPools.delete(key);
    }
    const password = decryptSecret(connector.encryptedSecret, sqlitePath) ?? "";
    const pool = new PgPool({
      host: connector.host ?? undefined,
      port: connector.port ?? 5432,
      user: connector.username ?? undefined,
      password,
      database: connector.databaseName ?? undefined,
      ssl: connector.sslMode === "require" ? { rejectUnauthorized: false } : undefined,
      max: 4,
      idleTimeoutMillis: CONNECTOR_POOL_IDLE_MS,
      connectionTimeoutMillis: TEST_TIMEOUT_MS,
    });
    this.pgPools.set(key, { pool, fingerprint, lastUsed: Date.now() });
    return pool;
  }
}

const connectorPoolManager = new DatabaseConnectorPoolManager();
const metadataCachesByPath = new Map<string, DatabaseExplorerMetadataCache>();

const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const isSafeIdentifier = (value: string): boolean => SAFE_IDENTIFIER_PATTERN.test(value);

const quoteIdentifier = (value: string, engine: DatabaseEngine): string => {
  if (!isSafeIdentifier(value)) {
    throw new Error(`Unsupported identifier '${value}'. Use letters, numbers, and underscores only.`);
  }
  if (engine === "mysql") {
    return `\`${value}\``;
  }
  return `"${value}"`;
};

const parseLimit = (raw: unknown): number => {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return 50;
  }
  return Math.min(Math.max(Math.floor(parsed), 1), 200);
};

const parseOffset = (raw: unknown): number => {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.max(Math.floor(parsed), 0);
};

const parseSortDirection = (raw: unknown): "ASC" | "DESC" => {
  if (typeof raw !== "string") {
    return "ASC";
  }
  return raw.trim().toLowerCase() === "desc" ? "DESC" : "ASC";
};

const parseFilter = (raw: unknown): string => {
  if (typeof raw !== "string") {
    return "";
  }
  return raw.trim().slice(0, MAX_FILTER_LENGTH);
};

const validateRequest = (
  validator: (req: Request) => RequestValidationResult,
  options?: { code?: string; message?: string },
) =>
  (req: Request, res: Response, next: () => void) => {
    const result = validator(req);
    if (result.ok) {
      next();
      return;
    }
    res.status(400).json({
      ok: false,
      error: result.message,
      errorInfo: {
        code: options?.code ?? "validation_failed",
        message: options?.message ?? result.message,
      },
    });
  };

const combineValidators = (
  ...validators: Array<(req: Request) => RequestValidationResult>
) =>
  (req: Request): RequestValidationResult => {
    for (const validator of validators) {
      const result = validator(req);
      if (!result.ok) {
        return result;
      }
    }
    return { ok: true };
  };

const requireParam = (param: string, label: string): ((req: Request) => RequestValidationResult) =>
  (req: Request) => {
    const raw = String(req.params[param] ?? "").trim();
    if (!raw) {
      return { ok: false, message: `${label} is required` };
    }
    return { ok: true };
  };

const requireIdentifierParam = (param: string, label: string): ((req: Request) => RequestValidationResult) =>
  (req: Request) => {
    const raw = String(req.params[param] ?? "").trim();
    if (!raw) {
      return { ok: false, message: `${label} is required` };
    }
    if (!isSafeIdentifier(raw)) {
      return { ok: false, message: `${label} must be a safe identifier` };
    }
    return { ok: true };
  };

const requirePkParam = (param: string, label: string): ((req: Request) => RequestValidationResult) =>
  (req: Request) => {
    const raw = String(req.params[param] ?? "").trim();
    if (!raw) {
      return { ok: false, message: `${label} is required` };
    }
    if (raw.length > 256) {
      return { ok: false, message: `${label} is too long` };
    }
    return { ok: true };
  };

const validateSchemaQuery = (req: Request): RequestValidationResult => {
  const schema = req.query.schema;
  if (schema === undefined || schema === null || schema === "") {
    return { ok: true };
  }
  if (typeof schema !== "string" || !isSafeIdentifier(schema.trim())) {
    return { ok: false, message: "schema must be a safe identifier" };
  }
  return { ok: true };
};

const validateLimitQuery = (param: string, min: number, max: number) =>
  (req: Request): RequestValidationResult => {
    const raw = req.query[param];
    if (raw === undefined || raw === null || raw === "") {
      return { ok: true };
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return { ok: false, message: `${param} must be a number` };
    }
    if (parsed < min || parsed > max) {
      return { ok: false, message: `${param} must be between ${min} and ${max}` };
    }
    return { ok: true };
  };

const validateSortQuery = (req: Request): RequestValidationResult => {
  const sortBy = req.query.sortBy;
  if (sortBy !== undefined && sortBy !== null && sortBy !== "") {
    if (typeof sortBy !== "string" || !isSafeIdentifier(sortBy.trim())) {
      return { ok: false, message: "sortBy must be a safe identifier" };
    }
  }
  const sortDir = req.query.sortDir;
  if (sortDir !== undefined && sortDir !== null && sortDir !== "") {
    if (typeof sortDir !== "string") {
      return { ok: false, message: "sortDir must be a string" };
    }
    const normalized = sortDir.trim().toLowerCase();
    if (normalized !== "asc" && normalized !== "desc") {
      return { ok: false, message: "sortDir must be asc or desc" };
    }
  }
  return { ok: true };
};

const validateFilterQueryValue = (req: Request): RequestValidationResult => {
  const filter = req.query.filter;
  if (filter !== undefined && filter !== null && filter !== "") {
    if (typeof filter !== "string") {
      return { ok: false, message: "filter must be a string" };
    }
    if (filter.length > MAX_FILTER_LENGTH) {
      return { ok: false, message: `filter exceeds ${MAX_FILTER_LENGTH} characters` };
    }
  }
  return { ok: true };
};

const validateRowsQuery = combineValidators(
  validateSchemaQuery,
  validateLimitQuery("limit", 1, 200),
  validateLimitQuery("offset", 0, 1_000_000),
  validateSortQuery,
  validateFilterQueryValue,
);

const validateMutationPayload = (value: unknown): Record<string, unknown> => {
  if (!isPlainRecord(value)) {
    throw new Error("validation_failed: values must be an object");
  }
  const keys = Object.keys(value);
  if (keys.length > MAX_MUTATION_FIELDS) {
    throw new Error(`validation_failed: maximum ${MAX_MUTATION_FIELDS} fields are allowed`);
  }
  const sizeBytes = Buffer.byteLength(JSON.stringify(value), "utf8");
  if (sizeBytes > MAX_MUTATION_PAYLOAD_BYTES) {
    throw new Error(
      `validation_failed: payload exceeds ${MAX_MUTATION_PAYLOAD_BYTES} bytes`,
    );
  }
  return value;
};

const normalizePluginError = (
  error: unknown,
  fallbackMessage: string,
): NormalizedPluginError => {
  const rawMessage = error instanceof Error ? error.message : fallbackMessage;
  const message = rawMessage.trim() || fallbackMessage;
  const lower = message.toLowerCase();

  if (lower.includes("row not found") || lower.includes("connector not found")) {
    return { status: 404, code: "not_found", message };
  }
  if (lower.includes("timed out") || lower.includes("timeout")) {
    return { status: 504, code: "timeout", message };
  }
  if (lower.includes("permission denied") || lower.includes("access denied")) {
    return { status: 403, code: "permission_denied", message };
  }
  if (
    lower.includes("constraint") ||
    lower.includes("foreign key") ||
    lower.includes("unique")
  ) {
    return { status: 409, code: "constraint_violation", message };
  }
  if (lower.includes("connection") || lower.includes("econn") || lower.includes("enotfound")) {
    return { status: 502, code: "connection_failed", message };
  }
  return { status: 400, code: "validation_failed", message };
};

const sendPluginError = (res: Response, error: unknown, fallbackMessage: string) => {
  const normalized = normalizePluginError(error, fallbackMessage);
  res.status(normalized.status).json({
    ok: false,
    error: normalized.message,
    errorInfo: {
      code: normalized.code,
      message: normalized.message,
    },
  });
};

const runConnectorOperation = async <T>(
  input: {
    connectorId: string;
    engine: DatabaseEngine;
    operation: string;
    fn: () => Promise<T>;
  },
): Promise<T> => {
  let lastError: unknown = null;
  const attempts = RETRY_MAX + 1;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const started = Date.now();
    try {
      const result = await withTimeout(input.fn(), QUERY_TIMEOUT_MS);
      const durationMs = Date.now() - started;
      if (durationMs >= SLOW_QUERY_MS) {
        console.info(
          JSON.stringify({
            event: "db.connector.slow_query",
            connectorId: input.connectorId,
            engine: input.engine,
            operation: input.operation,
            durationMs,
          }),
        );
      }
      console.info(
        JSON.stringify({
          event: "db.connector.operation",
          connectorId: input.connectorId,
          engine: input.engine,
          operation: input.operation,
          status: "success",
          attempt,
          durationMs,
        }),
      );
      return result;
    } catch (error) {
      lastError = error;
      const normalized = normalizePluginError(error, "connector operation failed");
      const durationMs = Date.now() - started;
      console.info(
        JSON.stringify({
          event: "db.connector.operation",
          connectorId: input.connectorId,
          engine: input.engine,
          operation: input.operation,
          status: "failure",
          code: normalized.code,
          attempt,
          durationMs,
        }),
      );
      const retryable = normalized.code === "connection_failed" || normalized.code === "timeout";
      if (!retryable || attempt >= attempts) {
        throw error;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("connector operation failed");
};

const normalizeSchema = (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  rawSchema: unknown,
): string => {
  const schema = typeof rawSchema === "string" ? rawSchema.trim() : "";
  if (schema.length > 0) {
    return schema;
  }
  if (connector.engine === "postgres") {
    return "public";
  }
  if (connector.engine === "mysql") {
    return connector.databaseName ?? "";
  }
  return "main";
};

const assertReadableTarget = (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  table: string,
  schema: string,
) => {
  if (!isSafeIdentifier(table)) {
    throw new Error("table must use letters, numbers, and underscores only");
  }
  if (connector.engine !== "sqlite" && !isSafeIdentifier(schema)) {
    throw new Error("schema must use letters, numbers, and underscores only");
  }
};

const ensureSchemaExistsForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
) => {
  const availableSchemas = await listSchemasForConnector(connector, sqlitePath);
  if (!availableSchemas.includes(schema)) {
    throw new Error(`schema '${schema}' is not available for connector '${connector.name}'`);
  }
};

const withMySqlConnection = async <T>(
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  run: (connection: mysql.PoolConnection) => Promise<T>,
): Promise<T> => {
  const pool = connectorPoolManager.getMySqlPool(connector, sqlitePath);
  const connection = await pool.getConnection();
  try {
    return await run(connection);
  } finally {
    connection.release();
  }
};

const withPgClient = async <T>(
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  run: (client: PoolClient) => Promise<T>,
): Promise<T> => {
  const pool = connectorPoolManager.getPgPool(connector, sqlitePath);
  const client = await pool.connect();
  try {
    return await run(client);
  } finally {
    client.release();
  }
};

const listSchemasForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
): Promise<string[]> => {
  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const rows = db
        .prepare("PRAGMA database_list")
        .all() as Array<{ name?: string }>;
      const names = rows
        .map((row) => (typeof row.name === "string" ? row.name : "main"))
        .filter((name, index, source) => source.indexOf(name) === index);
      return names.length > 0 ? names : ["main"];
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    const schema = connector.databaseName?.trim() ?? "";
    return schema ? [schema] : [];
  }

  return withPgClient(connector, sqlitePath, async (client) => {
    const result = await client.query(
      `
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name NOT IN ('information_schema', 'pg_catalog')
        ORDER BY schema_name
      `,
    );
    return result.rows
      .map((row) => String(row.schema_name ?? "").trim())
      .filter((schema) => schema.length > 0);
  });
};

const listTablesForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
): Promise<string[]> => {
  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const schemaPrefix = schema === "main" ? "" : `${quoteIdentifier(schema, "sqlite")}.`;
      const rows = db
        .prepare(
          `
            SELECT name
            FROM ${schemaPrefix}sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
            ORDER BY name
          `,
        )
        .all() as Array<{ name?: string }>;
      return rows
        .map((row) => (typeof row.name === "string" ? row.name : ""))
        .filter((name) => name.length > 0);
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    return withMySqlConnection(connector, sqlitePath, async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT table_name AS name
          FROM information_schema.tables
          WHERE table_schema = ?
          ORDER BY table_name
        `,
        [schema],
      );
      return (rows as Array<{ name?: string }>)
        .map((row) => (typeof row.name === "string" ? row.name : ""))
        .filter((name) => name.length > 0);
    });
  }

  return withPgClient(connector, sqlitePath, async (client) => {
    const result = await client.query(
      `
        SELECT table_name AS name
        FROM information_schema.tables
        WHERE table_schema = $1 AND table_type = 'BASE TABLE'
        ORDER BY table_name
      `,
      [schema],
    );
    return result.rows
      .map((row) => String(row.name ?? "").trim())
      .filter((name) => name.length > 0);
  });
};

const listColumnsForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
  table: string,
): Promise<DatabaseTableColumn[]> => {
  assertReadableTarget(connector, table, schema);

  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const qualified = schema === "main" ? quoteIdentifier(table, "sqlite") : `${quoteIdentifier(schema, "sqlite")}.${quoteIdentifier(table, "sqlite")}`;
      const rows = db
        .prepare(`PRAGMA table_info(${qualified})`)
        .all() as Array<{
        name?: string;
        type?: string;
        notnull?: number;
        dflt_value?: string | null;
        pk?: number;
      }>;
      return rows.map((row) => ({
        name: typeof row.name === "string" ? row.name : "",
        type: typeof row.type === "string" ? row.type : "TEXT",
        nullable: Number(row.notnull ?? 0) === 0,
        defaultValue: row.dflt_value ?? null,
        isPrimaryKey: Number(row.pk ?? 0) > 0,
      }));
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    return withMySqlConnection(connector, sqlitePath, async (connection) => {
      const [rows] = await connection.query(
        `
          SELECT
            c.column_name AS name,
            c.data_type AS type,
            c.is_nullable AS isNullable,
            c.column_default AS defaultValue,
            CASE WHEN c.column_key = 'PRI' THEN 1 ELSE 0 END AS isPrimaryKey
          FROM information_schema.columns c
          WHERE c.table_schema = ? AND c.table_name = ?
          ORDER BY c.ordinal_position
        `,
        [schema, table],
      );
      return (rows as Array<Record<string, unknown>>).map((row) => ({
        name: String(row.name ?? ""),
        type: String(row.type ?? "text"),
        nullable: String(row.isNullable ?? "YES") === "YES",
        defaultValue: row.defaultValue === null ? null : String(row.defaultValue),
        isPrimaryKey: Number(row.isPrimaryKey ?? 0) === 1,
      }));
    });
  }

  return withPgClient(connector, sqlitePath, async (client) => {
    const primaryKeys = await client.query(
      `
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        INNER JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
        WHERE tc.constraint_type = 'PRIMARY KEY'
          AND tc.table_schema = $1
          AND tc.table_name = $2
      `,
      [schema, table],
    );
    const primarySet = new Set(primaryKeys.rows.map((row) => String(row.column_name)));

    const result = await client.query(
      `
        SELECT
          column_name AS name,
          data_type AS type,
          is_nullable AS "isNullable",
          column_default AS "defaultValue"
        FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = $2
        ORDER BY ordinal_position
      `,
      [schema, table],
    );

    return result.rows.map((row) => ({
      name: String(row.name ?? ""),
      type: String(row.type ?? "text"),
      nullable: String(row.isNullable ?? "YES") === "YES",
      defaultValue: row.defaultValue === null ? null : String(row.defaultValue),
      isPrimaryKey: primarySet.has(String(row.name ?? "")),
    }));
  });
};

const listRowsForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
  table: string,
  options: { limit: number; offset: number; sortBy?: string; sortDir: "ASC" | "DESC"; filter?: string },
): Promise<TableRowsResult> => {
  const columns = await listColumnsForConnector(connector, sqlitePath, schema, table);
  if (columns.length === 0) {
    return { rows: [], total: 0, limit: options.limit, offset: options.offset };
  }

  const columnNames = columns.map((column) => column.name).filter((name) => isSafeIdentifier(name));
  const preferredSort = typeof options.sortBy === "string" && columnNames.includes(options.sortBy)
    ? options.sortBy
    : columns.find((column) => column.isPrimaryKey)?.name ?? columnNames[0] ?? columns[0]?.name ?? "id";
  if (!isSafeIdentifier(preferredSort)) {
    throw new Error("Unable to determine safe sort column");
  }

  const normalizedFilter = (options.filter ?? "").trim();
  const hasFilter = normalizedFilter.length > 0;

  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const tableRef = schema === "main"
        ? quoteIdentifier(table, "sqlite")
        : `${quoteIdentifier(schema, "sqlite")}.${quoteIdentifier(table, "sqlite")}`;
      const filterParams = hasFilter ? columnNames.map(() => `%${normalizedFilter.toLowerCase()}%`) : [];
      const whereClause = hasFilter
        ? `WHERE ${columnNames.map((column) => `LOWER(CAST(${quoteIdentifier(column, "sqlite")} AS TEXT)) LIKE ?`).join(" OR ")}`
        : "";
      const countRow = db
        .prepare(`SELECT COUNT(*) AS total FROM ${tableRef} ${whereClause}`)
        .get(...filterParams) as { total?: number } | undefined;
      const rows = db
        .prepare(
          `
            SELECT *
            FROM ${tableRef}
            ${whereClause}
            ORDER BY ${quoteIdentifier(preferredSort, "sqlite")} ${options.sortDir}
            LIMIT ? OFFSET ?
          `,
        )
        .all(...filterParams, options.limit, options.offset) as Array<Record<string, unknown>>;
      return {
        rows,
        total: Number(countRow?.total ?? 0),
        limit: options.limit,
        offset: options.offset,
      };
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    return withMySqlConnection(connector, sqlitePath, async (connection) => {
      const tableRef = `${quoteIdentifier(schema, "mysql")}.${quoteIdentifier(table, "mysql")}`;
      const filterParams = hasFilter ? columnNames.map(() => `%${normalizedFilter.toLowerCase()}%`) : [];
      const whereClause = hasFilter
        ? `WHERE ${columnNames.map((column) => `LOWER(CAST(${quoteIdentifier(column, "mysql")} AS CHAR)) LIKE ?`).join(" OR ")}`
        : "";
      const [countRows] = await connection.query(
        `SELECT COUNT(*) AS total FROM ${tableRef} ${whereClause}`,
        filterParams,
      );
      const count = Number((countRows as Array<{ total?: number }>)[0]?.total ?? 0);
      const rowParams = hasFilter
        ? [...filterParams, options.limit, options.offset]
        : [options.limit, options.offset];
      const [rows] = await connection.query(
        `
          SELECT *
          FROM ${tableRef}
          ${whereClause}
          ORDER BY ${quoteIdentifier(preferredSort, "mysql")} ${options.sortDir}
          LIMIT ? OFFSET ?
        `,
        rowParams,
      );
      return {
        rows: rows as Array<Record<string, unknown>>,
        total: count,
        limit: options.limit,
        offset: options.offset,
      };
    });
  }

  return withPgClient(connector, sqlitePath, async (client) => {
    const tableRef = `${quoteIdentifier(schema, "postgres")}.${quoteIdentifier(table, "postgres")}`;
    const whereParts = hasFilter
      ? columnNames.map((column, index) => `CAST(${quoteIdentifier(column, "postgres")} AS TEXT) ILIKE $${index + 1}`)
      : [];
    const whereClause = hasFilter ? `WHERE ${whereParts.join(" OR ")}` : "";
    const filterParams = hasFilter ? columnNames.map(() => `%${normalizedFilter}%`) : [];
    const countResult = await client.query(
      `SELECT COUNT(*) AS total FROM ${tableRef} ${whereClause}`,
      filterParams,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);
    const limitParamIndex = filterParams.length + 1;
    const offsetParamIndex = filterParams.length + 2;
    const rowsResult = await client.query(
      `
        SELECT *
        FROM ${tableRef}
        ${whereClause}
        ORDER BY ${quoteIdentifier(preferredSort, "postgres")} ${options.sortDir}
        LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
      `,
      [...filterParams, options.limit, options.offset],
    );
    return {
      rows: rowsResult.rows as Array<Record<string, unknown>>,
      total,
      limit: options.limit,
      offset: options.offset,
    };
  });
};

const ensureTableIsMutable = (table: string) => {
  if (PROTECTED_TABLES.has(table.toLowerCase())) {
    throw new Error(`table '${table}' is protected and cannot be modified`);
  }
};

const normalizeMutationValues = (input: unknown, columns: DatabaseTableColumn[]) => {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const allowed = new Set(columns.map((column) => column.name));
  const next: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(source)) {
    if (!isSafeIdentifier(key)) {
      throw new Error(`invalid column '${key}'`);
    }
    if (!allowed.has(key)) {
      throw new Error(`unknown column '${key}'`);
    }
    if (value !== undefined) {
      next[key] = value;
    }
  }

  return next;
};

const getPrimaryKeyColumn = (columns: DatabaseTableColumn[]): DatabaseTableColumn | null => {
  return columns.find((column) => column.isPrimaryKey) ?? null;
};

const getRowByPrimaryKey = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
  table: string,
  primaryKey: string,
  primaryKeyValue: string,
): Promise<Record<string, unknown> | null> => {
  assertReadableTarget(connector, table, schema);
  if (!isSafeIdentifier(primaryKey)) {
    throw new Error("invalid primary key column");
  }

  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const tableRef = schema === "main"
        ? quoteIdentifier(table, "sqlite")
        : `${quoteIdentifier(schema, "sqlite")}.${quoteIdentifier(table, "sqlite")}`;
      const row = db
        .prepare(
          `SELECT * FROM ${tableRef} WHERE ${quoteIdentifier(primaryKey, "sqlite")} = ? LIMIT 1`,
        )
        .get(primaryKeyValue) as Record<string, unknown> | undefined;
      return row ?? null;
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    return withMySqlConnection(connector, sqlitePath, async (connection) => {
      const tableRef = `${quoteIdentifier(schema, "mysql")}.${quoteIdentifier(table, "mysql")}`;
      const [rows] = await connection.query(
        `SELECT * FROM ${tableRef} WHERE ${quoteIdentifier(primaryKey, "mysql")} = ? LIMIT 1`,
        [primaryKeyValue],
      );
      const list = rows as Array<Record<string, unknown>>;
      return list[0] ?? null;
    });
  }

  return withPgClient(connector, sqlitePath, async (client) => {
    const tableRef = `${quoteIdentifier(schema, "postgres")}.${quoteIdentifier(table, "postgres")}`;
    const result = await client.query(
      `SELECT * FROM ${tableRef} WHERE ${quoteIdentifier(primaryKey, "postgres")} = $1 LIMIT 1`,
      [primaryKeyValue],
    );
    return (result.rows[0] as Record<string, unknown> | undefined) ?? null;
  });
};

const createRowForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
  table: string,
  values: Record<string, unknown>,
) => {
  assertReadableTarget(connector, table, schema);
  ensureTableIsMutable(table);

  const columns = await listColumnsForConnector(connector, sqlitePath, schema, table);
  const payload = normalizeMutationValues(values, columns);
  const keys = Object.keys(payload);
  if (keys.length === 0) {
    throw new Error("values payload must contain at least one valid column");
  }

  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const tableRef = schema === "main"
        ? quoteIdentifier(table, "sqlite")
        : `${quoteIdentifier(schema, "sqlite")}.${quoteIdentifier(table, "sqlite")}`;
      const columnSql = keys.map((key) => quoteIdentifier(key, "sqlite")).join(", ");
      const valuesSql = keys.map(() => "?").join(", ");
      db.exec("BEGIN TRANSACTION");
      db.prepare(`INSERT INTO ${tableRef} (${columnSql}) VALUES (${valuesSql})`).run(
        ...(keys.map((key) => payload[key]) as any[]),
      );
      db.exec("COMMIT");
      return;
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // no-op rollback safety
      }
      throw error;
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    await withMySqlConnection(connector, sqlitePath, async (connection) => {
      const tableRef = `${quoteIdentifier(schema, "mysql")}.${quoteIdentifier(table, "mysql")}`;
      const columnSql = keys.map((key) => quoteIdentifier(key, "mysql")).join(", ");
      const valuesSql = keys.map(() => "?").join(", ");
      await connection.beginTransaction();
      try {
        await connection.query(
          `INSERT INTO ${tableRef} (${columnSql}) VALUES (${valuesSql})`,
          keys.map((key) => payload[key]),
        );
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    });
    return;
  }

  await withPgClient(connector, sqlitePath, async (client) => {
    const tableRef = `${quoteIdentifier(schema, "postgres")}.${quoteIdentifier(table, "postgres")}`;
    const columnSql = keys.map((key) => quoteIdentifier(key, "postgres")).join(", ");
    const valuesSql = keys.map((_, index) => `$${index + 1}`).join(", ");
    await client.query("BEGIN");
    try {
      await client.query(
        `INSERT INTO ${tableRef} (${columnSql}) VALUES (${valuesSql})`,
        keys.map((key) => payload[key]),
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
};

const updateRowForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
  table: string,
  primaryKey: string,
  primaryKeyValue: string,
  values: Record<string, unknown>,
) => {
  assertReadableTarget(connector, table, schema);
  ensureTableIsMutable(table);
  if (!isSafeIdentifier(primaryKey)) {
    throw new Error("invalid primary key column");
  }

  const columns = await listColumnsForConnector(connector, sqlitePath, schema, table);
  const payload = normalizeMutationValues(values, columns);
  delete payload[primaryKey];
  const keys = Object.keys(payload);
  if (keys.length === 0) {
    throw new Error("values payload must contain at least one mutable column");
  }

  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const tableRef = schema === "main"
        ? quoteIdentifier(table, "sqlite")
        : `${quoteIdentifier(schema, "sqlite")}.${quoteIdentifier(table, "sqlite")}`;
      const setSql = keys.map((key) => `${quoteIdentifier(key, "sqlite")} = ?`).join(", ");
      db.exec("BEGIN TRANSACTION");
      const result = db.prepare(
        `UPDATE ${tableRef} SET ${setSql} WHERE ${quoteIdentifier(primaryKey, "sqlite")} = ?`,
      ).run(...(keys.map((key) => payload[key]) as any[]), primaryKeyValue);
      if (Number(result.changes ?? 0) === 0) {
        throw new Error("row not found");
      }
      db.exec("COMMIT");
      return;
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // no-op rollback safety
      }
      throw error;
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    await withMySqlConnection(connector, sqlitePath, async (connection) => {
      const tableRef = `${quoteIdentifier(schema, "mysql")}.${quoteIdentifier(table, "mysql")}`;
      const setSql = keys.map((key) => `${quoteIdentifier(key, "mysql")} = ?`).join(", ");
      await connection.beginTransaction();
      try {
        const [result] = await connection.query(
          `UPDATE ${tableRef} SET ${setSql} WHERE ${quoteIdentifier(primaryKey, "mysql")} = ?`,
          [...keys.map((key) => payload[key]), primaryKeyValue],
        );
        const affected = Number((result as { affectedRows?: number }).affectedRows ?? 0);
        if (affected === 0) {
          throw new Error("row not found");
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    });
    return;
  }

  await withPgClient(connector, sqlitePath, async (client) => {
    const tableRef = `${quoteIdentifier(schema, "postgres")}.${quoteIdentifier(table, "postgres")}`;
    const setSql = keys.map((key, index) => `${quoteIdentifier(key, "postgres")} = $${index + 1}`).join(", ");
    await client.query("BEGIN");
    try {
      const result = await client.query(
        `UPDATE ${tableRef} SET ${setSql} WHERE ${quoteIdentifier(primaryKey, "postgres")} = $${keys.length + 1}`,
        [...keys.map((key) => payload[key]), primaryKeyValue],
      );
      if (Number(result.rowCount ?? 0) === 0) {
        throw new Error("row not found");
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
};

const deleteRowForConnector = async (
  connector: DatabaseConnectorRecord & { encryptedSecret: string | null },
  sqlitePath: string,
  schema: string,
  table: string,
  primaryKey: string,
  primaryKeyValue: string,
) => {
  assertReadableTarget(connector, table, schema);
  ensureTableIsMutable(table);
  if (!isSafeIdentifier(primaryKey)) {
    throw new Error("invalid primary key column");
  }

  if (connector.engine === "sqlite") {
    const targetPath = connector.path ?? "";
    if (!targetPath) {
      throw new Error("sqlite path is required");
    }
    const db = new DatabaseSync(targetPath);
    try {
      const tableRef = schema === "main"
        ? quoteIdentifier(table, "sqlite")
        : `${quoteIdentifier(schema, "sqlite")}.${quoteIdentifier(table, "sqlite")}`;
      db.exec("BEGIN TRANSACTION");
      const result = db.prepare(
        `DELETE FROM ${tableRef} WHERE ${quoteIdentifier(primaryKey, "sqlite")} = ?`,
      ).run(primaryKeyValue);
      if (Number(result.changes ?? 0) === 0) {
        throw new Error("row not found");
      }
      db.exec("COMMIT");
      return;
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // no-op rollback safety
      }
      throw error;
    } finally {
      db.close();
    }
  }

  if (connector.engine === "mysql") {
    await withMySqlConnection(connector, sqlitePath, async (connection) => {
      const tableRef = `${quoteIdentifier(schema, "mysql")}.${quoteIdentifier(table, "mysql")}`;
      await connection.beginTransaction();
      try {
        const [result] = await connection.query(
          `DELETE FROM ${tableRef} WHERE ${quoteIdentifier(primaryKey, "mysql")} = ?`,
          [primaryKeyValue],
        );
        const affected = Number((result as { affectedRows?: number }).affectedRows ?? 0);
        if (affected === 0) {
          throw new Error("row not found");
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    });
    return;
  }

  await withPgClient(connector, sqlitePath, async (client) => {
    const tableRef = `${quoteIdentifier(schema, "postgres")}.${quoteIdentifier(table, "postgres")}`;
    await client.query("BEGIN");
    try {
      const result = await client.query(
        `DELETE FROM ${tableRef} WHERE ${quoteIdentifier(primaryKey, "postgres")} = $1`,
        [primaryKeyValue],
      );
      if (Number(result.rowCount ?? 0) === 0) {
        throw new Error("row not found");
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
};

const CONNECTOR_ADAPTERS: Record<DatabaseEngine, DatabaseConnectorAdapter> = {
  sqlite: {
    engine: "sqlite",
    connect: async (connector) => {
      const targetPath = connector.path ?? "";
      if (!targetPath) {
        throw new Error("sqlite path is required");
      }
      const db = new DatabaseSync(targetPath);
      db.prepare("SELECT 1").get();
      db.close();
    },
    ping: testConnectorConnection,
    listSchemas: listSchemasForConnector,
    listTables: listTablesForConnector,
    listColumns: listColumnsForConnector,
    listRows: listRowsForConnector,
    createRow: createRowForConnector,
    updateRow: updateRowForConnector,
    deleteRow: deleteRowForConnector,
  },
  mysql: {
    engine: "mysql",
    connect: async (connector, sqlitePath) => {
      const pool = connectorPoolManager.getMySqlPool(connector, sqlitePath);
      const connection = await pool.getConnection();
      connection.release();
    },
    ping: testConnectorConnection,
    listSchemas: listSchemasForConnector,
    listTables: listTablesForConnector,
    listColumns: listColumnsForConnector,
    listRows: listRowsForConnector,
    createRow: createRowForConnector,
    updateRow: updateRowForConnector,
    deleteRow: deleteRowForConnector,
  },
  postgres: {
    engine: "postgres",
    connect: async (connector, sqlitePath) => {
      const pool = connectorPoolManager.getPgPool(connector, sqlitePath);
      const client = await pool.connect();
      client.release();
    },
    ping: testConnectorConnection,
    listSchemas: listSchemasForConnector,
    listTables: listTablesForConnector,
    listColumns: listColumnsForConnector,
    listRows: listRowsForConnector,
    createRow: createRowForConnector,
    updateRow: updateRowForConnector,
    deleteRow: deleteRowForConnector,
  },
};

const getConnectorAdapter = (engine: DatabaseEngine): DatabaseConnectorAdapter => CONNECTOR_ADAPTERS[engine];

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);
  const auditStore = getAuditStore(context.sqlitePath);
  const metadataCache = getMetadataCache(context.sqlitePath);
  const mutationLimiter = new FixedWindowRateLimiter(
    MUTATION_RATE_LIMIT_MAX,
    MUTATION_RATE_LIMIT_WINDOW_MS,
  );

  const mutationRateLimit = (req: PluginRequest, res: Response, next: () => void) => {
    const actor = req.authUser?.id ?? req.ip ?? "unknown";
    const connectorId = String(req.params.id ?? "none");
    const result = mutationLimiter.consume(`${actor}:${connectorId}`);
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: "Too many database mutation requests",
        errorInfo: {
          code: "db_mutation_rate_limit",
          message: "Too many database mutation requests",
        },
      });
      return;
    }
    next();
  };

  router.get("/connectors", context.guards.permission("db.connectors:list"), (_req, res) => {
    res.json({ data: store.listConnectors() });
  });

  router.post(
    "/connectors",
    context.guards.permission("db.connectors:create"),
    context.validateBody(isConnectorCreateBody, {
      code: "db_connector_create_invalid",
      message: "Connector payload is invalid",
      allowUndefinedBody: false,
    }),
    (req: PluginRequest, res) => {
    const parsed = validateConnectorInput(req.body, "create");
    if (!parsed.ok || !parsed.data.engine || !parsed.data.name) {
      res.status(400).json({ ok: false, error: parsed.ok ? "Invalid payload" : parsed.error });
      return;
    }

    try {
      const created = store.createConnector(
        {
          name: parsed.data.name,
          engine: parsed.data.engine,
          host: parsed.data.host ?? null,
          port: parsed.data.port ?? null,
          databaseName: parsed.data.databaseName ?? null,
          username: parsed.data.username ?? null,
          path: parsed.data.path ?? null,
          sslMode: parsed.data.sslMode ?? null,
          password: parsed.data.password ?? null,
        },
        context.sqlitePath,
      );

      auditStore.record({
        req,
        actor: req.authUser,
        action: "db.connector.created",
        status: "success",
        payload: {
          connectorId: created.id,
          engine: created.engine,
          name: created.name,
        },
      });

      res.status(201).json({ ok: true, data: created, meta: { actor: req.authUser?.email ?? null } });
      metadataCache.invalidateByPrefix(`connector:${created.id}`);
    } catch (error) {
      auditStore.record({
        req,
        actor: req.authUser,
        action: "db.connector.created",
        status: "failure",
        payload: {
          error: error instanceof Error ? error.message : "connector_create_failed",
        },
      });
      sendPluginError(res, error, "Unable to create connector");
    }
    },
  );

  router.put(
    "/connectors/:id",
    context.guards.permission("db.connectors:update"),
    validateRequest(requireParam("id", "connector id"), {
      code: "db_connector_update_invalid",
      message: "Connector id is required",
    }),
    context.validateBody(isConnectorUpdateBody, {
      code: "db_connector_update_invalid",
      message: "Connector update payload is invalid",
      allowUndefinedBody: false,
    }),
    (req: PluginRequest, res) => {
    const id = String(req.params.id ?? "").trim();
    const parsed = validateConnectorInput(req.body, "update");
    if (!parsed.ok) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }

    try {
      const updated = store.updateConnector(id, parsed.data, context.sqlitePath);
      if (!updated) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }

      auditStore.record({
        req,
        actor: req.authUser,
        action: "db.connector.updated",
        status: "success",
        payload: {
          connectorId: updated.id,
          engine: updated.engine,
          name: updated.name,
        },
      });

      res.json({ ok: true, data: updated });
      metadataCache.invalidateByPrefix(`connector:${updated.id}`);
    } catch (error) {
      auditStore.record({
        req,
        actor: req.authUser,
        action: "db.connector.updated",
        status: "failure",
        payload: {
          connectorId: id,
          error: error instanceof Error ? error.message : "connector_update_failed",
        },
      });
      sendPluginError(res, error, "Unable to update connector");
    }
    },
  );

  router.delete(
    "/connectors/:id",
    context.guards.permission("db.connectors:delete"),
    validateRequest(requireParam("id", "connector id"), {
      code: "db_connector_delete_invalid",
      message: "Connector id is required",
    }),
    (req: PluginRequest, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = store.getConnector(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: "connector not found" });
      return;
    }

    try {
      if (!store.deleteConnector(id)) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }

      auditStore.record({
        req,
        actor: req.authUser,
        action: "db.connector.deleted",
        status: "success",
        payload: {
          connectorId: existing.id,
          engine: existing.engine,
          name: existing.name,
        },
      });

    res.json({ ok: true });
    metadataCache.invalidateByPrefix(`connector:${existing.id}`);
    } catch (error) {
      auditStore.record({
        req,
        actor: req.authUser,
        action: "db.connector.deleted",
        status: "failure",
        payload: {
          connectorId: id,
          error: error instanceof Error ? error.message : "connector_delete_failed",
        },
      });
      sendPluginError(res, error, "Unable to delete connector");
    }
  });

  router.post(
    "/connectors/:id/test",
    context.guards.permission("db.connectors:test"),
    validateRequest(requireParam("id", "connector id"), {
      code: "db_connector_test_invalid",
      message: "Connector id is required",
    }),
    async (req: PluginRequest, res) => {
    const id = String(req.params.id ?? "").trim();
    const connector = store.getConnector(id);
    if (!connector) {
      res.status(404).json({ ok: false, error: "connector not found" });
      return;
    }

    const adapter = getConnectorAdapter(connector.engine);
    const testResult = await runConnectorOperation({
      connectorId: connector.id,
      engine: connector.engine,
      operation: "ping",
      fn: () => adapter.ping(connector, context.sqlitePath),
    });
    store.recordTestResult({
      connectorId: connector.id,
      success: testResult.success,
      latencyMs: testResult.latencyMs,
      message: testResult.message,
      testedByUserId: req.authUser?.id ?? null,
      testedByEmail: req.authUser?.email ?? null,
    });

    auditStore.record({
      req,
      actor: req.authUser,
      action: "db.connector.tested",
      status: testResult.success ? "success" : "failure",
      payload: {
        connectorId: connector.id,
        engine: connector.engine,
        latencyMs: testResult.latencyMs,
        message: testResult.message,
      },
    });

    res.status(testResult.success ? 200 : 502).json({
      ok: testResult.success,
      data: {
        connectorId: connector.id,
        ...testResult,
      },
    });
    metadataCache.invalidateByPrefix(`connector:${connector.id}`);
  });

  router.get(
    "/connectors/:id/test-history",
    context.guards.permission("db.connectors:list"),
    validateRequest(
      combineValidators(
        requireParam("id", "connector id"),
        validateLimitQuery("limit", 1, 100),
      ),
      { code: "db_connector_tests_invalid", message: "Connector test history query is invalid" },
    ),
    (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const limit = Number(req.query.limit ?? 20);
    res.json({ data: store.listTests(id, Number.isFinite(limit) ? limit : 20) });
  });

  router.get(
    "/connectors/:id/schemas",
    context.guards.permission("db.explorer:list"),
    validateRequest(requireParam("id", "connector id"), {
      code: "db_schemas_invalid",
      message: "Connector id is required",
    }),
    async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const connector = store.getConnector(id);
    if (!connector) {
      res.status(404).json({ ok: false, error: "connector not found" });
      return;
    }

    try {
      const adapter = getConnectorAdapter(connector.engine);
      const cacheKey = `connector:${connector.id}:schemas`;
      const schemas = await metadataCache.getOrSet(cacheKey, () =>
        runConnectorOperation({
          connectorId: connector.id,
          engine: connector.engine,
          operation: "listSchemas",
          fn: () => adapter.listSchemas(connector, context.sqlitePath),
        }),
      );
      res.json({ data: schemas });
    } catch (error) {
      sendPluginError(res, error, "Unable to list schemas");
    }
  });

  router.get(
    "/connectors/:id/tables",
    context.guards.permission("db.explorer:list"),
    validateRequest(
      combineValidators(requireParam("id", "connector id"), validateSchemaQuery),
      { code: "db_tables_invalid", message: "Table query is invalid" },
    ),
    async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const connector = store.getConnector(id);
    if (!connector) {
      res.status(404).json({ ok: false, error: "connector not found" });
      return;
    }

    const schema = normalizeSchema(connector, req.query.schema);

    try {
      await ensureSchemaExistsForConnector(connector, context.sqlitePath, schema);
      const adapter = getConnectorAdapter(connector.engine);
      const cacheKey = `connector:${connector.id}:tables:${schema}`;
      const tables = await metadataCache.getOrSet(cacheKey, () =>
        runConnectorOperation({
          connectorId: connector.id,
          engine: connector.engine,
          operation: "listTables",
          fn: () => adapter.listTables(connector, context.sqlitePath, schema),
        }),
      );
      res.json({ data: { schema, tables } });
    } catch (error) {
      sendPluginError(res, error, "Unable to list tables");
    }
  });

  router.get(
    "/connectors/:id/tables/:table/columns",
    context.guards.permission("db.explorer:read"),
    validateRequest(
      combineValidators(
        requireParam("id", "connector id"),
        requireIdentifierParam("table", "table"),
        validateSchemaQuery,
      ),
      { code: "db_columns_invalid", message: "Column query is invalid" },
    ),
    async (req, res) => {
      const id = String(req.params.id ?? "").trim();
      const table = String(req.params.table ?? "").trim();
      const connector = store.getConnector(id);
      if (!connector) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }

      const schema = normalizeSchema(connector, req.query.schema);

      try {
        await ensureSchemaExistsForConnector(connector, context.sqlitePath, schema);
        const adapter = getConnectorAdapter(connector.engine);
        const cacheKey = `connector:${connector.id}:columns:${schema}:${table}`;
        const columns = await metadataCache.getOrSet(cacheKey, () =>
          runConnectorOperation({
            connectorId: connector.id,
            engine: connector.engine,
            operation: "listColumns",
            fn: () => adapter.listColumns(connector, context.sqlitePath, schema, table),
          }),
        );
        res.json({ data: { schema, table, columns } });
      } catch (error) {
        sendPluginError(res, error, "Unable to list columns");
      }
    },
  );

  router.get(
    "/connectors/:id/tables/:table/rows",
    context.guards.permission("db.explorer:read"),
    validateRequest(
      combineValidators(
        requireParam("id", "connector id"),
        requireIdentifierParam("table", "table"),
        validateRowsQuery,
      ),
      { code: "db_rows_invalid", message: "Row query is invalid" },
    ),
    async (req, res) => {
      const id = String(req.params.id ?? "").trim();
      const table = String(req.params.table ?? "").trim();
      const connector = store.getConnector(id);
      if (!connector) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }

      const schema = normalizeSchema(connector, req.query.schema);
      const limit = parseLimit(req.query.limit);
      const offset = parseOffset(req.query.offset);
      const sortBy = typeof req.query.sortBy === "string" ? req.query.sortBy.trim() : undefined;
      const sortDir = parseSortDirection(req.query.sortDir);
      const filter = parseFilter(req.query.filter);

      try {
        await ensureSchemaExistsForConnector(connector, context.sqlitePath, schema);
        const adapter = getConnectorAdapter(connector.engine);
        const result = await runConnectorOperation({
          connectorId: connector.id,
          engine: connector.engine,
          operation: "listRows",
          fn: () =>
            adapter.listRows(connector, context.sqlitePath, schema, table, {
              limit,
              offset,
              sortBy,
              sortDir,
              filter,
            }),
        });
        res.json({ data: { schema, table, ...result } });
      } catch (error) {
        sendPluginError(res, error, "Unable to list rows");
      }
    },
  );

  router.post(
    "/connectors/:id/tables/:table/rows",
    context.guards.permission("db.explorer:create"),
    validateRequest(
      combineValidators(
        requireParam("id", "connector id"),
        requireIdentifierParam("table", "table"),
        validateSchemaQuery,
      ),
      { code: "db_row_create_invalid", message: "Row create parameters are invalid" },
    ),
    mutationRateLimit,
    context.validateBody(isRowMutationBody, {
      code: "db_row_create_invalid",
      message: "Row create payload must be an object",
      allowUndefinedBody: false,
    }),
    async (req: PluginRequest, res) => {
      const id = String(req.params.id ?? "").trim();
      const table = String(req.params.table ?? "").trim();
      const connector = store.getConnector(id);
      if (!connector) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }

      const schema = normalizeSchema(connector, req.query.schema);
      const values = validateMutationPayload(
        ((req.body ?? {}) as Record<string, unknown>).values ?? req.body,
      );

      try {
        await ensureSchemaExistsForConnector(connector, context.sqlitePath, schema);
        const adapter = getConnectorAdapter(connector.engine);
        await runConnectorOperation({
          connectorId: connector.id,
          engine: connector.engine,
          operation: "createRow",
          fn: () => adapter.createRow(connector, context.sqlitePath, schema, table, values),
        });
        auditStore.record({
          req,
          actor: req.authUser,
          action: "db.row.created",
          status: "success",
          payload: {
            connectorId: connector.id,
            engine: connector.engine,
            schema,
            table,
            keys: Object.keys(values),
          },
        });
        res.status(201).json({ ok: true });
        metadataCache.invalidateByPrefix(`connector:${connector.id}:tables`);
        metadataCache.invalidateByPrefix(`connector:${connector.id}:columns`);
      } catch (error) {
        auditStore.record({
          req,
          actor: req.authUser,
          action: "db.row.created",
          status: "failure",
          payload: {
            connectorId: connector.id,
            engine: connector.engine,
            schema,
            table,
            error: error instanceof Error ? error.message : "create_failed",
          },
        });
        sendPluginError(res, error, "Unable to create row");
      }
    },
  );

  router.put(
    "/connectors/:id/tables/:table/rows/:pk",
    context.guards.permission("db.explorer:update"),
    validateRequest(
      combineValidators(
        requireParam("id", "connector id"),
        requireIdentifierParam("table", "table"),
        requirePkParam("pk", "pk"),
        validateSchemaQuery,
      ),
      { code: "db_row_update_invalid", message: "Row update parameters are invalid" },
    ),
    mutationRateLimit,
    context.validateBody(isRowMutationBody, {
      code: "db_row_update_invalid",
      message: "Row update payload must be an object",
      allowUndefinedBody: false,
    }),
    async (req: PluginRequest, res) => {
      const id = String(req.params.id ?? "").trim();
      const table = String(req.params.table ?? "").trim();
      const pkValue = String(req.params.pk ?? "").trim();
      const connector = store.getConnector(id);
      if (!connector) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }

      const schema = normalizeSchema(connector, req.query.schema);
      let primaryKeyName: string | null = null;
      try {
        await ensureSchemaExistsForConnector(connector, context.sqlitePath, schema);
        const adapter = getConnectorAdapter(connector.engine);
        const columns = await metadataCache.getOrSet(
          `connector:${connector.id}:columns:${schema}:${table}`,
          () =>
            runConnectorOperation({
              connectorId: connector.id,
              engine: connector.engine,
              operation: "listColumns",
              fn: () => adapter.listColumns(connector, context.sqlitePath, schema, table),
            }),
        );
        const primary = getPrimaryKeyColumn(columns);
        if (!primary) {
          res.status(400).json({ ok: false, error: "table does not have a supported primary key" });
          return;
        }
        primaryKeyName = primary.name;

        const values = validateMutationPayload(
          ((req.body ?? {}) as Record<string, unknown>).values ?? req.body,
        );
        const before = await getRowByPrimaryKey(
          connector,
          context.sqlitePath,
          schema,
          table,
          primary.name,
          pkValue,
        );

        await runConnectorOperation({
          connectorId: connector.id,
          engine: connector.engine,
          operation: "updateRow",
          fn: () =>
            adapter.updateRow(
              connector,
              context.sqlitePath,
              schema,
              table,
              primary.name,
              pkValue,
              values,
            ),
        });
        const after = await getRowByPrimaryKey(
          connector,
          context.sqlitePath,
          schema,
          table,
          primary.name,
          pkValue,
        );
        auditStore.record({
          req,
          actor: req.authUser,
          action: "db.row.updated",
          status: "success",
          payload: {
            connectorId: connector.id,
            engine: connector.engine,
            schema,
            table,
            primaryKey: primary.name,
            primaryKeyValue: pkValue,
            before,
            after,
          },
        });
        res.json({ ok: true, data: after });
        metadataCache.invalidateByPrefix(`connector:${connector.id}:columns`);
      } catch (error) {
        auditStore.record({
          req,
          actor: req.authUser,
          action: "db.row.updated",
          status: "failure",
          payload: {
            connectorId: connector.id,
            engine: connector.engine,
            schema,
            table,
            primaryKey: primaryKeyName,
            primaryKeyValue: pkValue,
            error: error instanceof Error ? error.message : "update_failed",
          },
        });
        sendPluginError(res, error, "Unable to update row");
      }
    },
  );

  router.delete(
    "/connectors/:id/tables/:table/rows/:pk",
    context.guards.permission("db.explorer:delete"),
    validateRequest(
      combineValidators(
        requireParam("id", "connector id"),
        requireIdentifierParam("table", "table"),
        requirePkParam("pk", "pk"),
        validateSchemaQuery,
      ),
      { code: "db_row_delete_invalid", message: "Row delete parameters are invalid" },
    ),
    mutationRateLimit,
    async (req: PluginRequest, res) => {
      const id = String(req.params.id ?? "").trim();
      const table = String(req.params.table ?? "").trim();
      const pkValue = String(req.params.pk ?? "").trim();
      const connector = store.getConnector(id);
      if (!connector) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }

      const schema = normalizeSchema(connector, req.query.schema);
      let primaryKeyName: string | null = null;
      try {
        await ensureSchemaExistsForConnector(connector, context.sqlitePath, schema);
        const adapter = getConnectorAdapter(connector.engine);
        const columns = await metadataCache.getOrSet(
          `connector:${connector.id}:columns:${schema}:${table}`,
          () =>
            runConnectorOperation({
              connectorId: connector.id,
              engine: connector.engine,
              operation: "listColumns",
              fn: () => adapter.listColumns(connector, context.sqlitePath, schema, table),
            }),
        );
        const primary = getPrimaryKeyColumn(columns);
        if (!primary) {
          res.status(400).json({ ok: false, error: "table does not have a supported primary key" });
          return;
        }
        primaryKeyName = primary.name;

        const before = await getRowByPrimaryKey(
          connector,
          context.sqlitePath,
          schema,
          table,
          primary.name,
          pkValue,
        );

        await runConnectorOperation({
          connectorId: connector.id,
          engine: connector.engine,
          operation: "deleteRow",
          fn: () =>
            adapter.deleteRow(
              connector,
              context.sqlitePath,
              schema,
              table,
              primary.name,
              pkValue,
            ),
        });
        auditStore.record({
          req,
          actor: req.authUser,
          action: "db.row.deleted",
          status: "success",
          payload: {
            connectorId: connector.id,
            engine: connector.engine,
            schema,
            table,
            primaryKey: primary.name,
            primaryKeyValue: pkValue,
            before,
          },
        });
        res.json({ ok: true });
        metadataCache.invalidateByPrefix(`connector:${connector.id}:tables`);
      } catch (error) {
        auditStore.record({
          req,
          actor: req.authUser,
          action: "db.row.deleted",
          status: "failure",
          payload: {
            connectorId: connector.id,
            engine: connector.engine,
            schema,
            table,
            primaryKey: primaryKeyName,
            primaryKeyValue: pkValue,
            error: error instanceof Error ? error.message : "delete_failed",
          },
        });
        sendPluginError(res, error, "Unable to delete row");
      }
    },
  );

  router.get(
    "/connectors/:id/audit-events",
    context.guards.permission("db.explorer:read"),
    validateRequest(
      combineValidators(
        requireParam("id", "connector id"),
        validateLimitQuery("limit", 1, 100),
      ),
      { code: "db_audit_invalid", message: "Audit query is invalid" },
    ),
    (req, res) => {
      const id = String(req.params.id ?? "").trim();
      const connector = store.getConnector(id);
      if (!connector) {
        res.status(404).json({ ok: false, error: "connector not found" });
        return;
      }
      const limitRaw = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(limitRaw) ? limitRaw : 50;
      res.json({ data: auditStore.listConnectorEvents(connector.id, limit) });
    },
  );

  return router;
};

export const databaseExplorerApiPlugin: ApiPluginDefinition = {
  id: "database-explorer",
  mountPath: "/plugin/database-explorer",
  register: (app, context) => {
    app.use("/plugin/database-explorer", buildRouter(context));
  },
};
