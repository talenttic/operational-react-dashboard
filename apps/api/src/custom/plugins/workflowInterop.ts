import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router, type Request } from "express";
import type { AppUser } from "@shared";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type InteropProvider = "n8n";
type DispatchStatus =
  | "queued"
  | "dispatched"
  | "acknowledged"
  | "running"
  | "completed"
  | "failed"
  | "dead_letter";

type InteropProfile = {
  id: string;
  name: string;
  provider: InteropProvider;
  webhookUrl: string;
  authMode: "none" | "bearer" | "api_key";
  authHeaderName: string | null;
  status: "untested" | "healthy" | "failing";
  lastTestedAt: string | null;
  lastTestMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

type InteropDispatch = {
  id: string;
  providerProfileId: string;
  idempotencyKey: string;
  correlationId: string;
  eventType: string;
  status: DispatchStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
};

type InteropDispatchStored = InteropDispatch & {
  payloadJson: string;
};

type InteropDeadLetter = {
  id: string;
  dispatchId: string;
  providerProfileId: string;
  failureReason: string;
  replayHistory: Array<Record<string, unknown>>;
  operatorActions: Array<Record<string, unknown>>;
  createdAt: string;
  updatedAt: string;
};

type InteropCallbackEvent = {
  id: string;
  providerProfileId: string;
  dispatchId: string;
  status: string;
  signatureValid: boolean;
  checkpoint: string | null;
  providerRunId: string | null;
  error: string | null;
  createdAt: string;
  sourceIp: string;
};

type PluginRequest = Request & { authUser?: AppUser };
const CALLBACK_MAX_SKEW_MS = 5 * 60 * 1000;
const RETRY_BASE_DELAY_MS = 30_000;
const MAX_RETRY_CONCURRENCY = 10;
type CircuitState = { consecutiveFailures: number; openUntil: number };
const outboundCircuitByProvider = new Map<string, CircuitState>();
const getInteropOutboundMode = (): string =>
  (process.env.INTEROP_OUTBOUND_DELIVERY_MODE ?? "stub").trim().toLowerCase();
const getInteropOutboundTimeoutMs = (): number =>
  Math.max(1_000, Number(process.env.INTEROP_OUTBOUND_TIMEOUT_MS ?? 10_000) || 10_000);
const getInteropCircuitFailureThreshold = (): number =>
  Math.min(Math.max(Number(process.env.INTEROP_OUTBOUND_CIRCUIT_FAILURE_THRESHOLD ?? 5) || 5, 1), 50);
const getInteropCircuitOpenMs = (): number =>
  Math.min(Math.max(Number(process.env.INTEROP_OUTBOUND_CIRCUIT_OPEN_MS ?? 60_000) || 60_000, 1_000), 600_000);

const normalizeInteropOutboundError = (error: string): string => {
  const normalized = error.trim().toLowerCase();
  if (!normalized) {
    return "provider_unavailable";
  }
  if (normalized.includes("abort") || normalized.includes("timeout")) {
    return "timeout";
  }
  if (normalized.includes("rate") && normalized.includes("limit")) {
    return "rate_limited";
  }
  if (normalized.includes("invalid") || normalized.includes("payload")) {
    return "payload_invalid";
  }
  if (normalized.includes("signature")) {
    return "signature_invalid";
  }
  if (normalized.includes("provider_http_")) {
    return normalized;
  }
  if (normalized.includes("circuit_open")) {
    return "provider_unavailable:circuit_open";
  }
  return "provider_unavailable";
};

const deriveEncryptionKey = (sqlitePath: string): Buffer => {
  const configured = process.env.INTEROP_SECRET_ENCRYPTION_KEY?.trim();
  const material = configured && configured.length > 0 ? configured : `interop-dev-key:${sqlitePath}`;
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

const parseTimestamp = (raw: unknown): number | null => {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1e12 ? Math.floor(raw * 1000) : Math.floor(raw);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return numeric < 1e12 ? Math.floor(numeric * 1000) : Math.floor(numeric);
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const asNonEmpty = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const asAuthMode = (value: unknown): "none" | "bearer" | "api_key" | null => {
  if (value === "none" || value === "bearer" || value === "api_key") {
    return value;
  }
  return null;
};

const normalizeDispatchStatus = (value: unknown): DispatchStatus | null => {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (
    normalized === "queued" ||
    normalized === "dispatched" ||
    normalized === "acknowledged" ||
    normalized === "running" ||
    normalized === "completed" ||
    normalized === "failed" ||
    normalized === "dead_letter"
  ) {
    return normalized;
  }
  return null;
};

const normalizeCallbackStatus = (value: unknown): DispatchStatus => {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (
    normalized === "completed" ||
    normalized === "success" ||
    normalized === "succeeded" ||
    normalized === "done" ||
    normalized === "ok" ||
    normalized === "finished"
  ) {
    return "completed";
  }
  if (
    normalized === "failed" ||
    normalized === "error" ||
    normalized === "errored" ||
    normalized === "cancelled" ||
    normalized === "canceled" ||
    normalized === "timeout" ||
    normalized === "timed_out"
  ) {
    return "failed";
  }
  if (
    normalized === "running" ||
    normalized === "in_progress" ||
    normalized === "in-progress" ||
    normalized === "active"
  ) {
    return "running";
  }
  if (
    normalized === "acknowledged" ||
    normalized === "ack" ||
    normalized === "accepted" ||
    normalized === "received" ||
    normalized === "triggered" ||
    normalized === "pending" ||
    normalized === "queued"
  ) {
    return "acknowledged";
  }
  if (
    normalized === "dead_letter" ||
    normalized === "dead-letter" ||
    normalized === "deadletter" ||
    normalized === "dlq"
  ) {
    return "dead_letter";
  }
  return "failed";
};

const resolveProviderRunId = (body: unknown): string => {
  const source = toObject(body);
  const execution = toObject(source.execution);
  return (
    asNonEmpty(source.providerRunId) ||
    asNonEmpty(source.provider_run_id) ||
    asNonEmpty(source.executionId) ||
    asNonEmpty(source.execution_id) ||
    asNonEmpty(source.runId) ||
    asNonEmpty(source.run_id) ||
    asNonEmpty(execution.id) ||
    asNonEmpty(execution.executionId) ||
    asNonEmpty(source.id)
  );
};

const toObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const resolveIdempotencyKey = (input: {
  explicitKey: unknown;
  payload: unknown;
  providerProfileId: string;
  eventType: string;
  correlationId: string;
}): string => {
  const explicit = asNonEmpty(input.explicitKey);
  if (explicit) {
    return explicit;
  }
  const payload = toObject(input.payload);
  const payloadKey = asNonEmpty(payload.idempotencyKey ?? payload.idempotency_key);
  if (payloadKey) {
    return payloadKey;
  }
  const canonical = JSON.stringify(payload ?? {});
  return `auto_${createHash("sha256")
    .update(
      `${input.providerProfileId}|${input.eventType}|${input.correlationId}|${canonical}`,
    )
    .digest("hex")
    .slice(0, 32)}`;
};

const computeNextRetryAt = (attempts: number): string => {
  const multiplier = Math.max(1, Math.pow(2, Math.max(0, attempts - 1)));
  const delayMs = RETRY_BASE_DELAY_MS * multiplier;
  return new Date(Date.now() + delayMs).toISOString();
};

const dispatchOutboundTrigger = async (input: {
  profile: InteropProfile & { encryptedSecret: string | null };
  dispatch: InteropDispatch;
  payload: Record<string, unknown>;
  sqlitePath: string;
}): Promise<{ ok: true } | { ok: false; error: string }> => {
  if (getInteropOutboundMode() !== "http") {
    return { ok: true };
  }
  const now = Date.now();
  const circuit = outboundCircuitByProvider.get(input.profile.id);
  if (circuit && circuit.openUntil > now) {
    return { ok: false, error: "provider_unavailable:circuit_open" };
  }
  const secret = decryptSecret(input.profile.encryptedSecret, input.sqlitePath);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-interop-dispatch-id": input.dispatch.id,
    "x-correlation-id": input.dispatch.correlationId,
  };
  if (input.profile.authMode === "bearer") {
    if (!secret) {
      return { ok: false, error: "provider secret is required for bearer auth" };
    }
    headers.authorization = `Bearer ${secret}`;
  }
  if (input.profile.authMode === "api_key") {
    if (!secret) {
      return { ok: false, error: "provider secret is required for api_key auth" };
    }
    const header = input.profile.authHeaderName?.trim() || "x-api-key";
    headers[header] = secret;
  }

  const body = JSON.stringify({
    triggerType: input.dispatch.eventType,
    correlationId: input.dispatch.correlationId,
    executionId: input.dispatch.id,
    source: "workflow-interop",
    event: input.dispatch.eventType,
    payload: input.payload,
    metadata: {
      providerProfileId: input.dispatch.providerProfileId,
      dispatchedAt: input.dispatch.updatedAt ?? input.dispatch.createdAt,
      idempotencyKey: input.dispatch.idempotencyKey,
    },
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), getInteropOutboundTimeoutMs());
  try {
    const response = await fetch(input.profile.webhookUrl, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });
    if (!response.ok) {
      const previousFailures = circuit?.consecutiveFailures ?? 0;
      const nextFailures = previousFailures + 1;
      const shouldOpen = nextFailures >= getInteropCircuitFailureThreshold();
      outboundCircuitByProvider.set(input.profile.id, {
        consecutiveFailures: shouldOpen ? 0 : nextFailures,
        openUntil: shouldOpen ? now + getInteropCircuitOpenMs() : 0,
      });
      return { ok: false, error: normalizeInteropOutboundError(`provider_http_${response.status}`) };
    }
    outboundCircuitByProvider.delete(input.profile.id);
    return { ok: true };
  } catch (error) {
    const previousFailures = circuit?.consecutiveFailures ?? 0;
    const nextFailures = previousFailures + 1;
    const shouldOpen = nextFailures >= getInteropCircuitFailureThreshold();
    outboundCircuitByProvider.set(input.profile.id, {
      consecutiveFailures: shouldOpen ? 0 : nextFailures,
      openUntil: shouldOpen ? now + getInteropCircuitOpenMs() : 0,
    });
    const raw = error instanceof Error ? error.message : "provider_dispatch_failed";
    return { ok: false, error: normalizeInteropOutboundError(raw) };
  } finally {
    clearTimeout(timeout);
  }
};

class InteropAuditStore {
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
}

class WorkflowInteropStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS interop_provider_profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT NOT NULL,
        webhook_url TEXT NOT NULL,
        auth_mode TEXT NOT NULL DEFAULT 'none',
        auth_header_name TEXT,
        encrypted_secret TEXT,
        status TEXT NOT NULL,
        last_tested_at TEXT,
        last_test_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS interop_dispatches (
        id TEXT PRIMARY KEY,
        provider_profile_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        next_retry_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (provider_profile_id) REFERENCES interop_provider_profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS interop_callbacks (
        id TEXT PRIMARY KEY,
        provider_profile_id TEXT NOT NULL,
        dispatch_id TEXT NOT NULL,
        status TEXT NOT NULL,
        signature_valid INTEGER NOT NULL,
        checkpoint TEXT,
        provider_run_id TEXT,
        error TEXT,
        raw_body_json TEXT NOT NULL,
        source_ip TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (provider_profile_id) REFERENCES interop_provider_profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS interop_dead_letters (
        id TEXT PRIMARY KEY,
        dispatch_id TEXT NOT NULL UNIQUE,
        provider_profile_id TEXT NOT NULL,
        failure_reason TEXT NOT NULL,
        replay_history_json TEXT NOT NULL,
        operator_actions_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (dispatch_id) REFERENCES interop_dispatches(id) ON DELETE CASCADE,
        FOREIGN KEY (provider_profile_id) REFERENCES interop_provider_profiles(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_interop_dispatches_status_created ON interop_dispatches(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_interop_dispatches_correlation ON interop_dispatches(correlation_id);
      CREATE INDEX IF NOT EXISTS idx_interop_callbacks_provider_created ON interop_callbacks(provider_profile_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_interop_dead_letters_provider_updated
        ON interop_dead_letters(provider_profile_id, updated_at DESC);
    `);
    this.ensureProfileAuthSchema();
    this.ensureDispatchIdempotencySchema();
  }

  private ensureProfileAuthSchema() {
    const columns = this.db
      .prepare("PRAGMA table_info(interop_provider_profiles)")
      .all() as Array<{ name?: string }>;
    const hasAuthMode = columns.some((column) => String(column.name ?? "") === "auth_mode");
    if (!hasAuthMode) {
      this.db.exec("ALTER TABLE interop_provider_profiles ADD COLUMN auth_mode TEXT");
      this.db.exec("UPDATE interop_provider_profiles SET auth_mode = 'none' WHERE auth_mode IS NULL");
    }
    const hasAuthHeaderName = columns.some((column) => String(column.name ?? "") === "auth_header_name");
    if (!hasAuthHeaderName) {
      this.db.exec("ALTER TABLE interop_provider_profiles ADD COLUMN auth_header_name TEXT");
    }
    this.db.exec(`
      UPDATE interop_provider_profiles
      SET auth_mode = COALESCE(NULLIF(TRIM(auth_mode), ''), 'none')
      WHERE auth_mode IS NULL OR TRIM(auth_mode) = '';
    `);
  }

  private ensureDispatchIdempotencySchema() {
    const columns = this.db
      .prepare("PRAGMA table_info(interop_dispatches)")
      .all() as Array<{ name?: string }>;
    const hasIdempotency = columns.some((column) => String(column.name ?? "") === "idempotency_key");
    if (!hasIdempotency) {
      this.db.exec("ALTER TABLE interop_dispatches ADD COLUMN idempotency_key TEXT");
      const rows = this.db
        .prepare("SELECT id, provider_profile_id AS providerProfileId FROM interop_dispatches")
        .all() as Array<{ id: string; providerProfileId: string }>;
      const update = this.db.prepare(
        "UPDATE interop_dispatches SET idempotency_key = ? WHERE id = ?",
      );
      for (const row of rows) {
        update.run(
          `legacy_${createHash("sha256")
            .update(`${row.providerProfileId}:${row.id}`)
            .digest("hex")
            .slice(0, 24)}`,
          row.id,
        );
      }
    }
    const hasMaxAttempts = columns.some((column) => String(column.name ?? "") === "max_attempts");
    if (!hasMaxAttempts) {
      this.db.exec("ALTER TABLE interop_dispatches ADD COLUMN max_attempts INTEGER");
      this.db.exec("UPDATE interop_dispatches SET max_attempts = 3 WHERE max_attempts IS NULL");
    }
    const hasNextRetryAt = columns.some((column) => String(column.name ?? "") === "next_retry_at");
    if (!hasNextRetryAt) {
      this.db.exec("ALTER TABLE interop_dispatches ADD COLUMN next_retry_at TEXT");
    }
    this.db.exec(`
      UPDATE interop_dispatches
      SET idempotency_key = COALESCE(NULLIF(TRIM(idempotency_key), ''), id)
      WHERE idempotency_key IS NULL OR TRIM(idempotency_key) = '';
      UPDATE interop_dispatches
      SET max_attempts = COALESCE(max_attempts, 3)
      WHERE max_attempts IS NULL OR max_attempts < 1;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_interop_dispatches_provider_idempotency
        ON interop_dispatches(provider_profile_id, idempotency_key);
      CREATE INDEX IF NOT EXISTS idx_interop_dispatches_retry_due
        ON interop_dispatches(status, next_retry_at);
    `);
  }

  listProfiles(): InteropProfile[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            webhook_url AS webhookUrl,
            auth_mode AS authMode,
            auth_header_name AS authHeaderName,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_provider_profiles
          ORDER BY name ASC
        `,
      )
      .all() as InteropProfile[];
  }

  getProfile(id: string): (InteropProfile & { encryptedSecret: string | null }) | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            webhook_url AS webhookUrl,
            auth_mode AS authMode,
            auth_header_name AS authHeaderName,
            encrypted_secret AS encryptedSecret,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_provider_profiles
          WHERE id = ?
        `,
      )
      .get(id) as (InteropProfile & { encryptedSecret: string | null }) | undefined;

    return row ?? null;
  }

  createProfile(input: {
    name: string;
    provider: InteropProvider;
    webhookUrl: string;
    authMode: "none" | "bearer" | "api_key";
    authHeaderName: string | null;
    encryptedSecret: string | null;
  }): InteropProfile {
    const id = `iop_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO interop_provider_profiles (
            id, name, provider, webhook_url, auth_mode, auth_header_name, encrypted_secret,
            status, last_tested_at, last_test_message, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'untested', NULL, NULL, ?, ?)
        `,
      )
      .run(
        id,
        input.name,
        input.provider,
        input.webhookUrl,
        input.authMode,
        input.authHeaderName,
        input.encryptedSecret,
        now,
        now,
      );

    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            webhook_url AS webhookUrl,
            auth_mode AS authMode,
            auth_header_name AS authHeaderName,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_provider_profiles
          WHERE id = ?
        `,
      )
      .get(id) as InteropProfile;
  }

  updateProfile(
    id: string,
    input: Partial<{
      name: string;
      webhookUrl: string;
      authMode: "none" | "bearer" | "api_key";
      authHeaderName: string | null;
      encryptedSecret: string | null;
    }>,
  ): InteropProfile | null {
    const existing = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            webhook_url AS webhookUrl,
            auth_mode AS authMode,
            auth_header_name AS authHeaderName,
            encrypted_secret AS encryptedSecret
          FROM interop_provider_profiles
          WHERE id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          name: string;
          webhookUrl: string;
          authMode: "none" | "bearer" | "api_key";
          authHeaderName: string | null;
          encryptedSecret: string | null;
        }
      | undefined;

    if (!existing) {
      return null;
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE interop_provider_profiles
          SET name = ?, webhook_url = ?, auth_mode = ?, auth_header_name = ?, encrypted_secret = ?, status = 'untested', updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        input.name ?? existing.name,
        input.webhookUrl ?? existing.webhookUrl,
        input.authMode ?? existing.authMode,
        input.authHeaderName === undefined ? existing.authHeaderName : input.authHeaderName,
        input.encryptedSecret === undefined ? existing.encryptedSecret : input.encryptedSecret,
        now,
        id,
      );

    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            webhook_url AS webhookUrl,
            auth_mode AS authMode,
            auth_header_name AS authHeaderName,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_provider_profiles
          WHERE id = ?
        `,
      )
      .get(id) as InteropProfile;
  }

  deleteProfile(id: string): boolean {
    const result = this.db.prepare("DELETE FROM interop_provider_profiles WHERE id = ?").run(id);
    return Number(result.changes ?? 0) > 0;
  }

  updateTestResult(id: string, success: boolean, message: string) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE interop_provider_profiles
          SET status = ?, last_tested_at = ?, last_test_message = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(success ? "healthy" : "failing", now, message, now, id);
  }

  listDispatches(input: {
    limit?: number;
    providerProfileId?: string;
    status?: DispatchStatus;
    correlationId?: string;
    executionId?: string;
    from?: string;
    to?: string;
  } = {}): InteropDispatch[] {
    const safeLimit = Math.min(Math.max(Math.floor(input.limit ?? 100), 1), 500);
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (input.providerProfileId) {
      clauses.push("d.provider_profile_id = ?");
      params.push(input.providerProfileId);
    }
    if (input.status) {
      clauses.push("d.status = ?");
      params.push(input.status);
    }
    if (input.correlationId) {
      clauses.push("d.correlation_id LIKE ?");
      params.push(`%${input.correlationId}%`);
    }
    if (input.executionId) {
      clauses.push(
        `EXISTS (
          SELECT 1
          FROM interop_callbacks c
          WHERE c.dispatch_id = d.id AND c.provider_run_id LIKE ?
        )`,
      );
      params.push(`%${input.executionId}%`);
    }
    if (input.from) {
      clauses.push("d.created_at >= ?");
      params.push(input.from);
    }
    if (input.to) {
      clauses.push("d.created_at <= ?");
      params.push(input.to);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    return this.db
      .prepare(
        `
          SELECT
            d.id,
            d.provider_profile_id AS providerProfileId,
            d.idempotency_key AS idempotencyKey,
            d.correlation_id AS correlationId,
            d.event_type AS eventType,
            d.status,
            d.attempts,
            d.max_attempts AS maxAttempts,
            d.next_retry_at AS nextRetryAt,
            d.last_error AS lastError,
            d.created_at AS createdAt,
            d.updated_at AS updatedAt
          FROM interop_dispatches d
          ${where}
          ORDER BY d.created_at DESC
          LIMIT ?
        `,
      )
      .all(...params, safeLimit) as InteropDispatch[];
  }

  findDispatchByIdempotency(providerProfileId: string, idempotencyKey: string): InteropDispatchStored | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId,
            event_type AS eventType,
            payload_json AS payloadJson,
            status,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_error AS lastError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_dispatches
          WHERE provider_profile_id = ? AND idempotency_key = ?
          LIMIT 1
        `,
      )
      .get(providerProfileId, idempotencyKey) as InteropDispatchStored | undefined;
    return row ?? null;
  }

  getDispatch(id: string): InteropDispatchStored | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId,
            event_type AS eventType,
            payload_json AS payloadJson,
            status,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_error AS lastError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_dispatches
          WHERE id = ?
        `,
      )
      .get(id) as InteropDispatchStored | undefined;

    return row ?? null;
  }

  createDispatch(input: {
    providerProfileId: string;
    idempotencyKey: string;
    correlationId: string;
    eventType: string;
    maxAttempts: number;
    payload: unknown;
  }): InteropDispatch {
    const id = `iod_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO interop_dispatches (
            id, provider_profile_id, idempotency_key, correlation_id, event_type, payload_json,
            status, attempts, max_attempts, next_retry_at, last_error, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, ?, NULL, NULL, ?, ?)
        `,
      )
      .run(
        id,
        input.providerProfileId,
        input.idempotencyKey,
        input.correlationId,
        input.eventType,
        JSON.stringify(input.payload ?? {}),
        input.maxAttempts,
        now,
        now,
      );

    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId,
            event_type AS eventType,
            status,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_error AS lastError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_dispatches
          WHERE id = ?
        `,
      )
      .get(id) as InteropDispatch;
  }

  updateDispatchStatus(id: string, status: DispatchStatus, lastError: string | null): InteropDispatch | null {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE interop_dispatches
          SET status = ?, attempts = attempts + 1, next_retry_at = NULL, last_error = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(status, lastError, now, id);

    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId,
            event_type AS eventType,
            status,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_error AS lastError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_dispatches
          WHERE id = ?
        `,
      )
      .get(id) as InteropDispatch | undefined ?? null;
  }

  setFailedWithRetrySchedule(id: string, lastError: string, nextRetryAt: string): InteropDispatch | null {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE interop_dispatches
          SET status = 'failed', last_error = ?, next_retry_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(lastError, nextRetryAt, now, id);
    return this.getDispatch(id) as InteropDispatchStored | null;
  }

  setDispatchLifecycleStatus(id: string, status: DispatchStatus, lastError: string | null): InteropDispatch | null {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE interop_dispatches
          SET status = ?, last_error = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(status, lastError, now, id);
    return this.getDispatch(id) as InteropDispatchStored | null;
  }

  listDueRetries(limit = 20, nowIso = new Date().toISOString()): InteropDispatch[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 100);
    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId,
            event_type AS eventType,
            status,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_error AS lastError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_dispatches
          WHERE status = 'failed'
            AND next_retry_at IS NOT NULL
            AND next_retry_at <= ?
          ORDER BY next_retry_at ASC
          LIMIT ?
        `,
      )
      .all(nowIso, safeLimit) as InteropDispatch[];
  }

  listDeadLetters(limit = 100): InteropDispatch[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 500);
    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId,
            event_type AS eventType,
            status,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_error AS lastError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_dispatches
          WHERE status = 'dead_letter'
          ORDER BY updated_at DESC
          LIMIT ?
        `,
      )
      .all(safeLimit) as InteropDispatch[];
  }

  upsertDeadLetter(input: {
    dispatchId: string;
    providerProfileId: string;
    failureReason: string;
    event?: Record<string, unknown>;
  }) {
    const existing = this.db
      .prepare(
        `
          SELECT id, replay_history_json AS replayHistoryJson, operator_actions_json AS operatorActionsJson
          FROM interop_dead_letters
          WHERE dispatch_id = ?
        `,
      )
      .get(input.dispatchId) as
      | { id: string; replayHistoryJson: string; operatorActionsJson: string }
      | undefined;

    const now = new Date().toISOString();
    if (!existing) {
      const replayHistory = input.event ? [input.event] : [];
      this.db
        .prepare(
          `
            INSERT INTO interop_dead_letters (
              id, dispatch_id, provider_profile_id, failure_reason,
              replay_history_json, operator_actions_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `,
        )
        .run(
          `iodl_${randomUUID()}`,
          input.dispatchId,
          input.providerProfileId,
          input.failureReason,
          JSON.stringify(replayHistory),
          JSON.stringify([]),
          now,
          now,
        );
      return;
    }

    let replayHistory: Array<Record<string, unknown>> = [];
    let operatorActions: Array<Record<string, unknown>> = [];
    try {
      replayHistory = JSON.parse(existing.replayHistoryJson) as Array<Record<string, unknown>>;
    } catch {
      replayHistory = [];
    }
    try {
      operatorActions = JSON.parse(existing.operatorActionsJson) as Array<Record<string, unknown>>;
    } catch {
      operatorActions = [];
    }
    if (input.event) {
      replayHistory = [...replayHistory, input.event];
    }
    this.db
      .prepare(
        `
          UPDATE interop_dead_letters
          SET failure_reason = ?, replay_history_json = ?, operator_actions_json = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(input.failureReason, JSON.stringify(replayHistory), JSON.stringify(operatorActions), now, existing.id);
  }

  appendDeadLetterOperatorAction(dispatchId: string, action: Record<string, unknown>) {
    const existing = this.db
      .prepare(
        `
          SELECT id, operator_actions_json AS operatorActionsJson
          FROM interop_dead_letters
          WHERE dispatch_id = ?
        `,
      )
      .get(dispatchId) as { id: string; operatorActionsJson: string } | undefined;
    if (!existing) {
      return;
    }
    let operatorActions: Array<Record<string, unknown>> = [];
    try {
      operatorActions = JSON.parse(existing.operatorActionsJson) as Array<Record<string, unknown>>;
    } catch {
      operatorActions = [];
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE interop_dead_letters
          SET operator_actions_json = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(JSON.stringify([...operatorActions, action]), now, existing.id);
  }

  listDeadLetterRecords(limit = 100): InteropDeadLetter[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 500);
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            dispatch_id AS dispatchId,
            provider_profile_id AS providerProfileId,
            failure_reason AS failureReason,
            replay_history_json AS replayHistoryJson,
            operator_actions_json AS operatorActionsJson,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM interop_dead_letters
          ORDER BY updated_at DESC
          LIMIT ?
        `,
      )
      .all(safeLimit) as Array<{
      id: string;
      dispatchId: string;
      providerProfileId: string;
      failureReason: string;
      replayHistoryJson: string;
      operatorActionsJson: string;
      createdAt: string;
      updatedAt: string;
    }>;

    return rows.map((row) => {
      let replayHistory: Array<Record<string, unknown>> = [];
      let operatorActions: Array<Record<string, unknown>> = [];
      try {
        replayHistory = JSON.parse(row.replayHistoryJson) as Array<Record<string, unknown>>;
      } catch {
        replayHistory = [];
      }
      try {
        operatorActions = JSON.parse(row.operatorActionsJson) as Array<Record<string, unknown>>;
      } catch {
        operatorActions = [];
      }
      return {
        id: row.id,
        dispatchId: row.dispatchId,
        providerProfileId: row.providerProfileId,
        failureReason: row.failureReason,
        replayHistory,
        operatorActions,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });
  }

  recordCallbackEvent(input: {
    providerProfileId: string;
    dispatchId: string;
    status: string;
    signatureValid: boolean;
    checkpoint: string | null;
    providerRunId: string | null;
    error: string | null;
    rawBody: unknown;
    sourceIp: string;
  }) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO interop_callbacks (
            id,
            provider_profile_id,
            dispatch_id,
            status,
            signature_valid,
            checkpoint,
            provider_run_id,
            error,
            raw_body_json,
            source_ip,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `iocb_${randomUUID()}`,
        input.providerProfileId,
        input.dispatchId,
        input.status,
        input.signatureValid ? 1 : 0,
        input.checkpoint,
        input.providerRunId,
        input.error,
        JSON.stringify(input.rawBody ?? {}),
        input.sourceIp,
        now,
      );
  }

  listCallbackEvents(providerProfileId: string, limit = 50): InteropCallbackEvent[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            dispatch_id AS dispatchId,
            status,
            signature_valid AS signatureValid,
            checkpoint,
            provider_run_id AS providerRunId,
            error,
            created_at AS createdAt,
            source_ip AS sourceIp
          FROM interop_callbacks
          WHERE provider_profile_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(providerProfileId, safeLimit)
      .map((row) => {
        const typed = row as {
          id: string;
          providerProfileId: string;
          dispatchId: string;
          status: string;
          signatureValid: number;
          checkpoint: string | null;
          providerRunId: string | null;
          error: string | null;
          createdAt: string;
          sourceIp: string;
        };
        return {
          id: typed.id,
          providerProfileId: typed.providerProfileId,
          dispatchId: typed.dispatchId,
          status: typed.status,
          signatureValid: Number(typed.signatureValid) === 1,
          checkpoint: typed.checkpoint,
          providerRunId: typed.providerRunId,
          error: typed.error,
          createdAt: typed.createdAt,
          sourceIp: typed.sourceIp,
        } satisfies InteropCallbackEvent;
      });
  }
}

const storesByPath = new Map<string, WorkflowInteropStore>();
const auditStoresByPath = new Map<string, InteropAuditStore>();

const getStore = (sqlitePath: string): WorkflowInteropStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new WorkflowInteropStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const getAuditStore = (sqlitePath: string): InteropAuditStore => {
  const existing = auditStoresByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new InteropAuditStore(sqlitePath);
  auditStoresByPath.set(sqlitePath, created);
  return created;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);
  const auditStore = getAuditStore(context.sqlitePath);

  router.get("/providers", context.guards.permission("interop:list"), (_req, res) => {
    res.json({ data: store.listProfiles() });
  });

  router.post("/providers", context.guards.permission("interop:admin"), (req, res) => {
    const name = asNonEmpty(req.body?.name);
    const webhookUrl = asNonEmpty(req.body?.webhookUrl);
    const secret = asNonEmpty(req.body?.secret);
    const authMode = asAuthMode(req.body?.authMode) ?? "none";
    const authHeaderName = asNonEmpty(req.body?.authHeaderName) || null;

    if (!name || !webhookUrl) {
      res.status(400).json({ ok: false, error: "name and webhookUrl are required" });
      return;
    }

    const created = store.createProfile({
      name,
      provider: "n8n",
      webhookUrl,
      authMode,
      authHeaderName: authMode === "api_key" ? authHeaderName ?? "x-api-key" : null,
      encryptedSecret: encryptSecret(secret || null, context.sqlitePath),
    });

    auditStore.record({
      req,
      actor: (req as PluginRequest).authUser,
      action: "interop.profile.created",
      status: "success",
      payload: {
        providerId: created.id,
        provider: "n8n",
        hasSecret: Boolean(secret),
        authMode: created.authMode,
        authHeaderName: created.authHeaderName,
      },
    });

    res.status(201).json({ ok: true, data: created });
  });

  router.put("/providers/:id", context.guards.permission("interop:admin"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }

    const updated = store.updateProfile(id, {
      name: typeof req.body?.name === "string" ? req.body.name.trim() : undefined,
      webhookUrl: typeof req.body?.webhookUrl === "string" ? req.body.webhookUrl.trim() : undefined,
      authMode: asAuthMode(req.body?.authMode) ?? undefined,
      authHeaderName:
        req.body?.authHeaderName !== undefined
          ? asNonEmpty(req.body?.authHeaderName) || null
          : undefined,
      encryptedSecret:
        req.body?.secret !== undefined
          ? encryptSecret(
              typeof req.body.secret === "string" ? req.body.secret.trim() || null : null,
              context.sqlitePath,
            )
          : undefined,
    });

    if (!updated) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }

    auditStore.record({
      req,
      actor: (req as PluginRequest).authUser,
      action: "interop.profile.updated",
      status: "success",
      payload: { providerId: updated.id, authMode: updated.authMode, authHeaderName: updated.authHeaderName },
    });

    res.json({ ok: true, data: updated });
  });

  router.delete("/providers/:id", context.guards.permission("interop:admin"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }

    if (!store.deleteProfile(id)) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }

    auditStore.record({
      req,
      actor: (req as PluginRequest).authUser,
      action: "interop.profile.deleted",
      status: "success",
      payload: { providerId: id },
    });

    res.json({ ok: true });
  });

  router.post("/providers/:id/test", context.guards.permission("interop:admin"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }

    const profile = store.listProfiles().find((item) => item.id === id);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }

    const success = profile.webhookUrl.startsWith("http://") || profile.webhookUrl.startsWith("https://");
    const message = success ? "n8n webhook URL is valid" : "Webhook URL must start with http:// or https://";
    store.updateTestResult(profile.id, success, message);
    auditStore.record({
      req,
      actor: (req as PluginRequest).authUser,
      action: "interop.connection.tested",
      status: success ? "success" : "failure",
      payload: { providerId: profile.id, message },
    });
    res.status(success ? 200 : 422).json({ ok: success, data: { providerId: profile.id, message } });
  });

  router.get("/dispatches", context.guards.permission("interop:list"), (req, res) => {
    const limit = Number(req.query.limit ?? 100);
    const providerProfileId = asNonEmpty(req.query.providerProfileId);
    const statusRaw = asNonEmpty(req.query.status);
    const correlationId = asNonEmpty(req.query.correlationId);
    const executionId = asNonEmpty(req.query.executionId);
    const from = asNonEmpty(req.query.from);
    const to = asNonEmpty(req.query.to);
    const status = normalizeDispatchStatus(statusRaw) ?? undefined;
    res.json({
      data: store.listDispatches({
        limit: Number.isFinite(limit) ? limit : 100,
        providerProfileId: providerProfileId || undefined,
        status,
        correlationId: correlationId || undefined,
        executionId: executionId || undefined,
        from: from || undefined,
        to: to || undefined,
      }),
    });
  });

  router.get("/dispatches/:id", context.guards.permission("interop:read"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "dispatch id is required" });
      return;
    }

    const dispatch = store.getDispatch(id);
    if (!dispatch) {
      res.status(404).json({ ok: false, error: "dispatch not found" });
      return;
    }

    let payload: unknown = {};
    try {
      payload = JSON.parse(dispatch.payloadJson);
    } catch {
      payload = { parseError: true };
    }

    const { payloadJson: _payloadJson, ...record } = dispatch;
    res.json({ data: { ...record, payload } });
  });

  router.post("/dispatch", context.guards.permission("interop:dispatch"), async (req: PluginRequest, res) => {
    const providerProfileId = typeof req.body?.providerProfileId === "string" ? req.body.providerProfileId.trim() : "";
    const eventType = typeof req.body?.eventType === "string" ? req.body.eventType.trim() : "";
    const correlationId =
      typeof req.body?.correlationId === "string" && req.body.correlationId.trim().length > 0
        ? req.body.correlationId.trim()
        : `corr_${randomUUID()}`;
    const maxAttemptsRaw = Number(req.body?.maxAttempts ?? 3);
    const maxAttempts = Number.isFinite(maxAttemptsRaw)
      ? Math.min(Math.max(Math.floor(maxAttemptsRaw), 1), 10)
      : 3;
    const payload = toObject(req.body?.payload);
    const idempotencyKey = resolveIdempotencyKey({
      explicitKey: req.body?.idempotencyKey ?? req.header("x-idempotency-key"),
      payload,
      providerProfileId,
      eventType,
      correlationId,
    });

    if (!providerProfileId || !eventType) {
      res.status(400).json({ ok: false, error: "providerProfileId and eventType are required" });
      return;
    }

    const profile = store.getProfile(providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }

    const existingByKey = store.findDispatchByIdempotency(providerProfileId, idempotencyKey);
    if (existingByKey) {
      const { payloadJson: _payloadJson, ...record } = existingByKey;
      res.status(200).json({
        ok: true,
        data: record,
        meta: { deduplicated: true, idempotencyKey },
      });
      return;
    }

    const dispatch = store.createDispatch({
      providerProfileId,
      idempotencyKey,
      correlationId,
      eventType,
      maxAttempts,
      payload,
    });
    auditStore.record({
      req,
      actor: req.authUser,
      action: "interop.dispatch.requested",
      status: "success",
      payload: { dispatchId: dispatch.id, providerId: providerProfileId, correlationId, eventType, idempotencyKey },
    });

    const outbound = await dispatchOutboundTrigger({
      profile,
      dispatch,
      payload,
      sqlitePath: context.sqlitePath,
    });
    if (outbound.ok) {
      const updated = store.updateDispatchStatus(dispatch.id, "dispatched", null);
      if (updated) {
        auditStore.record({
          req,
          actor: req.authUser,
          action: "interop.dispatch.sent",
          status: "success",
          payload: { dispatchId: updated.id, status: updated.status, attempts: updated.attempts },
        });
      }
      res.status(202).json({ ok: true, data: updated ?? dispatch, meta: { actor: req.authUser?.email ?? null } });
      return;
    }

    const failed = store.updateDispatchStatus(dispatch.id, "failed", outbound.error);
    if (!failed) {
      res.status(500).json({ ok: false, error: "dispatch failed before state persistence" });
      return;
    }
    if (failed.attempts >= failed.maxAttempts) {
      const deadLettered = store.updateDispatchStatus(
        dispatch.id,
        "dead_letter",
        outbound.error,
      ) ?? failed;
      store.upsertDeadLetter({
        dispatchId: dispatch.id,
        providerProfileId,
        failureReason: "max_attempts_exhausted",
        event: {
          kind: "dispatch_send_failure",
          at: new Date().toISOString(),
          attempts: deadLettered.attempts,
          maxAttempts: deadLettered.maxAttempts,
          error: outbound.error,
        },
      });
      auditStore.record({
        req,
        actor: req.authUser,
        action: "interop.dispatch.dead_lettered",
        status: "failure",
        payload: { dispatchId: deadLettered.id, attempts: deadLettered.attempts, error: outbound.error },
      });
      res.status(202).json({ ok: true, data: deadLettered, meta: { actor: req.authUser?.email ?? null } });
      return;
    }

    const nextRetryAt = computeNextRetryAt(failed.attempts);
    const scheduled = store.setFailedWithRetrySchedule(dispatch.id, outbound.error, nextRetryAt) ?? failed;
    auditStore.record({
      req,
      actor: req.authUser,
      action: "interop.dispatch.failed",
      status: "failure",
      payload: {
        dispatchId: scheduled.id,
        attempts: scheduled.attempts,
        maxAttempts: scheduled.maxAttempts,
        nextRetryAt,
        error: outbound.error,
      },
    });
    res.status(202).json({ ok: true, data: scheduled, meta: { actor: req.authUser?.email ?? null } });
  });

  router.post("/dispatches/:id/retry", context.guards.permission("interop:retry"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "dispatch id is required" });
      return;
    }

    const existing = store.getDispatch(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: "dispatch not found" });
      return;
    }

    if (existing.status !== "failed" && existing.status !== "dead_letter") {
      res.status(409).json({ ok: false, error: "retry is allowed only for failed or dead_letter dispatches" });
      return;
    }

    const updated = store.updateDispatchStatus(id, "dispatched", null);
    if (!updated) {
      res.status(404).json({ ok: false, error: "dispatch not found" });
      return;
    }
    store.appendDeadLetterOperatorAction(id, {
      action: "retry",
      actorUserId: (req as PluginRequest).authUser?.id ?? null,
      actorEmail: (req as PluginRequest).authUser?.email ?? null,
      at: new Date().toISOString(),
    });

    auditStore.record({
      req,
      actor: (req as PluginRequest).authUser,
      action: "interop.dispatch.retried",
      status: "success",
      payload: { dispatchId: updated.id, attempts: updated.attempts },
    });
    res.status(202).json({ ok: true, data: updated });
  });

  router.post("/dispatches/retry-due", context.guards.permission("interop:retry"), (req: PluginRequest, res) => {
    const limitRaw = Number(req.body?.limit ?? 20);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 100) : 20;
    const concurrencyRaw = Number(req.body?.concurrency ?? 4);
    const concurrency = Number.isFinite(concurrencyRaw)
      ? Math.min(Math.max(Math.floor(concurrencyRaw), 1), MAX_RETRY_CONCURRENCY)
      : 4;

    const due = store.listDueRetries(limit);
    let retried = 0;
    let deadLettered = 0;
    let skipped = 0;

    for (let index = 0; index < due.length; index += concurrency) {
      const batch = due.slice(index, index + concurrency);
      for (const dispatch of batch) {
        if (dispatch.attempts >= dispatch.maxAttempts) {
          const moved = store.updateDispatchStatus(
            dispatch.id,
            "dead_letter",
            dispatch.lastError ?? "max_attempts_exhausted",
          ) ?? dispatch;
          store.upsertDeadLetter({
            dispatchId: dispatch.id,
            providerProfileId: dispatch.providerProfileId,
            failureReason: "max_attempts_exhausted",
            event: {
              kind: "retry_scheduler_dead_letter",
              at: new Date().toISOString(),
              attempts: moved.attempts,
              maxAttempts: moved.maxAttempts,
            },
          });
          auditStore.record({
            req,
            actor: req.authUser,
            action: "interop.dispatch.dead_lettered",
            status: "failure",
            payload: {
              dispatchId: dispatch.id,
              reason: "max_attempts_exhausted",
              attempts: moved.attempts,
              maxAttempts: moved.maxAttempts,
            },
          });
          deadLettered += 1;
          continue;
        }

        const updated = store.updateDispatchStatus(dispatch.id, "dispatched", null);
        if (!updated) {
          skipped += 1;
          continue;
        }
        store.appendDeadLetterOperatorAction(dispatch.id, {
          action: "auto_retry",
          actorUserId: req.authUser?.id ?? null,
          actorEmail: req.authUser?.email ?? null,
          at: new Date().toISOString(),
        });
        auditStore.record({
          req,
          actor: req.authUser,
          action: "interop.dispatch.retried",
          status: "success",
          payload: { dispatchId: updated.id, source: "retry_scheduler", attempts: updated.attempts },
        });
        retried += 1;
      }
    }

    res.json({
      ok: true,
      data: {
        processed: due.length,
        retried,
        deadLettered,
        skipped,
      },
      meta: { concurrency },
    });
  });

  router.post("/dispatches/:id/replay", context.guards.permission("interop:replay"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "dispatch id is required" });
      return;
    }

    const existing = store.getDispatch(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: "dispatch not found" });
      return;
    }

    let payload: unknown = {};
    try {
      payload = JSON.parse(existing.payloadJson);
    } catch {
      payload = {};
    }

    const replayDispatch = store.createDispatch({
      providerProfileId: existing.providerProfileId,
      idempotencyKey: `replay_${randomUUID()}`,
      correlationId: `${existing.correlationId}:replay:${randomUUID().slice(0, 8)}`,
      eventType: existing.eventType,
      maxAttempts: existing.maxAttempts,
      payload,
    });
    const updated = store.updateDispatchStatus(replayDispatch.id, "dispatched", null);
    store.appendDeadLetterOperatorAction(id, {
      action: "replay",
      replayDispatchId: updated?.id ?? replayDispatch.id,
      actorUserId: (req as PluginRequest).authUser?.id ?? null,
      actorEmail: (req as PluginRequest).authUser?.email ?? null,
      at: new Date().toISOString(),
    });
    auditStore.record({
      req,
      actor: (req as PluginRequest).authUser,
      action: "interop.dispatch.replayed",
      status: "success",
      payload: { replayOf: id, dispatchId: updated?.id ?? replayDispatch.id },
    });
    res.status(202).json({ ok: true, data: updated ?? replayDispatch, meta: { replayOf: id } });
  });

  router.post("/callbacks/:providerId", (req, res) => {
    const providerId = String(req.params.providerId ?? "").trim();
    if (!providerId) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }

    const profile = store.getProfile(providerId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }

    const dispatchId = asNonEmpty(req.body?.dispatchId);
    const statusRaw = asNonEmpty(req.body?.status);
    const providerRunId = resolveProviderRunId(req.body);
    const checkpoint = asNonEmpty(req.body?.checkpoint);
    const timestampRaw = req.header("x-interop-timestamp") ?? req.body?.timestamp;
    const signatureRaw = asNonEmpty(req.header("x-interop-signature") ?? req.body?.signature);
    const timestamp = parseTimestamp(timestampRaw);
    const recordCallback = (input: {
      signatureValid: boolean;
      error: string | null;
      status: string;
    }) => {
      if (!dispatchId) {
        return;
      }
      store.recordCallbackEvent({
        providerProfileId: providerId,
        dispatchId,
        status: input.status,
        signatureValid: input.signatureValid,
        checkpoint: checkpoint || null,
        providerRunId: providerRunId || null,
        error: input.error,
        rawBody: req.body ?? {},
        sourceIp: req.ip ?? "",
      });
    };

    if (!dispatchId) {
      res.status(400).json({ ok: false, error: "dispatchId is required" });
      return;
    }
    if (!timestamp || !signatureRaw) {
      auditStore.record({
        req,
        action: "interop.callback.rejected",
        status: "failure",
        payload: { providerId, dispatchId, reason: "missing_signature_or_timestamp" },
      });
      recordCallback({
        signatureValid: false,
        error: "missing_signature_or_timestamp",
        status: statusRaw || "failed",
      });
      res.status(401).json({ ok: false, error: "signed callback requires x-interop-timestamp and x-interop-signature" });
      return;
    }
    if (Math.abs(Date.now() - timestamp) > CALLBACK_MAX_SKEW_MS) {
      auditStore.record({
        req,
        action: "interop.callback.rejected",
        status: "failure",
        payload: { providerId, dispatchId, reason: "timestamp_skew", timestamp },
      });
      recordCallback({
        signatureValid: false,
        error: "timestamp_skew",
        status: statusRaw || "failed",
      });
      res.status(401).json({ ok: false, error: "callback timestamp outside accepted skew window" });
      return;
    }

    const secret = decryptSecret(profile.encryptedSecret, context.sqlitePath);
    if (!secret) {
      auditStore.record({
        req,
        action: "interop.callback.rejected",
        status: "failure",
        payload: { providerId, dispatchId, reason: "missing_provider_secret" },
      });
      recordCallback({
        signatureValid: false,
        error: "missing_provider_secret",
        status: statusRaw || "failed",
      });
      res.status(412).json({ ok: false, error: "provider callback secret is not configured" });
      return;
    }

    const material = `${timestamp}.${dispatchId}.${statusRaw}.${providerRunId}.${checkpoint}`;
    const expectedHex = createHmac("sha256", secret).update(material).digest("hex");
    const provided = Buffer.from(signatureRaw, "hex");
    const expected = Buffer.from(expectedHex, "hex");
    const validSignature =
      provided.length > 0 &&
      provided.length === expected.length &&
      timingSafeEqual(provided, expected);

    if (!validSignature) {
      auditStore.record({
        req,
        action: "interop.callback.rejected",
        status: "failure",
        payload: { providerId, dispatchId, reason: "signature_invalid" },
      });
      recordCallback({
        signatureValid: false,
        error: "signature_invalid",
        status: statusRaw || "failed",
      });
      res.status(401).json({ ok: false, error: "callback signature is invalid" });
      return;
    }

    const nextStatus = normalizeCallbackStatus(statusRaw);
    const updated = store.setDispatchLifecycleStatus(
      dispatchId,
      nextStatus,
      nextStatus === "completed" || nextStatus === "running" || nextStatus === "acknowledged"
        ? null
        : "Callback reported non-success",
    );

    if (!updated) {
      recordCallback({
        signatureValid: true,
        error: "dispatch_not_found",
        status: nextStatus,
      });
      res.status(404).json({ ok: false, error: "dispatch not found" });
      return;
    }

    recordCallback({
      signatureValid: true,
      error: null,
      status: nextStatus,
    });

    auditStore.record({
      req,
      action: "interop.callback.received",
      status: "success",
      payload: {
        providerId,
        dispatchId,
        status: nextStatus,
        providerRunId: providerRunId || null,
        checkpoint: checkpoint || null,
      },
    });
    if (nextStatus === "failed" || nextStatus === "dead_letter") {
      const shouldDeadLetterNow =
        nextStatus === "dead_letter" || updated.attempts >= updated.maxAttempts;
      if (shouldDeadLetterNow) {
        const deadLettered = nextStatus === "dead_letter"
          ? updated
          : store.updateDispatchStatus(
              dispatchId,
              "dead_letter",
              updated.lastError ?? "max_attempts_exhausted",
            ) ?? updated;
        store.upsertDeadLetter({
          dispatchId,
          providerProfileId: providerId,
          failureReason:
            nextStatus === "dead_letter"
              ? "provider_dead_letter"
              : "max_attempts_exhausted",
          event: {
            kind: "callback_failure",
            at: new Date().toISOString(),
            status: "dead_letter",
            providerRunId: providerRunId || null,
            checkpoint: checkpoint || null,
            attempts: deadLettered.attempts,
            maxAttempts: deadLettered.maxAttempts,
          },
        });
        auditStore.record({
          req,
          action: "interop.dispatch.dead_lettered",
          status: "failure",
          payload: { providerId, dispatchId, status: "dead_letter", attempts: deadLettered.attempts },
        });
        res.json({ ok: true, data: { providerId, dispatch: deadLettered } });
        return;
      }

      const nextRetryAt = computeNextRetryAt(updated.attempts);
      const scheduled = store.setFailedWithRetrySchedule(
        dispatchId,
        updated.lastError ?? "callback_failed",
        nextRetryAt,
      ) ?? updated;
      store.upsertDeadLetter({
        dispatchId,
        providerProfileId: providerId,
        failureReason: "provider_failed",
        event: {
          kind: "callback_failure",
          at: new Date().toISOString(),
          status: "failed",
          providerRunId: providerRunId || null,
          checkpoint: checkpoint || null,
          attempts: scheduled.attempts,
          maxAttempts: scheduled.maxAttempts,
          nextRetryAt,
        },
      });
      auditStore.record({
        req,
        action: "interop.dispatch.failed",
        status: "failure",
        payload: {
          providerId,
          dispatchId,
          status: "failed",
          attempts: scheduled.attempts,
          maxAttempts: scheduled.maxAttempts,
          nextRetryAt,
        },
      });
      res.json({ ok: true, data: { providerId, dispatch: scheduled } });
      return;
    }

    res.json({ ok: true, data: { providerId, dispatch: updated } });
  });

  router.get("/callbacks/:providerId/health", context.guards.permission("interop:read"), (req, res) => {
    const providerId = String(req.params.providerId ?? "").trim();
    if (!providerId) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }

    const profile = store.listProfiles().find((item) => item.id === providerId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }

    const dispatches = store.listDispatches({ limit: 200, providerProfileId: providerId });
    const deadLetters = dispatches.filter((item) => item.status === "dead_letter").length;
    const failed = dispatches.filter((item) => item.status === "failed").length;
    const completed = dispatches.filter((item) => item.status === "completed").length;
    const unhealthy = deadLetters > 0 || failed > completed;

    res.json({
      data: {
        providerId,
        status: unhealthy ? "degraded" : "healthy",
        counts: {
          dispatches: dispatches.length,
          completed,
          failed,
          deadLetters,
        },
      },
    });
  });

  router.get("/callbacks/:providerId/events", context.guards.permission("interop:read"), (req, res) => {
    const providerId = String(req.params.providerId ?? "").trim();
    if (!providerId) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }
    const profile = store.getProfile(providerId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }
    const limitRaw = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(limitRaw) ? limitRaw : 50;
    res.json({ data: store.listCallbackEvents(providerId, limit) });
  });

  router.get("/dead-letters", context.guards.permission("interop:read"), (req, res) => {
    const limit = Number(req.query.limit ?? 100);
    res.json({ data: store.listDeadLetters(Number.isFinite(limit) ? limit : 100) });
  });

  router.get("/dead-letters/records", context.guards.permission("interop:read"), (req, res) => {
    const limit = Number(req.query.limit ?? 100);
    res.json({ data: store.listDeadLetterRecords(Number.isFinite(limit) ? limit : 100) });
  });

  router.post("/dead-letters/:id/requeue", context.guards.permission("interop:retry"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "dispatch id is required" });
      return;
    }

    const existing = store.getDispatch(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: "dispatch not found" });
      return;
    }
    if (existing.status !== "dead_letter") {
      res.status(409).json({ ok: false, error: "dispatch is not in dead_letter state" });
      return;
    }

    const updated = store.updateDispatchStatus(id, "dispatched", null);
    if (!updated) {
      res.status(404).json({ ok: false, error: "dispatch not found" });
      return;
    }
    store.appendDeadLetterOperatorAction(id, {
      action: "requeue",
      actorUserId: (req as PluginRequest).authUser?.id ?? null,
      actorEmail: (req as PluginRequest).authUser?.email ?? null,
      at: new Date().toISOString(),
    });

    auditStore.record({
      req,
      actor: (req as PluginRequest).authUser,
      action: "interop.dispatch.retried",
      status: "success",
      payload: { dispatchId: updated.id, from: "dead_letter", attempts: updated.attempts },
    });
    res.status(202).json({ ok: true, data: updated });
  });

  return router;
};

export const workflowInteropApiPlugin: ApiPluginDefinition = {
  id: "workflow-interop",
  mountPath: "/plugin/workflow-interop",
  register: (app, context) => {
    app.use("/plugin/workflow-interop", buildRouter(context));
  },
};
