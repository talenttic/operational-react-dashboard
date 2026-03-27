import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type ConnectorProvider = "trello" | "rag" | "indesign" | "canto";
type ConnectorStatus = "connected" | "degraded" | "disconnected";
type SyncRunStatus = "queued" | "running" | "success" | "failed";

type IntegrationConnector = {
  id: string;
  name: string;
  provider: ConnectorProvider;
  status: ConnectorStatus;
  baseUrl: string | null;
  configJson: string;
  lastTestedAt: string | null;
  testError: string | null;
  createdAt: string;
  updatedAt: string;
};

type IntegrationSyncRun = {
  id: string;
  connectorId: string;
  connectorProvider: ConnectorProvider;
  status: SyncRunStatus;
  detail: string | null;
  startedAt: string;
  finishedAt: string | null;
  createdAt: string;
};

const asProvider = (value: unknown): ConnectorProvider | null => {
  if (value === "trello" || value === "rag" || value === "indesign" || value === "canto") {
    return value;
  }
  return null;
};

const asStatus = (value: unknown): ConnectorStatus | null => {
  if (value === "connected" || value === "degraded" || value === "disconnected") {
    return value;
  }
  return null;
};

class SqliteIntegrationHubStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS integration_connectors (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT NOT NULL,
        status TEXT NOT NULL,
        base_url TEXT,
        config_json TEXT NOT NULL,
        last_tested_at TEXT,
        test_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS integration_sync_runs (
        id TEXT PRIMARY KEY,
        connector_id TEXT NOT NULL,
        connector_provider TEXT NOT NULL,
        status TEXT NOT NULL,
        detail TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        created_at TEXT NOT NULL
      );
    `);
    this.seedDefaults();
  }

  private seedDefaults() {
    const now = new Date().toISOString();
    const seeds: Array<{
      id: string;
      name: string;
      provider: ConnectorProvider;
      baseUrl: string;
    }> = [
      { id: "connector_trello", name: "Trello Source", provider: "trello", baseUrl: "" },
      { id: "connector_rag", name: "RAG Service", provider: "rag", baseUrl: "" },
      { id: "connector_indesign", name: "InDesign Server", provider: "indesign", baseUrl: "" },
      { id: "connector_canto", name: "Canto Storage", provider: "canto", baseUrl: "" },
    ];

    for (const seed of seeds) {
      this.db
        .prepare(
          `
            INSERT INTO integration_connectors (
              id, name, provider, status, base_url, config_json, last_tested_at, test_error, created_at, updated_at
            ) VALUES (?, ?, ?, 'disconnected', ?, '{}', NULL, NULL, ?, ?)
            ON CONFLICT(id) DO NOTHING
          `,
        )
        .run(seed.id, seed.name, seed.provider, seed.baseUrl, now, now);
    }
  }

  listConnectors(): IntegrationConnector[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            status,
            base_url AS baseUrl,
            config_json AS configJson,
            last_tested_at AS lastTestedAt,
            test_error AS testError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM integration_connectors
          ORDER BY provider, name
        `,
      )
      .all() as IntegrationConnector[];
  }

  getConnector(id: string): IntegrationConnector | null {
    return (this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            status,
            base_url AS baseUrl,
            config_json AS configJson,
            last_tested_at AS lastTestedAt,
            test_error AS testError,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM integration_connectors
          WHERE id = ?
        `,
      )
      .get(id) as IntegrationConnector | undefined) ?? null;
  }

  createConnector(input: {
    name: string;
    provider: ConnectorProvider;
    baseUrl?: string | null;
    configJson?: string;
  }): IntegrationConnector {
    const now = new Date().toISOString();
    const connector: IntegrationConnector = {
      id: `connector_${randomUUID()}`,
      name: input.name.trim(),
      provider: input.provider,
      status: "disconnected",
      baseUrl: input.baseUrl?.trim() || null,
      configJson: input.configJson ?? "{}",
      lastTestedAt: null,
      testError: null,
      createdAt: now,
      updatedAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO integration_connectors (
            id, name, provider, status, base_url, config_json, last_tested_at, test_error, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        connector.id,
        connector.name,
        connector.provider,
        connector.status,
        connector.baseUrl,
        connector.configJson,
        connector.lastTestedAt,
        connector.testError,
        connector.createdAt,
        connector.updatedAt,
      );

    return connector;
  }

  updateConnector(
    id: string,
    input: Partial<{
      name: string;
      status: ConnectorStatus;
      baseUrl: string | null;
      configJson: string;
    }>,
  ): IntegrationConnector | null {
    const existing = this.getConnector(id);
    if (!existing) {
      return null;
    }

    const next: IntegrationConnector = {
      ...existing,
      name: input.name !== undefined ? input.name.trim() : existing.name,
      status: input.status ?? existing.status,
      baseUrl: input.baseUrl !== undefined ? input.baseUrl : existing.baseUrl,
      configJson: input.configJson ?? existing.configJson,
      updatedAt: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
          UPDATE integration_connectors
          SET name = ?, status = ?, base_url = ?, config_json = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(next.name, next.status, next.baseUrl, next.configJson, next.updatedAt, id);

    return next;
  }

  recordTestResult(input: {
    connectorId: string;
    connectorProvider: ConnectorProvider;
    success: boolean;
    detail: string;
  }): IntegrationSyncRun {
    const now = new Date().toISOString();
    const run: IntegrationSyncRun = {
      id: `sync_${randomUUID()}`,
      connectorId: input.connectorId,
      connectorProvider: input.connectorProvider,
      status: input.success ? "success" : "failed",
      detail: input.detail,
      startedAt: now,
      finishedAt: now,
      createdAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO integration_sync_runs (
            id, connector_id, connector_provider, status, detail, started_at, finished_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        run.id,
        run.connectorId,
        run.connectorProvider,
        run.status,
        run.detail,
        run.startedAt,
        run.finishedAt,
        run.createdAt,
      );

    this.db
      .prepare(
        `
          UPDATE integration_connectors
          SET
            status = ?,
            last_tested_at = ?,
            test_error = ?,
            updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        input.success ? "connected" : "degraded",
        now,
        input.success ? null : input.detail,
        now,
        input.connectorId,
      );

    return run;
  }

  listSyncRuns(limit: number): IntegrationSyncRun[] {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.floor(limit), 1), 200) : 50;
    return this.db
      .prepare(
        `
          SELECT
            id,
            connector_id AS connectorId,
            connector_provider AS connectorProvider,
            status,
            detail,
            started_at AS startedAt,
            finished_at AS finishedAt,
            created_at AS createdAt
          FROM integration_sync_runs
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(safeLimit) as IntegrationSyncRun[];
  }
}

const storeByPath = new Map<string, SqliteIntegrationHubStore>();
const getStore = (sqlitePath: string): SqliteIntegrationHubStore => {
  const existing = storeByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new SqliteIntegrationHubStore(sqlitePath);
  storeByPath.set(sqlitePath, created);
  return created;
};

const isValidTestTarget = (baseUrl: string | null): boolean => {
  if (!baseUrl) {
    return false;
  }
  try {
    const parsed = new URL(baseUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/connectors", context.guards.permission("integrations:list"), (_req, res) => {
    res.json({ data: store.listConnectors() });
  });

  router.post("/connectors", context.guards.permission("integrations:update"), (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const provider = asProvider(req.body?.provider);
    const baseUrl = typeof req.body?.baseUrl === "string" ? req.body.baseUrl.trim() : null;
    const configJson =
      req.body?.config && typeof req.body.config === "object" ? JSON.stringify(req.body.config) : "{}";

    if (!name || !provider) {
      res.status(400).json({ ok: false, error: "name and provider are required" });
      return;
    }

    const created = store.createConnector({
      name,
      provider,
      baseUrl,
      configJson,
    });
    res.status(201).json({ ok: true, data: created });
  });

  router.put("/connectors/:id", context.guards.permission("integrations:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "connector id is required" });
      return;
    }

    const updated = store.updateConnector(id, {
      name: typeof req.body?.name === "string" ? req.body.name : undefined,
      status: asStatus(req.body?.status) ?? undefined,
      baseUrl: typeof req.body?.baseUrl === "string" ? req.body.baseUrl.trim() : undefined,
      configJson:
        req.body?.config && typeof req.body.config === "object"
          ? JSON.stringify(req.body.config)
          : undefined,
    });

    if (!updated) {
      res.status(404).json({ ok: false, error: "connector not found" });
      return;
    }

    res.json({ ok: true, data: updated });
  });

  router.post("/connectors/:id/test", context.guards.permission("integrations:test"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "connector id is required" });
      return;
    }

    const connector = store.getConnector(id);
    if (!connector) {
      res.status(404).json({ ok: false, error: "connector not found" });
      return;
    }

    const success = isValidTestTarget(connector.baseUrl);
    const detail = success
      ? `Connector '${connector.provider}' is reachable at ${connector.baseUrl}`
      : "Connector test failed: baseUrl must be a valid http(s) URL";

    const run = store.recordTestResult({
      connectorId: connector.id,
      connectorProvider: connector.provider,
      success,
      detail,
    });

    res.json({
      ok: success,
      data: {
        run,
        connector: store.getConnector(connector.id),
      },
    });
  });

  router.get("/sync-runs", context.guards.permission("integrations:list"), (req, res) => {
    const limit = Number(req.query.limit);
    res.json({ data: store.listSyncRuns(limit) });
  });

  return router;
};

export const integrationHubApiPlugin: ApiPluginDefinition = {
  id: "integration-hub",
  mountPath: "/plugin/integrations",
  register: (app, context) => {
    app.use("/plugin/integrations", buildRouter(context));
  },
};
