import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type RetentionPolicy = {
  id: string;
  dataset: "app_logs" | "log_export_events";
  retentionDays: number;
  updatedAt: string;
};

type RetentionJob = {
  id: string;
  mode: "dry-run" | "run";
  appLogsRemoved: number;
  exportEventsRemoved: number;
  status: string;
  createdAt: string;
};

class SqliteRetentionStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS retention_policies (
        id TEXT PRIMARY KEY,
        dataset TEXT NOT NULL UNIQUE,
        retention_days INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS retention_jobs (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        app_logs_removed INTEGER NOT NULL,
        export_events_removed INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    this.seedDefaults();
  }

  private seedDefaults() {
    const now = new Date().toISOString();
    const seeds: Array<{ id: string; dataset: RetentionPolicy["dataset"]; retentionDays: number }> = [
      { id: "policy_app_logs", dataset: "app_logs", retentionDays: 30 },
      { id: "policy_log_export_events", dataset: "log_export_events", retentionDays: 90 },
    ];
    for (const seed of seeds) {
      this.db
        .prepare(
          `
            INSERT INTO retention_policies (id, dataset, retention_days, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(dataset) DO NOTHING
          `,
        )
        .run(seed.id, seed.dataset, seed.retentionDays, now);
    }
  }

  listPolicies(): RetentionPolicy[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            dataset,
            retention_days AS retentionDays,
            updated_at AS updatedAt
          FROM retention_policies
          ORDER BY dataset
        `,
      )
      .all() as RetentionPolicy[];
  }

  updatePolicy(dataset: RetentionPolicy["dataset"], retentionDays: number): RetentionPolicy | null {
    const now = new Date().toISOString();
    const result = this.db
      .prepare("UPDATE retention_policies SET retention_days = ?, updated_at = ? WHERE dataset = ?")
      .run(Math.max(1, Math.floor(retentionDays)), now, dataset);
    if (Number(result.changes ?? 0) === 0) {
      return null;
    }
    return this.db
      .prepare(
        `
          SELECT id, dataset, retention_days AS retentionDays, updated_at AS updatedAt
          FROM retention_policies
          WHERE dataset = ?
        `,
      )
      .get(dataset) as RetentionPolicy | null;
  }

  estimatePurge(dataset: RetentionPolicy["dataset"], retentionDays: number): number {
    const safeRetentionDays = Math.max(1, Math.floor(retentionDays));
    const cutoff = new Date(Date.now() - safeRetentionDays * 24 * 60 * 60 * 1000).toISOString();
    if (dataset === "app_logs") {
      const row = this.db
        .prepare("SELECT COUNT(1) AS total FROM app_logs WHERE timestamp < ?")
        .get(cutoff) as { total?: number } | undefined;
      return Number(row?.total ?? 0);
    }
    const row = this.db
      .prepare("SELECT COUNT(1) AS total FROM log_export_events WHERE created_at < ?")
      .get(cutoff) as { total?: number } | undefined;
    return Number(row?.total ?? 0);
  }

  runPurge(input: {
    appLogRetentionDays: number;
    exportRetentionDays: number;
    mode: "dry-run" | "run";
  }): { appLogsRemoved: number; exportEventsRemoved: number } {
    const appLogCutoff = new Date(
      Date.now() - Math.max(1, Math.floor(input.appLogRetentionDays)) * 24 * 60 * 60 * 1000,
    ).toISOString();
    const exportCutoff = new Date(
      Date.now() - Math.max(1, Math.floor(input.exportRetentionDays)) * 24 * 60 * 60 * 1000,
    ).toISOString();

    let appLogsRemoved = 0;
    let exportEventsRemoved = 0;
    if (input.mode === "dry-run") {
      appLogsRemoved = this.estimatePurge("app_logs", input.appLogRetentionDays);
      exportEventsRemoved = this.estimatePurge("log_export_events", input.exportRetentionDays);
    } else {
      appLogsRemoved = Number(
        this.db.prepare("DELETE FROM app_logs WHERE timestamp < ?").run(appLogCutoff).changes ?? 0,
      );
      exportEventsRemoved = Number(
        this.db
          .prepare("DELETE FROM log_export_events WHERE created_at < ?")
          .run(exportCutoff).changes ?? 0,
      );
    }

    this.db
      .prepare(
        `
          INSERT INTO retention_jobs (
            id, mode, app_logs_removed, export_events_removed, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `ret_job_${crypto.randomUUID()}`,
        input.mode,
        appLogsRemoved,
        exportEventsRemoved,
        "success",
        new Date().toISOString(),
      );

    return { appLogsRemoved, exportEventsRemoved };
  }

  listJobs(limit: number): RetentionJob[] {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.floor(limit), 1), 200) : 50;
    return this.db
      .prepare(
        `
          SELECT
            id,
            mode,
            app_logs_removed AS appLogsRemoved,
            export_events_removed AS exportEventsRemoved,
            status,
            created_at AS createdAt
          FROM retention_jobs
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(safeLimit) as RetentionJob[];
  }
}

const storeByPath = new Map<string, SqliteRetentionStore>();
const getStore = (sqlitePath: string): SqliteRetentionStore => {
  const existing = storeByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new SqliteRetentionStore(sqlitePath);
  storeByPath.set(sqlitePath, created);
  return created;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/policies", context.guards.permission("retention:list"), (_req, res) => {
    res.json({ data: store.listPolicies() });
  });

  router.get("/jobs", context.guards.permission("retention:list"), (req, res) => {
    const limit = Number(req.query.limit);
    res.json({ data: store.listJobs(limit) });
  });

  router.put("/policies/:dataset", context.guards.permission("retention:update"), (req, res) => {
    const datasetRaw = String(req.params.dataset ?? "").trim();
    const dataset =
      datasetRaw === "app_logs" || datasetRaw === "log_export_events"
        ? datasetRaw
        : null;
    const retentionDays = Number(req.body?.retentionDays);
    if (!dataset || !Number.isFinite(retentionDays) || retentionDays < 1) {
      res.status(400).json({ ok: false, error: "Invalid policy update payload" });
      return;
    }
    const updated = store.updatePolicy(dataset, retentionDays);
    if (!updated) {
      res.status(404).json({ ok: false, error: "Policy not found" });
      return;
    }
    res.json({ ok: true, data: updated });
  });

  router.post("/purge/dry-run", context.guards.permission("retention:run"), (_req, res) => {
    const policies = store.listPolicies();
    const appLogsPolicy = policies.find((item) => item.dataset === "app_logs");
    const exportPolicy = policies.find((item) => item.dataset === "log_export_events");
    const result = store.runPurge({
      mode: "dry-run",
      appLogRetentionDays: appLogsPolicy?.retentionDays ?? 30,
      exportRetentionDays: exportPolicy?.retentionDays ?? 90,
    });
    res.json({ ok: true, data: result });
  });

  router.post("/purge/run", context.guards.permission("retention:run"), (_req, res) => {
    const policies = store.listPolicies();
    const appLogsPolicy = policies.find((item) => item.dataset === "app_logs");
    const exportPolicy = policies.find((item) => item.dataset === "log_export_events");
    const result = store.runPurge({
      mode: "run",
      appLogRetentionDays: appLogsPolicy?.retentionDays ?? 30,
      exportRetentionDays: exportPolicy?.retentionDays ?? 90,
    });
    res.json({ ok: true, data: result });
  });

  return router;
};

export const retentionApiPlugin: ApiPluginDefinition = {
  id: "custom-retention",
  mountPath: "/plugin/retention",
  register: (app, context) => {
    app.use("/plugin/retention", buildRouter(context));
  },
};
