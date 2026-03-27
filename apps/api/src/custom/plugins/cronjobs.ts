import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type CronScheduleType = "cron" | "interval";
type CronConcurrencyPolicy = "forbid_overlap" | "allow_overlap";
type CronRunStatus = "running" | "succeeded" | "failed" | "dead_letter";

type CronJob = {
  id: string;
  name: string;
  targetPath: string;
  scheduleType: CronScheduleType;
  cronExpression: string | null;
  intervalMinutes: number | null;
  timezone: string;
  enabled: boolean;
  concurrencyPolicy: CronConcurrencyPolicy;
  retryLimit: number;
  timeoutSeconds: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type CronRun = {
  id: string;
  jobId: string;
  status: CronRunStatus;
  idempotencyKey: string;
  startedAt: string;
  finishedAt: string | null;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  resultJson: string | null;
  createdAt: string;
  updatedAt: string;
};

class CronjobsStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cron_jobs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        target_path TEXT NOT NULL,
        schedule_type TEXT NOT NULL,
        cron_expression TEXT,
        interval_minutes INTEGER,
        timezone TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        concurrency_policy TEXT NOT NULL,
        retry_limit INTEGER NOT NULL,
        timeout_seconds INTEGER NOT NULL,
        next_run_at TEXT,
        last_run_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cron_jobs_enabled_next_run ON cron_jobs(enabled, next_run_at);

      CREATE TABLE IF NOT EXISTS cron_runs (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        status TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        attempts INTEGER NOT NULL,
        max_attempts INTEGER NOT NULL,
        error TEXT,
        result_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cron_runs_job_created ON cron_runs(job_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS cron_dispatches (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        job_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL,
        max_attempts INTEGER NOT NULL,
        error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_cron_dispatches_idem ON cron_dispatches(job_id, idempotency_key);

      CREATE TABLE IF NOT EXISTS cron_lock_state (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        acquired_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
    `);

    this.seedDefaults();
  }

  private recordAuditEvent(message: string, payload: Record<string, unknown>) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO app_logs (
            id, timestamp, level, direction, source, path, method, status_code,
            correlation_id, trace_id, actor_user_id, actor_email, message, payload
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `log_${randomUUID()}`,
        now,
        "info",
        "internal",
        "plugin.cronjobs",
        "/plugin/cronjobs",
        "INTERNAL",
        200,
        `corr_${randomUUID()}`,
        `trace_${randomUUID()}`,
        null,
        null,
        message,
        JSON.stringify(payload),
      );
  }

  private seedDefaults() {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO cron_lock_state (id, owner_id, acquired_at, expires_at)
          VALUES ('leader_lock', 'bootstrap', ?, ?)
          ON CONFLICT(id) DO NOTHING
        `,
      )
      .run(now, new Date(Date.now() + 5 * 60 * 1000).toISOString());
  }

  listJobs(): CronJob[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            target_path AS targetPath,
            schedule_type AS scheduleType,
            cron_expression AS cronExpression,
            interval_minutes AS intervalMinutes,
            timezone,
            enabled,
            concurrency_policy AS concurrencyPolicy,
            retry_limit AS retryLimit,
            timeout_seconds AS timeoutSeconds,
            next_run_at AS nextRunAt,
            last_run_at AS lastRunAt,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM cron_jobs
          ORDER BY created_at DESC
        `,
      )
      .all()
      .map((row) => ({
        ...(row as Omit<CronJob, "enabled"> & { enabled: number }),
        enabled: Number((row as { enabled: number }).enabled) === 1,
      })) as CronJob[];
  }

  getJob(id: string): CronJob | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            target_path AS targetPath,
            schedule_type AS scheduleType,
            cron_expression AS cronExpression,
            interval_minutes AS intervalMinutes,
            timezone,
            enabled,
            concurrency_policy AS concurrencyPolicy,
            retry_limit AS retryLimit,
            timeout_seconds AS timeoutSeconds,
            next_run_at AS nextRunAt,
            last_run_at AS lastRunAt,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM cron_jobs
          WHERE id = ?
        `,
      )
      .get(id) as (Omit<CronJob, "enabled"> & { enabled: number }) | undefined;

    if (!row) {
      return null;
    }
    return { ...row, enabled: Number(row.enabled) === 1 };
  }

  createJob(input: Omit<CronJob, "id" | "createdAt" | "updatedAt" | "lastRunAt">): CronJob {
    const now = new Date().toISOString();
    const job: CronJob = {
      ...input,
      id: `cron_job_${randomUUID()}`,
      lastRunAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO cron_jobs (
            id, name, target_path, schedule_type, cron_expression, interval_minutes, timezone, enabled,
            concurrency_policy, retry_limit, timeout_seconds, next_run_at, last_run_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        job.id,
        job.name,
        job.targetPath,
        job.scheduleType,
        job.cronExpression,
        job.intervalMinutes,
        job.timezone,
        job.enabled ? 1 : 0,
        job.concurrencyPolicy,
        job.retryLimit,
        job.timeoutSeconds,
        job.nextRunAt,
        job.lastRunAt,
        job.createdAt,
        job.updatedAt,
      );

    return job;
  }

  updateJob(id: string, input: Partial<CronJob>): CronJob | null {
    const current = this.getJob(id);
    if (!current) {
      return null;
    }
    const next: CronJob = {
      ...current,
      ...input,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
          UPDATE cron_jobs
          SET name = ?, target_path = ?, schedule_type = ?, cron_expression = ?, interval_minutes = ?, timezone = ?,
              enabled = ?, concurrency_policy = ?, retry_limit = ?, timeout_seconds = ?, next_run_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        next.name,
        next.targetPath,
        next.scheduleType,
        next.cronExpression,
        next.intervalMinutes,
        next.timezone,
        next.enabled ? 1 : 0,
        next.concurrencyPolicy,
        next.retryLimit,
        next.timeoutSeconds,
        next.nextRunAt,
        next.updatedAt,
        id,
      );

    const updated = this.getJob(id);
    this.recordAuditEvent("cron.job.updated", {
      jobId: id,
      scheduleType: updated?.scheduleType ?? next.scheduleType,
      enabled: updated?.enabled ?? next.enabled,
    });
    return updated;
  }

  listRuns(jobId?: string): CronRun[] {
    const query = jobId
      ? `
          SELECT
            id,
            job_id AS jobId,
            status,
            idempotency_key AS idempotencyKey,
            started_at AS startedAt,
            finished_at AS finishedAt,
            attempts,
            max_attempts AS maxAttempts,
            error,
            result_json AS resultJson,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM cron_runs
          WHERE job_id = ?
          ORDER BY created_at DESC
          LIMIT 200
        `
      : `
          SELECT
            id,
            job_id AS jobId,
            status,
            idempotency_key AS idempotencyKey,
            started_at AS startedAt,
            finished_at AS finishedAt,
            attempts,
            max_attempts AS maxAttempts,
            error,
            result_json AS resultJson,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM cron_runs
          ORDER BY created_at DESC
          LIMIT 200
        `;

    return (jobId ? this.db.prepare(query).all(jobId) : this.db.prepare(query).all()) as CronRun[];
  }

  getRun(id: string): CronRun | null {
    return (
      (this.db
        .prepare(
          `
            SELECT
              id,
              job_id AS jobId,
              status,
              idempotency_key AS idempotencyKey,
              started_at AS startedAt,
              finished_at AS finishedAt,
              attempts,
              max_attempts AS maxAttempts,
              error,
              result_json AS resultJson,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM cron_runs
            WHERE id = ?
          `,
        )
        .get(id) as CronRun | undefined) ?? null
    );
  }

  getRunByIdempotency(jobId: string, idempotencyKey: string): CronRun | null {
    const dispatch = this.db
      .prepare(
        `
          SELECT run_id AS runId
          FROM cron_dispatches
          WHERE job_id = ? AND idempotency_key = ?
        `,
      )
      .get(jobId, idempotencyKey) as { runId: string } | undefined;
    if (!dispatch?.runId) {
      return null;
    }
    return this.getRun(dispatch.runId);
  }

  hasRunningRun(jobId: string): boolean {
    const row = this.db
      .prepare("SELECT COUNT(1) AS total FROM cron_runs WHERE job_id = ? AND status = 'running'")
      .get(jobId) as { total: number } | undefined;
    return Number(row?.total ?? 0) > 0;
  }

  executeRun(input: {
    jobId: string;
    idempotencyKey: string;
    simulateFailure: boolean;
    retryAttempt?: number;
  }): { run: CronRun; deduplicated: boolean } | null {
    const job = this.getJob(input.jobId);
    if (!job) {
      return null;
    }

    const existing = this.getRunByIdempotency(job.id, input.idempotencyKey);
    if (existing) {
      return { run: existing, deduplicated: true };
    }

    const now = new Date().toISOString();
    const runId = `cron_run_${randomUUID()}`;
    const maxAttempts = Math.max(1, job.retryLimit + 1);
    const attempts = input.retryAttempt ? Math.max(1, input.retryAttempt) : 1;
    const status: CronRunStatus = input.simulateFailure
      ? attempts >= maxAttempts
        ? "dead_letter"
        : "failed"
      : "succeeded";
    const error = input.simulateFailure ? "Simulated run failure" : null;
    const resultJson = input.simulateFailure
      ? null
      : JSON.stringify({ dispatchedTo: job.targetPath, timestamp: now });

    this.recordAuditEvent("cron.run.started", {
      jobId: job.id,
      idempotencyKey: input.idempotencyKey,
      attempt: attempts,
    });

    this.db
      .prepare(
        `
          INSERT INTO cron_runs (
            id, job_id, status, idempotency_key, started_at, finished_at, attempts, max_attempts, error, result_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        runId,
        job.id,
        status,
        input.idempotencyKey,
        now,
        now,
        attempts,
        maxAttempts,
        error,
        resultJson,
        now,
        now,
      );

    this.db
      .prepare(
        `
          INSERT INTO cron_dispatches (
            id, run_id, job_id, idempotency_key, status, attempts, max_attempts, error, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `cron_dispatch_${randomUUID()}`,
        runId,
        job.id,
        input.idempotencyKey,
        status,
        attempts,
        maxAttempts,
        error,
        now,
        now,
      );

    this.db
      .prepare(
        `
          UPDATE cron_jobs
          SET last_run_at = ?, next_run_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(now, computeNextRunAt(job.scheduleType, job.cronExpression, job.intervalMinutes, job.timezone), now, job.id);

    if (status === "succeeded") {
      this.recordAuditEvent("cron.run.succeeded", {
        jobId: job.id,
        runId,
        idempotencyKey: input.idempotencyKey,
      });
    } else {
      this.recordAuditEvent("cron.run.failed", {
        jobId: job.id,
        runId,
        idempotencyKey: input.idempotencyKey,
        status,
        error,
      });
    }

    return { run: this.getRun(runId) as CronRun, deduplicated: false };
  }
}

const storesByPath = new Map<string, CronjobsStore>();

const getStore = (sqlitePath: string): CronjobsStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new CronjobsStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const safeText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const isValidTimezone = (timezone: string): boolean => {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
};

const isValidCronExpression = (value: string): boolean => {
  const parts = value.trim().split(/\s+/);
  if (parts.length !== 5) {
    return false;
  }
  return parts.every((part) => /^(\*|\d+|\*\/\d+)$/.test(part));
};

const cronMatches = (expression: string, date: Date): boolean => {
  const [minute, hour] = expression.trim().split(/\s+/);
  const minuteValue = date.getUTCMinutes();
  const hourValue = date.getUTCHours();

  const minuteMatch =
    minute === "*" ||
    (minute.startsWith("*/") && minuteValue % Math.max(1, Number(minute.slice(2))) === 0) ||
    Number(minute) === minuteValue;
  const hourMatch =
    hour === "*" ||
    (hour.startsWith("*/") && hourValue % Math.max(1, Number(hour.slice(2))) === 0) ||
    Number(hour) === hourValue;
  return minuteMatch && hourMatch;
};

const computeNextRunAt = (
  scheduleType: CronScheduleType,
  cronExpression: string | null,
  intervalMinutes: number | null,
  timezone: string,
): string | null => {
  if (!isValidTimezone(timezone)) {
    return null;
  }
  const now = new Date();

  if (scheduleType === "interval") {
    const interval = Math.max(1, Number(intervalMinutes ?? 1));
    return new Date(now.getTime() + interval * 60 * 1000).toISOString();
  }

  if (!cronExpression || !isValidCronExpression(cronExpression)) {
    return null;
  }

  for (let offset = 1; offset <= 24 * 60; offset += 1) {
    const candidate = new Date(now.getTime() + offset * 60 * 1000);
    if (cronMatches(cronExpression, candidate)) {
      return candidate.toISOString();
    }
  }
  return null;
};

const parseRetryAttempt = (value: unknown): number | undefined => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }
  return Math.max(1, Math.floor(parsed));
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/jobs", context.guards.permission("cronjobs:list"), (_req, res) => {
    res.json({ data: store.listJobs() });
  });

  router.post("/jobs", context.guards.permission("cronjobs:create"), (req, res) => {
    const name = safeText(req.body?.name);
    const targetPath = safeText(req.body?.targetPath);
    const scheduleType: CronScheduleType = req.body?.scheduleType === "interval" ? "interval" : "cron";
    const cronExpression = safeText(req.body?.cronExpression) || null;
    const intervalMinutes = Number.isFinite(Number(req.body?.intervalMinutes))
      ? Math.max(1, Math.floor(Number(req.body.intervalMinutes)))
      : null;
    const timezone = safeText(req.body?.timezone) || "UTC";
    const enabled = req.body?.enabled !== false;
    const concurrencyPolicy: CronConcurrencyPolicy =
      req.body?.concurrencyPolicy === "allow_overlap" ? "allow_overlap" : "forbid_overlap";
    const retryLimit = Number.isFinite(Number(req.body?.retryLimit))
      ? Math.max(0, Math.min(Math.floor(Number(req.body.retryLimit)), 10))
      : 2;
    const timeoutSeconds = Number.isFinite(Number(req.body?.timeoutSeconds))
      ? Math.max(5, Math.min(Math.floor(Number(req.body.timeoutSeconds)), 3600))
      : 120;

    if (!name || !targetPath) {
      res.status(400).json({ ok: false, error: "name and targetPath are required" });
      return;
    }
    if (!isValidTimezone(timezone)) {
      res.status(400).json({ ok: false, error: "Invalid timezone" });
      return;
    }
    if (scheduleType === "cron" && (!cronExpression || !isValidCronExpression(cronExpression))) {
      res.status(400).json({ ok: false, error: "Invalid cron expression" });
      return;
    }
    if (scheduleType === "interval" && !intervalMinutes) {
      res.status(400).json({ ok: false, error: "intervalMinutes is required for interval schedules" });
      return;
    }

    const created = store.createJob({
      name,
      targetPath,
      scheduleType,
      cronExpression: scheduleType === "cron" ? cronExpression : null,
      intervalMinutes: scheduleType === "interval" ? intervalMinutes : null,
      timezone,
      enabled,
      concurrencyPolicy,
      retryLimit,
      timeoutSeconds,
      nextRunAt: computeNextRunAt(
        scheduleType,
        scheduleType === "cron" ? cronExpression : null,
        scheduleType === "interval" ? intervalMinutes : null,
        timezone,
      ),
    });

    res.status(201).json({ ok: true, data: created });
  });

  router.put("/jobs/:id", context.guards.permission("cronjobs:update"), (req, res) => {
    const id = safeText(req.params.id);
    if (!id) {
      res.status(400).json({ ok: false, error: "Job id is required" });
      return;
    }

    const current = store.getJob(id);
    if (!current) {
      res.status(404).json({ ok: false, error: "Cron job not found" });
      return;
    }

    const scheduleType: CronScheduleType = req.body?.scheduleType === "interval" ? "interval" : current.scheduleType;
    const timezone = safeText(req.body?.timezone) || current.timezone;
    const cronExpression =
      req.body?.cronExpression !== undefined
        ? safeText(req.body.cronExpression) || null
        : current.cronExpression;
    const intervalMinutes =
      req.body?.intervalMinutes !== undefined
        ? Number.isFinite(Number(req.body.intervalMinutes))
          ? Math.max(1, Math.floor(Number(req.body.intervalMinutes)))
          : null
        : current.intervalMinutes;

    if (!isValidTimezone(timezone)) {
      res.status(400).json({ ok: false, error: "Invalid timezone" });
      return;
    }
    if (scheduleType === "cron" && (!cronExpression || !isValidCronExpression(cronExpression))) {
      res.status(400).json({ ok: false, error: "Invalid cron expression" });
      return;
    }
    if (scheduleType === "interval" && !intervalMinutes) {
      res.status(400).json({ ok: false, error: "intervalMinutes is required for interval schedules" });
      return;
    }

    const updated = store.updateJob(id, {
      name: req.body?.name !== undefined ? safeText(req.body.name) || current.name : current.name,
      targetPath:
        req.body?.targetPath !== undefined ? safeText(req.body.targetPath) || current.targetPath : current.targetPath,
      scheduleType,
      cronExpression: scheduleType === "cron" ? cronExpression : null,
      intervalMinutes: scheduleType === "interval" ? intervalMinutes : null,
      timezone,
      enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : current.enabled,
      concurrencyPolicy:
        req.body?.concurrencyPolicy === "allow_overlap" ? "allow_overlap" : current.concurrencyPolicy,
      retryLimit:
        req.body?.retryLimit !== undefined
          ? Math.max(0, Math.min(Math.floor(Number(req.body.retryLimit)), 10))
          : current.retryLimit,
      timeoutSeconds:
        req.body?.timeoutSeconds !== undefined
          ? Math.max(5, Math.min(Math.floor(Number(req.body.timeoutSeconds)), 3600))
          : current.timeoutSeconds,
      nextRunAt: computeNextRunAt(
        scheduleType,
        scheduleType === "cron" ? cronExpression : null,
        scheduleType === "interval" ? intervalMinutes : null,
        timezone,
      ),
    });

    res.json({ ok: true, data: updated });
  });

  router.post("/jobs/:id/run", context.guards.permission("cronjobs:run"), (req, res) => {
    const id = safeText(req.params.id);
    if (!id) {
      res.status(400).json({ ok: false, error: "Job id is required" });
      return;
    }
    const job = store.getJob(id);
    if (!job) {
      res.status(404).json({ ok: false, error: "Cron job not found" });
      return;
    }
    if (job.concurrencyPolicy === "forbid_overlap" && store.hasRunningRun(job.id)) {
      res.status(409).json({ ok: false, error: "Job already has a running execution" });
      return;
    }

    const fireWindow =
      safeText(req.body?.fireWindow) ||
      new Date().toISOString().slice(0, 16); // minute bucket
    const idempotencyKey = `${job.id}:${fireWindow}`;
    const execution = store.executeRun({
      jobId: job.id,
      idempotencyKey,
      simulateFailure: req.body?.simulateFailure === true,
      retryAttempt: parseRetryAttempt(req.body?.retryAttempt),
    });
    if (!execution) {
      res.status(404).json({ ok: false, error: "Cron job not found" });
      return;
    }
    res.status(execution.deduplicated ? 200 : 201).json({
      ok: true,
      deduplicated: execution.deduplicated,
      data: execution.run,
    });
  });

  router.get("/runs", context.guards.permission("cronjobs:list"), (req, res) => {
    const jobId = safeText(req.query.jobId);
    res.json({ data: store.listRuns(jobId || undefined) });
  });

  router.get("/runs/:id", context.guards.permission("cronjobs:list"), (req, res) => {
    const id = safeText(req.params.id);
    const run = store.getRun(id);
    if (!run) {
      res.status(404).json({ ok: false, error: "Cron run not found" });
      return;
    }
    res.json({ data: run });
  });

  return router;
};

export const cronjobsApiPlugin: ApiPluginDefinition = {
  id: "cronjobs",
  mountPath: "/plugin/cronjobs",
  register: (app, context) => {
    app.use("/plugin/cronjobs", buildRouter(context));
  },
};
