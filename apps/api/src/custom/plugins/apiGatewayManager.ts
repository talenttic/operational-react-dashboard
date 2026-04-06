import { createCipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router, type Request } from "express";
import type { AppUser } from "@shared";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type GatewayProvider = "azure-apim" | "kong" | "apigee" | "aws-api-gateway";

type GatewayProfile = {
  id: string;
  name: string;
  provider: GatewayProvider;
  baseUrl: string;
  authType: "bearer" | "api_key" | "none";
  status: "untested" | "healthy" | "failing";
  lastTestedAt: string | null;
  lastTestMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

type GatewayApiLifecycle = "draft" | "published" | "retired";

type GatewayApiRecord = {
  id: string;
  providerProfileId: string;
  name: string;
  path: string;
  version: string;
  lifecycle: GatewayApiLifecycle;
  openapiTitle: string | null;
  openapiVersion: string | null;
  createdAt: string;
  updatedAt: string;
};

type GatewayApiPublishEvent = {
  id: string;
  apiId: string;
  providerProfileId: string;
  idempotencyKey: string;
  note: string | null;
  createdAt: string;
};

type GatewayPolicy = {
  id: string;
  apiId: string;
  name: string;
  scope: string;
  config: Record<string, unknown>;
  updatedAt: string;
};

type GatewaySubscription = {
  id: string;
  providerProfileId: string;
  apiId: string;
  name: string;
  status: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
};

type GatewayRouteTest = {
  id: string;
  apiId: string;
  method: string;
  path: string;
  statusCode: number;
  success: boolean;
  message: string;
  createdAt: string;
};

type CanonicalGateway = GatewayProfile & {
  providerNativeId: string;
  capabilities?: GatewayProviderCapabilities;
  metadata?: Record<string, unknown>;
};

type CanonicalApi = GatewayApiRecord & {
  providerNativeId: string;
  metadata?: {
    revision?: string | null;
    versionSet?: string | null;
    productPlanIds?: string[];
  };
};

type CanonicalOperation = {
  id: string;
  apiId: string;
  path: string;
  methods: string[];
  providerNativeId: string;
};

type CanonicalPolicy = GatewayPolicy & {
  providerNativeId: string;
};

type CanonicalPublishEvent = GatewayApiPublishEvent & {
  providerNativeId: string;
};

type CanonicalProductPlan = {
  id: string;
  name: string;
  status: "active" | "disabled";
  providerNativeId: string;
  metadata?: Record<string, unknown>;
};

type CanonicalSubscription = GatewaySubscription & {
  providerNativeId: string;
};

type CanonicalRouteTest = GatewayRouteTest & {
  providerNativeId: string;
};

type CanonicalDeployment = {
  id: string;
  apiId: string;
  status: "pending" | "active" | "failed";
  providerNativeId: string;
  metadata?: Record<string, unknown>;
};

export const toCanonicalGateway = (
  profile: GatewayProfile & { capabilities?: GatewayProviderCapabilities },
): CanonicalGateway => ({
  ...profile,
  providerNativeId: profile.id,
});

export const toCanonicalApi = (api: GatewayApiRecord): CanonicalApi => ({
  ...api,
  providerNativeId: api.id,
  metadata: {
    revision: api.version,
    versionSet: null,
    productPlanIds: [],
  },
});

export const toCanonicalOperation = (
  apiId: string,
  operation: { path: string; methods: string[] },
): CanonicalOperation => ({
  id: `op_${createHash("sha256").update(`${apiId}:${operation.path}:${operation.methods.join(",")}`).digest("hex").slice(0, 12)}`,
  apiId,
  path: operation.path,
  methods: operation.methods,
  providerNativeId: `${operation.path}:${operation.methods.join(",")}`,
});

export const toCanonicalPolicy = (policy: GatewayPolicy): CanonicalPolicy => ({
  ...policy,
  providerNativeId: policy.id,
});

export const toCanonicalPublishEvent = (event: GatewayApiPublishEvent): CanonicalPublishEvent => ({
  ...event,
  providerNativeId: event.id,
});

export const toCanonicalSubscription = (subscription: GatewaySubscription): CanonicalSubscription => ({
  ...subscription,
  providerNativeId: subscription.id,
});

export const toCanonicalRouteTest = (test: GatewayRouteTest): CanonicalRouteTest => ({
  ...test,
  providerNativeId: test.id,
});

export const toCanonicalDeployment = (deployment: CanonicalDeployment): CanonicalDeployment => deployment;

type GatewayProviderCapabilities = {
  provider: GatewayProvider;
  maturity: "ga" | "beta";
  supports: {
    gateways: boolean;
    apis: boolean;
    operations: boolean;
    policies: boolean;
    publish: boolean;
    subscriptions: boolean;
    routeTest: boolean;
    productPlans: boolean;
    deployments: boolean;
  };
};

type GatewayApiUpsertInput = {
  id?: string;
  providerProfileId: string;
  name: string;
  path: string;
  version: string;
  lifecycle?: GatewayApiLifecycle;
  openapiTitle?: string | null;
  openapiVersion?: string | null;
  openapiJson?: string | null;
};

type GatewayProviderAdapter = {
  provider: GatewayProvider;
  capabilities: GatewayProviderCapabilities;
  testConnection(profile: GatewayProfile): { success: boolean; message: string };
  listGateways(store: ApiGatewayManagerStore): GatewayProfile[];
  listApis(store: ApiGatewayManagerStore, providerProfileId?: string): GatewayApiRecord[];
  getApi(store: ApiGatewayManagerStore, id: string): (GatewayApiRecord & { openapiJson: string | null }) | null;
  upsertApi(store: ApiGatewayManagerStore, input: GatewayApiUpsertInput): GatewayApiRecord | null;
  deleteApi(store: ApiGatewayManagerStore, id: string): boolean;
  listOperations(store: ApiGatewayManagerStore, apiId: string): Array<{ path: string; methods: string[] }>;
  upsertPolicy(
    store: ApiGatewayManagerStore,
    input: { apiId: string; name: string; scope: string; config: Record<string, unknown> },
  ): GatewayPolicy;
  publishRevision(
    store: ApiGatewayManagerStore,
    input: { apiId: string; idempotencyKey: string; note: string | null },
  ): { api: GatewayApiRecord; event: GatewayApiPublishEvent } | null;
  listSubscriptions(store: ApiGatewayManagerStore, providerProfileId?: string): GatewaySubscription[];
  createSubscription(
    store: ApiGatewayManagerStore,
    input: { providerProfileId: string; apiId: string; name: string },
  ): GatewaySubscription;
  testRoute(
    store: ApiGatewayManagerStore,
    input: { apiId: string; method: string; path: string },
  ): GatewayRouteTest | null;
};

type PluginRequest = Request & { authUser?: AppUser };
type ApiListSortKey = "name" | "createdAt" | "updatedAt";
const APIGW_CACHE_TTL_MS = Math.min(
  Math.max(Number(process.env.APIGW_CACHE_TTL_MS ?? 5000) || 5000, 500),
  60_000,
);
const getProviderTimeoutMs = (): number =>
  Math.min(Math.max(Number(process.env.APIGW_PROVIDER_TIMEOUT_MS ?? 3000) || 3000, 500), 30_000);
const getProviderRetryCount = (): number =>
  Math.min(Math.max(Number(process.env.APIGW_PROVIDER_MAX_RETRIES ?? 1) || 1, 0), 5);
const getProviderCircuitFailureThreshold = (): number =>
  Math.min(Math.max(Number(process.env.APIGW_PROVIDER_CIRCUIT_FAILURE_THRESHOLD ?? 5) || 5, 1), 20);
const getProviderCircuitOpenMs = (): number =>
  Math.min(Math.max(Number(process.env.APIGW_PROVIDER_CIRCUIT_OPEN_MS ?? 60000) || 60000, 1_000), 600_000);
const getPublishMaxConcurrency = (): number =>
  Math.min(Math.max(Number(process.env.APIGW_PUBLISH_MAX_CONCURRENCY ?? 2) || 2, 1), 20);

const deriveEncryptionKey = (sqlitePath: string): Buffer => {
  const configured = process.env.APIGW_SECRET_ENCRYPTION_KEY?.trim();
  const material = configured && configured.length > 0 ? configured : `dev-apigw-key:${sqlitePath}`;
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

class ApiGatewayAuditStore {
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
            id, timestamp, category, action, status,
            actor_user_id, actor_email, actor_role,
            target_user_id, target_email, source_ip, payload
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

class ApiGatewayManagerStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS apigw_provider_profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT NOT NULL,
        base_url TEXT NOT NULL,
        auth_type TEXT NOT NULL,
        encrypted_secret TEXT,
        status TEXT NOT NULL,
        last_tested_at TEXT,
        last_test_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS apigw_apis (
        id TEXT PRIMARY KEY,
        provider_profile_id TEXT NOT NULL,
        name TEXT NOT NULL,
        path TEXT NOT NULL,
        version TEXT NOT NULL,
        lifecycle TEXT NOT NULL,
        openapi_title TEXT,
        openapi_version TEXT,
        openapi_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (provider_profile_id) REFERENCES apigw_provider_profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS apigw_api_publish_events (
        id TEXT PRIMARY KEY,
        api_id TEXT NOT NULL,
        provider_profile_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (api_id) REFERENCES apigw_apis(id) ON DELETE CASCADE,
        FOREIGN KEY (provider_profile_id) REFERENCES apigw_provider_profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS apigw_api_policies (
        id TEXT PRIMARY KEY,
        api_id TEXT NOT NULL,
        name TEXT NOT NULL,
        scope TEXT NOT NULL,
        config_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (api_id) REFERENCES apigw_apis(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS apigw_subscriptions (
        id TEXT PRIMARY KEY,
        provider_profile_id TEXT NOT NULL,
        api_id TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (provider_profile_id) REFERENCES apigw_provider_profiles(id) ON DELETE CASCADE,
        FOREIGN KEY (api_id) REFERENCES apigw_apis(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS apigw_route_tests (
        id TEXT PRIMARY KEY,
        api_id TEXT NOT NULL,
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        status_code INTEGER NOT NULL,
        success INTEGER NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (api_id) REFERENCES apigw_apis(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_apigw_apis_profile ON apigw_apis(provider_profile_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_apigw_publish_events_api ON apigw_api_publish_events(api_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_apigw_policies_api ON apigw_api_policies(api_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_apigw_subscriptions_profile ON apigw_subscriptions(provider_profile_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_apigw_route_tests_api ON apigw_route_tests(api_id, created_at DESC);
    `);
    this.ensurePublishEventIdempotencySchema();
  }

  private ensurePublishEventIdempotencySchema() {
    const columns = this.db
      .prepare("PRAGMA table_info(apigw_api_publish_events)")
      .all() as Array<{ name?: string }>;
    const hasIdempotencyKey = columns.some((column) => String(column.name ?? "") === "idempotency_key");
    if (!hasIdempotencyKey) {
      this.db.exec("ALTER TABLE apigw_api_publish_events ADD COLUMN idempotency_key TEXT");
      const rows = this.db
        .prepare("SELECT id FROM apigw_api_publish_events")
        .all() as Array<{ id: string }>;
      const update = this.db.prepare("UPDATE apigw_api_publish_events SET idempotency_key = ? WHERE id = ?");
      for (const row of rows) {
        update.run(`legacy_${row.id}`, row.id);
      }
    }
    this.db.exec(`
      UPDATE apigw_api_publish_events
      SET idempotency_key = COALESCE(NULLIF(TRIM(idempotency_key), ''), 'legacy_' || id)
      WHERE idempotency_key IS NULL OR TRIM(idempotency_key) = '';
      CREATE UNIQUE INDEX IF NOT EXISTS idx_apigw_publish_events_idempotency
        ON apigw_api_publish_events(api_id, idempotency_key);
    `);
  }

  listProfiles(): GatewayProfile[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            base_url AS baseUrl,
            auth_type AS authType,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM apigw_provider_profiles
          ORDER BY name ASC
        `,
      )
      .all() as GatewayProfile[];
  }

  createProfile(input: {
    name: string;
    provider: GatewayProvider;
    baseUrl: string;
    authType: "bearer" | "api_key" | "none";
    encryptedSecret: string | null;
  }): GatewayProfile {
    const id = `apigw_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO apigw_provider_profiles (
            id, name, provider, base_url, auth_type, encrypted_secret,
            status, last_tested_at, last_test_message, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'untested', NULL, NULL, ?, ?)
        `,
      )
      .run(id, input.name, input.provider, input.baseUrl, input.authType, input.encryptedSecret, now, now);

    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            base_url AS baseUrl,
            auth_type AS authType,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM apigw_provider_profiles
          WHERE id = ?
        `,
      )
      .get(id) as GatewayProfile;
  }

  updateProfile(
    id: string,
    input: Partial<{
      name: string;
      baseUrl: string;
      authType: "bearer" | "api_key" | "none";
      encryptedSecret: string | null;
    }>,
  ): GatewayProfile | null {
    const existing = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            base_url AS baseUrl,
            auth_type AS authType,
            encrypted_secret AS encryptedSecret
          FROM apigw_provider_profiles
          WHERE id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          name: string;
          provider: GatewayProvider;
          baseUrl: string;
          authType: "bearer" | "api_key" | "none";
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
          UPDATE apigw_provider_profiles
          SET name = ?, base_url = ?, auth_type = ?, encrypted_secret = ?, status = 'untested', updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        input.name ?? existing.name,
        input.baseUrl ?? existing.baseUrl,
        input.authType ?? existing.authType,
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
            base_url AS baseUrl,
            auth_type AS authType,
            status,
            last_tested_at AS lastTestedAt,
            last_test_message AS lastTestMessage,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM apigw_provider_profiles
          WHERE id = ?
        `,
      )
      .get(id) as GatewayProfile;
  }

  deleteProfile(id: string): boolean {
    const result = this.db.prepare("DELETE FROM apigw_provider_profiles WHERE id = ?").run(id);
    return Number(result.changes ?? 0) > 0;
  }

  updateTestResult(id: string, success: boolean, message: string) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE apigw_provider_profiles
          SET status = ?, last_tested_at = ?, last_test_message = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(success ? "healthy" : "failing", now, message, now, id);
  }

  listApis(providerProfileId?: string): GatewayApiRecord[] {
    if (providerProfileId) {
      return this.db
        .prepare(
          `
            SELECT
              id,
              provider_profile_id AS providerProfileId,
              name,
              path,
              version,
              lifecycle,
              openapi_title AS openapiTitle,
              openapi_version AS openapiVersion,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM apigw_apis
            WHERE provider_profile_id = ?
            ORDER BY updated_at DESC
          `,
        )
        .all(providerProfileId) as GatewayApiRecord[];
    }

    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            name,
            path,
            version,
            lifecycle,
            openapi_title AS openapiTitle,
            openapi_version AS openapiVersion,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM apigw_apis
          ORDER BY updated_at DESC
        `,
      )
      .all() as GatewayApiRecord[];
  }

  getApi(id: string): (GatewayApiRecord & { openapiJson: string | null }) | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            name,
            path,
            version,
            lifecycle,
            openapi_title AS openapiTitle,
            openapi_version AS openapiVersion,
            openapi_json AS openapiJson,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM apigw_apis
          WHERE id = ?
        `,
      )
      .get(id) as (GatewayApiRecord & { openapiJson: string | null }) | undefined;

    return row ?? null;
  }

  createApi(input: {
    providerProfileId: string;
    name: string;
    path: string;
    version: string;
    lifecycle?: GatewayApiLifecycle;
    openapiTitle?: string | null;
    openapiVersion?: string | null;
    openapiJson?: string | null;
  }): GatewayApiRecord {
    const id = `apigw_api_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO apigw_apis (
            id,
            provider_profile_id,
            name,
            path,
            version,
            lifecycle,
            openapi_title,
            openapi_version,
            openapi_json,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        input.providerProfileId,
        input.name,
        input.path,
        input.version,
        input.lifecycle ?? "draft",
        input.openapiTitle ?? null,
        input.openapiVersion ?? null,
        input.openapiJson ?? null,
        now,
        now,
      );

    const created = this.getApi(id);
    if (!created) {
      throw new Error("Failed to load created API");
    }
    const { openapiJson: _openapiJson, ...publicRecord } = created;
    return publicRecord;
  }

  updateApi(
    id: string,
    input: Partial<{
      name: string;
      path: string;
      version: string;
      lifecycle: GatewayApiLifecycle;
      openapiTitle: string | null;
      openapiVersion: string | null;
      openapiJson: string | null;
    }>,
  ): GatewayApiRecord | null {
    const existing = this.getApi(id);
    if (!existing) {
      return null;
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE apigw_apis
          SET
            name = ?,
            path = ?,
            version = ?,
            lifecycle = ?,
            openapi_title = ?,
            openapi_version = ?,
            openapi_json = ?,
            updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        input.name ?? existing.name,
        input.path ?? existing.path,
        input.version ?? existing.version,
        input.lifecycle ?? existing.lifecycle,
        input.openapiTitle !== undefined ? input.openapiTitle : existing.openapiTitle,
        input.openapiVersion !== undefined ? input.openapiVersion : existing.openapiVersion,
        input.openapiJson !== undefined ? input.openapiJson : existing.openapiJson,
        now,
        id,
      );

    const updated = this.getApi(id);
    if (!updated) {
      return null;
    }
    const { openapiJson: _openapiJson, ...publicRecord } = updated;
    return publicRecord;
  }

  deleteApi(id: string): boolean {
    const result = this.db.prepare("DELETE FROM apigw_apis WHERE id = ?").run(id);
    return Number(result.changes ?? 0) > 0;
  }

  createPublishEvent(input: {
    apiId: string;
    providerProfileId: string;
    idempotencyKey: string;
    note: string | null;
  }): GatewayApiPublishEvent {
    const id = `apigw_pub_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO apigw_api_publish_events (
            id,
            api_id,
            provider_profile_id,
            idempotency_key,
            note,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(id, input.apiId, input.providerProfileId, input.idempotencyKey, input.note, now);

    return {
      id,
      apiId: input.apiId,
      providerProfileId: input.providerProfileId,
      idempotencyKey: input.idempotencyKey,
      note: input.note,
      createdAt: now,
    };
  }

  findPublishEventByIdempotency(apiId: string, idempotencyKey: string): GatewayApiPublishEvent | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            api_id AS apiId,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            note,
            created_at AS createdAt
          FROM apigw_api_publish_events
          WHERE api_id = ? AND idempotency_key = ?
          LIMIT 1
        `,
      )
      .get(apiId, idempotencyKey) as GatewayApiPublishEvent | undefined;
    return row ?? null;
  }

  listPublishEvents(apiId: string, limit = 30): GatewayApiPublishEvent[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    return this.db
      .prepare(
        `
          SELECT
            id,
            api_id AS apiId,
            provider_profile_id AS providerProfileId,
            idempotency_key AS idempotencyKey,
            note,
            created_at AS createdAt
          FROM apigw_api_publish_events
          WHERE api_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(apiId, safeLimit) as GatewayApiPublishEvent[];
  }

  upsertPolicy(input: {
    apiId: string;
    name: string;
    scope: string;
    config: Record<string, unknown>;
  }): GatewayPolicy {
    const existing = this.db
      .prepare(
        `
          SELECT id
          FROM apigw_api_policies
          WHERE api_id = ? AND name = ?
          LIMIT 1
        `,
      )
      .get(input.apiId, input.name) as { id: string } | undefined;

    const now = new Date().toISOString();
    if (existing) {
      this.db
        .prepare(
          `
            UPDATE apigw_api_policies
            SET scope = ?, config_json = ?, updated_at = ?
            WHERE id = ?
          `,
        )
        .run(input.scope, JSON.stringify(input.config ?? {}), now, existing.id);
    } else {
      this.db
        .prepare(
          `
            INSERT INTO apigw_api_policies (id, api_id, name, scope, config_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `,
        )
        .run(`apigw_pol_${randomUUID()}`, input.apiId, input.name, input.scope, JSON.stringify(input.config ?? {}), now);
    }

    const row = this.db
      .prepare(
        `
          SELECT id, api_id AS apiId, name, scope, config_json AS configJson, updated_at AS updatedAt
          FROM apigw_api_policies
          WHERE api_id = ? AND name = ?
          LIMIT 1
        `,
      )
      .get(input.apiId, input.name) as
      | { id: string; apiId: string; name: string; scope: string; configJson: string; updatedAt: string }
      | undefined;

    const config = row ? (JSON.parse(row.configJson) as Record<string, unknown>) : {};
    return {
      id: row?.id ?? "",
      apiId: row?.apiId ?? input.apiId,
      name: row?.name ?? input.name,
      scope: row?.scope ?? input.scope,
      config,
      updatedAt: row?.updatedAt ?? now,
    };
  }

  listPolicies(apiId: string): GatewayPolicy[] {
    const rows = this.db
      .prepare(
        `
          SELECT id, api_id AS apiId, name, scope, config_json AS configJson, updated_at AS updatedAt
          FROM apigw_api_policies
          WHERE api_id = ?
          ORDER BY updated_at DESC
        `,
      )
      .all(apiId) as Array<{
      id: string;
      apiId: string;
      name: string;
      scope: string;
      configJson: string;
      updatedAt: string;
    }>;

    return rows.map((row) => {
      let config: Record<string, unknown> = {};
      try {
        config = JSON.parse(row.configJson) as Record<string, unknown>;
      } catch {
        config = {};
      }
      return {
        id: row.id,
        apiId: row.apiId,
        name: row.name,
        scope: row.scope,
        config,
        updatedAt: row.updatedAt,
      };
    });
  }

  listSubscriptions(providerProfileId?: string): GatewaySubscription[] {
    if (providerProfileId) {
      return this.db
        .prepare(
          `
            SELECT
              id,
              provider_profile_id AS providerProfileId,
              api_id AS apiId,
              name,
              status,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM apigw_subscriptions
            WHERE provider_profile_id = ?
            ORDER BY updated_at DESC
          `,
        )
        .all(providerProfileId) as GatewaySubscription[];
    }

    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            api_id AS apiId,
            name,
            status,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM apigw_subscriptions
          ORDER BY updated_at DESC
        `,
      )
      .all() as GatewaySubscription[];
  }

  createSubscription(input: { providerProfileId: string; apiId: string; name: string }): GatewaySubscription {
    const now = new Date().toISOString();
    const id = `apigw_sub_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO apigw_subscriptions (
            id, provider_profile_id, api_id, name, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'active', ?, ?)
        `,
      )
      .run(id, input.providerProfileId, input.apiId, input.name, now, now);

    return this.db
      .prepare(
        `
          SELECT
            id,
            provider_profile_id AS providerProfileId,
            api_id AS apiId,
            name,
            status,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM apigw_subscriptions
          WHERE id = ?
        `,
      )
      .get(id) as GatewaySubscription;
  }

  recordRouteTest(input: {
    apiId: string;
    method: string;
    path: string;
    statusCode: number;
    success: boolean;
    message: string;
  }): GatewayRouteTest {
    const id = `apigw_rt_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO apigw_route_tests (
            id, api_id, method, path, status_code, success, message, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(id, input.apiId, input.method, input.path, input.statusCode, input.success ? 1 : 0, input.message, now);

    return {
      id,
      apiId: input.apiId,
      method: input.method,
      path: input.path,
      statusCode: input.statusCode,
      success: input.success,
      message: input.message,
      createdAt: now,
    };
  }

  listRouteTests(apiId: string, limit = 20): GatewayRouteTest[] {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    return this.db
      .prepare(
        `
          SELECT
            id,
            api_id AS apiId,
            method,
            path,
            status_code AS statusCode,
            success,
            message,
            created_at AS createdAt
          FROM apigw_route_tests
          WHERE api_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(apiId, safeLimit)
      .map((row) => {
        const typed = row as {
          id: string;
          apiId: string;
          method: string;
          path: string;
          statusCode: number;
          success: number;
          message: string;
          createdAt: string;
        };
        return {
          id: typed.id,
          apiId: typed.apiId,
          method: typed.method,
          path: typed.path,
          statusCode: Number(typed.statusCode),
          success: Number(typed.success) === 1,
          message: typed.message,
          createdAt: typed.createdAt,
        } satisfies GatewayRouteTest;
      });
  }
}

class ApiGatewayInventoryCache {
  private readonly ttlMs: number;
  private readonly entries = new Map<string, { expiresAt: number; value: unknown }>();

  constructor(ttlMs: number) {
    this.ttlMs = ttlMs;
  }

  getOrSet<T>(key: string, producer: () => T): T {
    const now = Date.now();
    const existing = this.entries.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.value as T;
    }
    const value = producer();
    this.entries.set(key, { value, expiresAt: now + this.ttlMs });
    return value;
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

const storesByPath = new Map<string, ApiGatewayManagerStore>();
const auditStoresByPath = new Map<string, ApiGatewayAuditStore>();
const inventoryCacheByPath = new Map<string, ApiGatewayInventoryCache>();

const getStore = (sqlitePath: string): ApiGatewayManagerStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new ApiGatewayManagerStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const getAuditStore = (sqlitePath: string): ApiGatewayAuditStore => {
  const existing = auditStoresByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new ApiGatewayAuditStore(sqlitePath);
  auditStoresByPath.set(sqlitePath, created);
  return created;
};

const getInventoryCache = (sqlitePath: string): ApiGatewayInventoryCache => {
  const existing = inventoryCacheByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new ApiGatewayInventoryCache(APIGW_CACHE_TTL_MS);
  inventoryCacheByPath.set(sqlitePath, created);
  return created;
};

export const asProvider = (value: unknown): GatewayProvider | null => {
  if (value === "azure-apim" || value === "kong" || value === "apigee" || value === "aws-api-gateway") {
    return value;
  }
  return null;
};

export const asAuthType = (value: unknown): "bearer" | "api_key" | "none" | null => {
  if (value === "bearer" || value === "api_key" || value === "none") {
    return value;
  }
  return null;
};

export const asLifecycle = (value: unknown): GatewayApiLifecycle | null => {
  if (value === "draft" || value === "published" || value === "retired") {
    return value;
  }
  return null;
};

export const asNonEmpty = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const asSortKey = (value: unknown): ApiListSortKey => {
  if (value === "name" || value === "createdAt" || value === "updatedAt") {
    return value;
  }
  return "updatedAt";
};

export const PROVIDER_CAPABILITIES: Record<GatewayProvider, GatewayProviderCapabilities> = {
  "azure-apim": {
    provider: "azure-apim",
    maturity: "ga",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: true,
      deployments: true,
    },
  },
  kong: {
    provider: "kong",
    maturity: "beta",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: false,
      deployments: false,
    },
  },
  apigee: {
    provider: "apigee",
    maturity: "beta",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: true,
      deployments: true,
    },
  },
  "aws-api-gateway": {
    provider: "aws-api-gateway",
    maturity: "beta",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: false,
      deployments: true,
    },
  },
};

export const withCapabilities = (
  profile: GatewayProfile,
): GatewayProfile & { capabilities: GatewayProviderCapabilities } => ({
  ...profile,
  capabilities: PROVIDER_CAPABILITIES[profile.provider],
});

export const normalizeProviderError = (error: unknown): string => {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (message.includes("timeout") || message.includes("abort")) {
    return "provider_timeout";
  }
  if (message.includes("rate") && message.includes("limit")) {
    return "provider_rate_limited";
  }
  if (message.includes("unauthorized") || message.includes("forbidden")) {
    return "provider_auth_failed";
  }
  if (message.includes("invalid") && message.includes("payload")) {
    return "provider_payload_invalid";
  }
  return "provider_unavailable";
};

const isRetryableProviderError = (code: string): boolean =>
  code === "provider_timeout" || code === "provider_rate_limited" || code === "provider_unavailable";

type ProviderCircuitState = { failures: number; openUntil: number };
const providerCircuitByProfile = new Map<string, ProviderCircuitState>();

class BoundedSemaphore {
  private inFlight = 0;
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  tryAcquire(): boolean {
    if (this.inFlight >= this.limit) {
      return false;
    }
    this.inFlight += 1;
    return true;
  }

  release() {
    if (this.inFlight > 0) {
      this.inFlight -= 1;
    }
  }
}

const publishSemaphore = new BoundedSemaphore(getPublishMaxConcurrency());

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
  return await Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        reject(new Error("provider_timeout"));
      }, timeoutMs);
    }),
  ]);
};

const runProviderOperation = async <T>(input: {
  providerProfileId: string;
  operation: string;
  fn: () => Promise<T> | T;
}): Promise<T> => {
  const now = Date.now();
  const circuit = providerCircuitByProfile.get(input.providerProfileId);
  if (circuit && circuit.openUntil > now) {
    throw new Error("provider_unavailable:circuit_open");
  }

  let lastError: unknown = null;
  const maxAttempts = getProviderRetryCount() + 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const start = Date.now();
    try {
      const result = await withTimeout(Promise.resolve(input.fn()), getProviderTimeoutMs());
      providerCircuitByProfile.delete(input.providerProfileId);
      console.info(
        JSON.stringify({
          event: "apigw.provider.operation",
          providerProfileId: input.providerProfileId,
          operation: input.operation,
          status: "success",
          attempt,
          durationMs: Date.now() - start,
        }),
      );
      return result;
    } catch (error) {
      lastError = error;
      const code = normalizeProviderError(error);
      const current = providerCircuitByProfile.get(input.providerProfileId) ?? { failures: 0, openUntil: 0 };
      const failures = current.failures + 1;
      const openCircuit = failures >= getProviderCircuitFailureThreshold();
      providerCircuitByProfile.set(input.providerProfileId, {
        failures: openCircuit ? 0 : failures,
        openUntil: openCircuit ? now + getProviderCircuitOpenMs() : 0,
      });
      console.info(
        JSON.stringify({
          event: "apigw.provider.operation",
          providerProfileId: input.providerProfileId,
          operation: input.operation,
          status: "failure",
          code,
          attempt,
          durationMs: Date.now() - start,
        }),
      );
      if (!isRetryableProviderError(code) || attempt >= maxAttempts) {
        throw new Error(code);
      }
      const backoffMs = Math.min(1000 * attempt, 3000);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
  throw new Error(normalizeProviderError(lastError));
};

const parseOpenApiDocument = (raw: unknown): Record<string, unknown> => {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) {
      throw new Error("openapi payload is empty");
    }
    return JSON.parse(trimmed) as Record<string, unknown>;
  }
  if (raw && typeof raw === "object") {
    return raw as Record<string, unknown>;
  }
  throw new Error("openapi payload must be a JSON object or JSON string");
};

const getOpenApiPaths = (document: Record<string, unknown>): Array<{ path: string; methods: string[] }> => {
  const pathsRaw = document.paths;
  if (!pathsRaw || typeof pathsRaw !== "object") {
    return [];
  }

  const entries: Array<{ path: string; methods: string[] }> = [];
  for (const [path, value] of Object.entries(pathsRaw as Record<string, unknown>)) {
    if (typeof path !== "string" || !path.startsWith("/")) {
      continue;
    }
    const methods =
      value && typeof value === "object"
        ? Object.keys(value as Record<string, unknown>)
            .map((method) => method.toUpperCase())
            .filter((method) => ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(method))
        : [];
    entries.push({ path, methods });
  }

  return entries.sort((a, b) => a.path.localeCompare(b.path));
};

const buildAdapter = (provider: GatewayProvider): GatewayProviderAdapter => ({
  provider,
  capabilities: PROVIDER_CAPABILITIES[provider],
  testConnection(profile) {
    const success = profile.baseUrl.startsWith("http://") || profile.baseUrl.startsWith("https://");
    const message = success
      ? `${provider} adapter connection test passed`
      : "baseUrl must start with http:// or https://";
    return { success, message };
  },
  listGateways(store) {
    return store.listProfiles().filter((profile) => profile.provider === provider);
  },
  listApis(store, providerProfileId) {
    if (!providerProfileId) {
      return store.listApis().filter((api) => {
        const profile = store.listProfiles().find((item) => item.id === api.providerProfileId);
        return profile?.provider === provider;
      });
    }
    const profile = store.listProfiles().find((item) => item.id === providerProfileId);
    if (!profile || profile.provider !== provider) {
      return [];
    }
    return store.listApis(providerProfileId);
  },
  getApi(store, id) {
    const api = store.getApi(id);
    if (!api) {
      return null;
    }
    const profile = store.listProfiles().find((item) => item.id === api.providerProfileId);
    return profile?.provider === provider ? api : null;
  },
  upsertApi(store, input) {
    if (input.id) {
      return store.updateApi(input.id, {
        name: input.name,
        path: input.path,
        version: input.version,
        lifecycle: input.lifecycle,
        openapiTitle: input.openapiTitle,
        openapiVersion: input.openapiVersion,
        openapiJson: input.openapiJson,
      });
    }
    return store.createApi({
      providerProfileId: input.providerProfileId,
      name: input.name,
      path: input.path,
      version: input.version,
      lifecycle: input.lifecycle,
      openapiTitle: input.openapiTitle,
      openapiVersion: input.openapiVersion,
      openapiJson: input.openapiJson,
    });
  },
  deleteApi(store, id) {
    return store.deleteApi(id);
  },
  listOperations(store, apiId) {
    const api = store.getApi(apiId);
    if (!api || !api.openapiJson) {
      return [];
    }
    try {
      return getOpenApiPaths(JSON.parse(api.openapiJson) as Record<string, unknown>);
    } catch {
      return [];
    }
  },
  upsertPolicy(store, input) {
    return store.upsertPolicy(input);
  },
  publishRevision(store, input) {
    const updated = store.updateApi(input.apiId, { lifecycle: "published" });
    if (!updated) {
      return null;
    }
    const event = store.createPublishEvent({
      apiId: input.apiId,
      providerProfileId: updated.providerProfileId,
      idempotencyKey: input.idempotencyKey,
      note: input.note,
    });
    return { api: updated, event };
  },
  listSubscriptions(store, providerProfileId) {
    return store.listSubscriptions(providerProfileId);
  },
  createSubscription(store, input) {
    return store.createSubscription(input);
  },
  testRoute(store, input) {
    const api = store.getApi(input.apiId);
    if (!api) {
      return null;
    }
    const basePath = api.path.trim();
    const success = input.path.startsWith(basePath);
    const statusCode = success ? 200 : 404;
    const message = success
      ? "Route resolved against API base path"
      : `Path must start with API base path '${basePath}'`;
    return store.recordRouteTest({
      apiId: input.apiId,
      method: input.method,
      path: input.path,
      statusCode,
      success,
      message,
    });
  },
});

const gatewayAdapters: Record<GatewayProvider, GatewayProviderAdapter> = {
  "azure-apim": buildAdapter("azure-apim"),
  kong: buildAdapter("kong"),
  apigee: buildAdapter("apigee"),
  "aws-api-gateway": buildAdapter("aws-api-gateway"),
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);
  const auditStore = getAuditStore(context.sqlitePath);
  const inventoryCache = getInventoryCache(context.sqlitePath);
  const resolveAdapter = (provider: GatewayProvider): GatewayProviderAdapter => gatewayAdapters[provider];
  const invalidateInventory = () => inventoryCache.invalidateAll();

  router.get("/providers", context.guards.permission("apigw:list"), (_req, res) => {
    const data = inventoryCache.getOrSet("providers:list", () =>
      store.listProfiles().map((profile) => toCanonicalGateway(withCapabilities(profile))),
    );
    res.json({
      data,
      meta: { capabilityMatrix: Object.values(PROVIDER_CAPABILITIES) },
    });
  });

  router.get("/providers/capabilities", context.guards.permission("apigw:list"), (_req, res) => {
    res.json({ data: Object.values(PROVIDER_CAPABILITIES) });
  });

  router.post("/providers", context.guards.permission("apigw:create"), (req: PluginRequest, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const provider = asProvider(req.body?.provider);
    const baseUrl = typeof req.body?.baseUrl === "string" ? req.body.baseUrl.trim() : "";
    const authType = asAuthType(req.body?.authType) ?? "none";
    const secret = typeof req.body?.secret === "string" ? req.body.secret.trim() : "";

    if (!name || !provider || !baseUrl) {
      res.status(400).json({ ok: false, error: "name, provider, and baseUrl are required" });
      return;
    }

    try {
      const created = store.createProfile({
        name,
        provider,
        baseUrl,
        authType,
        encryptedSecret: encryptSecret(secret || null, context.sqlitePath),
      });
      auditStore.record({
        req,
        actor: req.authUser,
        action: "apigw.connection.created",
        status: "success",
        payload: {
          providerProfileId: created.id,
          provider: created.provider,
          baseUrl: created.baseUrl,
          authType: created.authType,
        },
      });
      invalidateInventory();
      res.status(201).json({ ok: true, data: toCanonicalGateway(withCapabilities(created)) });
    } catch (error) {
      auditStore.record({
        req,
        actor: req.authUser,
        action: "apigw.connection.created",
        status: "failure",
        payload: {
          provider,
          baseUrl,
          error: error instanceof Error ? error.message : "provider_create_failed",
        },
      });
      res.status(500).json({ ok: false, error: "Failed to create provider profile" });
    }
  });

  router.put("/providers/:id", context.guards.permission("apigw:update"), (req: PluginRequest, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }

    try {
      const updated = store.updateProfile(id, {
        name: typeof req.body?.name === "string" ? req.body.name.trim() : undefined,
        baseUrl: typeof req.body?.baseUrl === "string" ? req.body.baseUrl.trim() : undefined,
        authType: asAuthType(req.body?.authType) ?? undefined,
        encryptedSecret:
          req.body?.secret !== undefined
            ? typeof req.body.secret === "string"
              ? encryptSecret(req.body.secret.trim() || null, context.sqlitePath)
              : null
            : undefined,
      });

      if (!updated) {
        res.status(404).json({ ok: false, error: "provider not found" });
        return;
      }

      auditStore.record({
        req,
        actor: req.authUser,
        action: "apigw.connection.updated",
        status: "success",
        payload: {
          providerProfileId: updated.id,
          provider: updated.provider,
          baseUrl: updated.baseUrl,
          authType: updated.authType,
        },
      });
      invalidateInventory();
      res.json({ ok: true, data: toCanonicalGateway(withCapabilities(updated)) });
    } catch (error) {
      auditStore.record({
        req,
        actor: req.authUser,
        action: "apigw.connection.updated",
        status: "failure",
        payload: {
          providerProfileId: id,
          error: error instanceof Error ? error.message : "provider_update_failed",
        },
      });
      res.status(500).json({ ok: false, error: "Failed to update provider profile" });
    }
  });

  router.delete("/providers/:id", context.guards.permission("apigw:delete"), (req: PluginRequest, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "provider id is required" });
      return;
    }

    const existing = store.listProfiles().find((profile) => profile.id === id);
    if (!existing) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }
    if (!store.deleteProfile(id)) {
      res.status(404).json({ ok: false, error: "provider not found" });
      return;
    }
    auditStore.record({
      req,
      actor: req.authUser,
      action: "apigw.connection.deleted",
      status: "success",
      payload: {
        providerProfileId: existing.id,
        provider: existing.provider,
        baseUrl: existing.baseUrl,
      },
    });
    invalidateInventory();
    res.json({ ok: true });
  });

  router.post("/providers/:id/test", context.guards.permission("apigw:test"), async (req: PluginRequest, res) => {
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

    const adapter = resolveAdapter(profile.provider);
    let success = false;
    let message = "provider_unavailable";
    try {
      const result = await runProviderOperation({
        providerProfileId: profile.id,
        operation: "testConnection",
        fn: () => adapter.testConnection(profile),
      });
      success = result.success;
      message = result.message;
    } catch (error) {
      success = false;
      message = error instanceof Error ? error.message : "provider_unavailable";
    }
    store.updateTestResult(profile.id, success, message);
    auditStore.record({
      req,
      actor: req.authUser,
      action: "apigw.connection.tested",
      status: success ? "success" : "failure",
      payload: {
        providerProfileId: profile.id,
        provider: profile.provider,
        baseUrl: profile.baseUrl,
        message,
      },
    });
    invalidateInventory();

    res.status(success ? 200 : 422).json({
      ok: success,
      data: {
        providerId: profile.id,
        message,
        adapter: adapter.provider,
        capabilities: adapter.capabilities,
      },
    });
  });

  router.get("/gateways", context.guards.permission("apigw:list"), (_req, res) => {
    const gateways = inventoryCache.getOrSet("gateways:list", () =>
      Object.values(gatewayAdapters)
        .flatMap((adapter) => adapter.listGateways(store).map((profile) => toCanonicalGateway(withCapabilities(profile))))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
    res.json({ data: gateways });
  });

  router.get("/apis", context.guards.permission("apigw:list"), (req, res) => {
    const providerProfileId = asNonEmpty(req.query.providerProfileId);
    const query = asNonEmpty(req.query.q)?.toLowerCase() ?? "";
    const lifecycle = asLifecycle(req.query.lifecycle) ?? null;
    const sortBy = asSortKey(req.query.sortBy);
    const sortDir = String(req.query.sortDir ?? "desc").toLowerCase() === "asc" ? "asc" : "desc";
    const limitRaw = Number(req.query.limit ?? 50);
    const offsetRaw = Number(req.query.offset ?? 0);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 200) : 50;
    const offset = Number.isFinite(offsetRaw) ? Math.max(Math.floor(offsetRaw), 0) : 0;

    const cacheKey = `apis:list:${providerProfileId ?? "all"}`;
    let records = inventoryCache.getOrSet(cacheKey, () => {
      if (providerProfileId) {
        const profile = store.listProfiles().find((item) => item.id === providerProfileId);
        if (!profile) {
          return [] as GatewayApiRecord[];
        }
        return resolveAdapter(profile.provider).listApis(store, providerProfileId);
      }
      return Object.values(gatewayAdapters).flatMap((adapter) => adapter.listApis(store));
    });

    if (query) {
      records = records.filter((item) =>
        [item.name, item.path, item.version].some((token) => token.toLowerCase().includes(query)),
      );
    }
    if (lifecycle) {
      records = records.filter((item) => item.lifecycle === lifecycle);
    }
    records = [...records].sort((a, b) => {
      const cmp = String(a[sortBy]).localeCompare(String(b[sortBy]));
      return sortDir === "asc" ? cmp : -cmp;
    });

    const total = records.length;
    const data = records.slice(offset, offset + limit).map((record) => toCanonicalApi(record));
    res.json({ data, meta: { total, limit, offset, sortBy, sortDir } });
  });

  router.post("/apis", context.guards.permission("apigw:create"), (req, res) => {
    const providerProfileId = asNonEmpty(req.body?.providerProfileId);
    const name = asNonEmpty(req.body?.name);
    const path = asNonEmpty(req.body?.path);
    const version = asNonEmpty(req.body?.version) ?? "v1";

    if (!providerProfileId || !name || !path) {
      res.status(400).json({ ok: false, error: "providerProfileId, name, and path are required" });
      return;
    }

    const profile = store.listProfiles().find((item) => item.id === providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }

    const adapter = resolveAdapter(profile.provider);
    const created = adapter.upsertApi(store, {
      providerProfileId,
      name: name,
      path: path,
      version: version,
      lifecycle: asLifecycle(req.body?.lifecycle) ?? "draft",
    });
    if (!created) {
      res.status(500).json({ ok: false, error: "failed to create api" });
      return;
    }
    inventoryCache.invalidateByPrefix("apis:list");
    res.status(201).json({ ok: true, data: toCanonicalApi(created) });
  });

  router.put("/apis/:id", context.guards.permission("apigw:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }

    const existing = store.getApi(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    const profile = store.listProfiles().find((item) => item.id === existing.providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    const updated = adapter.upsertApi(store, {
      id,
      providerProfileId: existing.providerProfileId,
      name: asNonEmpty(req.body?.name) ?? existing.name,
      path: asNonEmpty(req.body?.path) ?? existing.path,
      version: asNonEmpty(req.body?.version) ?? existing.version,
      lifecycle: asLifecycle(req.body?.lifecycle) ?? existing.lifecycle,
    });

    if (!updated) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }

    inventoryCache.invalidateByPrefix("apis:list");
    res.json({ ok: true, data: toCanonicalApi(updated) });
  });

  router.delete("/apis/:id", context.guards.permission("apigw:delete"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }

    const api = store.getApi(id);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    const profile = store.listProfiles().find((item) => item.id === api.providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    if (!adapter.deleteApi(store, id)) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }

    inventoryCache.invalidateByPrefix("apis:list");
    res.json({ ok: true });
  });

  router.post("/apis/import-openapi", context.guards.permission("apigw:create"), async (req: PluginRequest, res) => {
    const providerProfileId = asNonEmpty(req.body?.providerProfileId);
    if (!providerProfileId) {
      res.status(400).json({ ok: false, error: "providerProfileId is required" });
      return;
    }

    const profile = store.listProfiles().find((item) => item.id === providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);

    try {
      const openapiDoc = parseOpenApiDocument(req.body?.openapi);
      const info = (openapiDoc.info ?? {}) as Record<string, unknown>;
      const title = asNonEmpty(info.title) ?? "Imported API";
      const openapiVersion = asNonEmpty(info.version) ?? "1.0.0";
      const fallbackPath = asNonEmpty(req.body?.path) ?? `/imported/${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

      const created = await runProviderOperation({
        providerProfileId,
        operation: "upsertApi.importOpenApi",
        fn: () =>
          adapter.upsertApi(store, {
            providerProfileId,
            name: asNonEmpty(req.body?.name) ?? title,
            path: fallbackPath,
            version: asNonEmpty(req.body?.version) ?? "v1",
            lifecycle: asLifecycle(req.body?.lifecycle) ?? "draft",
            openapiTitle: title,
            openapiVersion,
            openapiJson: JSON.stringify(openapiDoc),
          }),
      });
      if (!created) {
        throw new Error("failed to create imported api");
      }

      const operations = adapter.listOperations(store, created.id);
      auditStore.record({
        req,
        actor: req.authUser,
        action: "apigw.api.imported",
        status: "success",
        payload: {
          providerProfileId,
          apiId: created.id,
          provider: profile.provider,
          apiPath: created.path,
          operationsCount: operations.length,
        },
      });
      inventoryCache.invalidateByPrefix("apis:list");
      res.status(201).json({
        ok: true,
        data: toCanonicalApi(created),
        meta: { operationsCount: operations.length },
      });
    } catch (error) {
      auditStore.record({
        req,
        actor: req.authUser,
        action: "apigw.api.imported",
        status: "failure",
        payload: {
          providerProfileId,
          error: error instanceof Error ? error.message : "openapi_import_failed",
        },
      });
      res.status(400).json({
        ok: false,
        error: `${normalizeProviderError(error)}: ${error instanceof Error ? error.message : "OpenAPI import failed"}`,
      });
    }
  });

  router.get("/apis/:id/operations", context.guards.permission("apigw:read"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }

    const api = store.getApi(id);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }

    const profile = store.listProfiles().find((item) => item.id === api.providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    const operations = adapter.listOperations(store, id);
    res.json({ data: operations.map((operation) => toCanonicalOperation(id, operation)) });
  });

  router.get("/apis/:id/policies", context.guards.permission("apigw:read"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }
    const api = store.getApi(id);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    res.json({ data: store.listPolicies(id).map((policy) => toCanonicalPolicy(policy)) });
  });

  router.put("/apis/:id/policies", context.guards.permission("apigw:update"), (req: PluginRequest, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }
    const api = store.getApi(id);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    const name = asNonEmpty(req.body?.name);
    const scope = asNonEmpty(req.body?.scope) ?? "api";
    const config = req.body?.config;
    if (!name) {
      res.status(400).json({ ok: false, error: "policy name is required" });
      return;
    }
    if (!config || typeof config !== "object") {
      res.status(400).json({ ok: false, error: "policy config object is required" });
      return;
    }
    const profile = store.listProfiles().find((item) => item.id === api.providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    const upserted = adapter.upsertPolicy(store, {
      apiId: id,
      name,
      scope,
      config: config as Record<string, unknown>,
    });
    auditStore.record({
      req,
      actor: req.authUser,
      action: "apigw.policy.updated",
      status: "success",
      payload: {
        providerProfileId: api.providerProfileId,
        apiId: id,
        policyName: name,
        scope,
      },
    });
    res.json({ ok: true, data: toCanonicalPolicy(upserted) });
  });

  router.post("/apis/:id/publish", context.guards.permission("apigw:publish"), async (req: PluginRequest, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }

    const api = store.getApi(id);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }

    const profile = store.listProfiles().find((item) => item.id === api.providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    const idempotencyKey =
      asNonEmpty(req.body?.idempotencyKey) ??
      asNonEmpty(req.header("x-idempotency-key")) ??
      `auto_${createHash("sha256").update(`${id}:${asNonEmpty(req.body?.note) ?? ""}`).digest("hex").slice(0, 24)}`;

    const existingPublish = store.findPublishEventByIdempotency(id, idempotencyKey);
    if (existingPublish) {
      const currentApi = store.getApi(id);
      if (!currentApi) {
        res.status(404).json({ ok: false, error: "api not found" });
        return;
      }
      const { openapiJson: _openapiJson, ...publicApi } = currentApi;
      res.status(200).json({
        ok: true,
        data: toCanonicalApi(publicApi),
        meta: { publishEvent: toCanonicalPublishEvent(existingPublish), deduplicated: true, idempotencyKey },
      });
      return;
    }

    if (!publishSemaphore.tryAcquire()) {
      res.status(429).json({ ok: false, error: "publish_concurrency_limit_exceeded" });
      return;
    }
    let published: { api: GatewayApiRecord; event: GatewayApiPublishEvent } | null = null;
    try {
      published = await runProviderOperation({
        providerProfileId: profile.id,
        operation: "publishRevision",
        fn: () =>
          adapter.publishRevision(store, {
            apiId: id,
            idempotencyKey,
            note: asNonEmpty(req.body?.note),
          }),
      });
    } finally {
      publishSemaphore.release();
    }
    if (!published) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    const updated = published.api;
    const event = published.event;
    auditStore.record({
      req,
      actor: req.authUser,
      action: "apigw.api.published",
      status: "success",
      payload: {
        providerProfileId: updated.providerProfileId,
        apiId: updated.id,
        lifecycle: updated.lifecycle,
        publishEventId: event.id,
      },
    });

    res.status(202).json({
      ok: true,
      data: toCanonicalApi(updated),
      meta: { publishEvent: toCanonicalPublishEvent(event), idempotencyKey },
    });
    inventoryCache.invalidateByPrefix("apis:list");
  });

  router.get("/apis/:id/publish-history", context.guards.permission("apigw:read"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }

    const limitRaw = Number(req.query.limit ?? 30);
    const limit = Number.isFinite(limitRaw) ? limitRaw : 30;
    res.json({ data: store.listPublishEvents(id, limit).map((event) => toCanonicalPublishEvent(event)) });
  });

  router.get("/apis/:id/route-tests", context.guards.permission("apigw:read"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "api id is required" });
      return;
    }
    const api = store.getApi(id);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    const limitRaw = Number(req.query.limit ?? 20);
    const limit = Number.isFinite(limitRaw) ? limitRaw : 20;
    res.json({ data: store.listRouteTests(id, limit).map((test) => toCanonicalRouteTest(test)) });
  });

  router.get("/subscriptions", context.guards.permission("apigw:list"), (req, res) => {
    const providerProfileId = asNonEmpty(req.query.providerProfileId);
    if (!providerProfileId) {
      const data = inventoryCache.getOrSet("subscriptions:list:all", () =>
        Object.values(gatewayAdapters)
          .flatMap((adapter) => adapter.listSubscriptions(store))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      );
      res.json({ data: data.map((subscription) => toCanonicalSubscription(subscription)) });
      return;
    }
    const profile = store.listProfiles().find((item) => item.id === providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    const data = inventoryCache.getOrSet(`subscriptions:list:${providerProfileId}`, () =>
      adapter.listSubscriptions(store, providerProfileId),
    );
    res.json({ data: data.map((subscription) => toCanonicalSubscription(subscription)) });
  });

  router.post("/subscriptions", context.guards.permission("apigw:create"), (req, res) => {
    const providerProfileId = asNonEmpty(req.body?.providerProfileId);
    const apiId = asNonEmpty(req.body?.apiId);
    const name = asNonEmpty(req.body?.name);
    if (!providerProfileId || !apiId || !name) {
      res.status(400).json({ ok: false, error: "providerProfileId, apiId, and name are required" });
      return;
    }
    const api = store.getApi(apiId);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    const profile = store.listProfiles().find((item) => item.id === providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    const created = adapter.createSubscription(store, { providerProfileId, apiId, name });
    inventoryCache.invalidateByPrefix("subscriptions:list");
    res.status(201).json({ ok: true, data: toCanonicalSubscription(created) });
  });

  router.post("/routes/test", context.guards.permission("apigw:test"), async (req: PluginRequest, res) => {
    const apiId = asNonEmpty(req.body?.apiId);
    const method = (asNonEmpty(req.body?.method) ?? "GET").toUpperCase();
    const path = asNonEmpty(req.body?.path);
    if (!apiId || !path) {
      res.status(400).json({ ok: false, error: "apiId and path are required" });
      return;
    }
    const api = store.getApi(apiId);
    if (!api) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    const profile = store.listProfiles().find((item) => item.id === api.providerProfileId);
    if (!profile) {
      res.status(404).json({ ok: false, error: "provider profile not found" });
      return;
    }
    const adapter = resolveAdapter(profile.provider);
    let test: GatewayRouteTest | null = null;
    try {
      test = await runProviderOperation({
        providerProfileId: profile.id,
        operation: "testRoute",
        fn: () => adapter.testRoute(store, { apiId, method, path }),
      });
    } catch (error) {
      res.status(503).json({ ok: false, error: error instanceof Error ? error.message : "provider_unavailable" });
      return;
    }
    if (!test) {
      res.status(404).json({ ok: false, error: "api not found" });
      return;
    }
    auditStore.record({
      req,
      actor: req.authUser,
      action: "apigw.route.tested",
      status: test.success ? "success" : "failure",
      payload: {
        providerProfileId: api.providerProfileId,
        apiId,
        method,
        path,
        statusCode: test.statusCode,
        message: test.message,
      },
    });
    const history = store.listRouteTests(apiId, 10).map((entry) => toCanonicalRouteTest(entry));
    res
      .status(test.success ? 200 : 422)
      .json({ ok: test.success, data: toCanonicalRouteTest(test), meta: { history } });
  });

  return router;
};

export const apiGatewayManagerApiPlugin: ApiPluginDefinition = {
  id: "api-gateway-manager",
  mountPath: "/plugin/api-gateway-manager",
  register: (app, context) => {
    app.use("/plugin/api-gateway-manager", buildRouter(context));
  },
};
