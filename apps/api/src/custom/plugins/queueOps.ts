import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import { Job, Queue } from "bullmq";
import IORedis from "ioredis";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import { emitQueueJobLifecycleEvents } from "../services/queueOpsWorkflowEvents";
import { createSqliteWorkflowRunEventStore } from "../services/workflowRunEventStore";

type QueueState = "queued" | "running" | "failed" | "completed" | "cancelled";
type QueueLifecycleState = "queued" | "running" | "retrying" | "failed" | "dead_letter" | "completed" | "cancelled";

type QueueHealth = {
  queueName: string;
  paused: boolean;
  totals: Record<QueueState, number>;
  oldestQueuedAt: string | null;
};

type QueueJob = {
  id: string;
  queueName: string;
  workflowId: string;
  stepName: string;
  state: QueueState;
  lifecycleState: QueueLifecycleState;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  payload: string | null;
  createdAt: string;
  updatedAt: string;
  nextRunAt: string | null;
};

const queueNames = [
  "trello_ingest",
  "ai_processing",
  "rag_enrichment",
  "indesign_push",
  "canto_push",
] as const;

const resolveQueueLifecycleState = (state: QueueState, attempts: number, maxAttempts: number): QueueLifecycleState => {
  if (state === "failed") {
    if (attempts >= maxAttempts) {
      return "dead_letter";
    }
    if (attempts > 0) {
      return "retrying";
    }
  }
  return state;
};

interface QueueOpsStore {
  getQueueHealth: () => Promise<QueueHealth[]>;
  listJobs: (input: { queueName?: string; state?: QueueState; limit: number }) => Promise<QueueJob[]>;
  getJobById: (id: string) => Promise<QueueJob | null>;
  setQueuePaused: (queueName: string, paused: boolean) => Promise<boolean>;
  retryJob: (id: string) => Promise<QueueJob | null>;
  addDemoJob: (input: {
    queueName: string;
    workflowId: string;
    stepName: string;
    state: QueueState;
    payload?: string;
    error?: string | null;
  }) => Promise<QueueJob>;
}

class SqliteQueueOpsStore implements QueueOpsStore {
  private readonly db: DatabaseSync;
  private withLifecycle(job: Omit<QueueJob, "lifecycleState">): QueueJob {
    return {
      ...job,
      lifecycleState: resolveQueueLifecycleState(job.state, Number(job.attempts), Number(job.maxAttempts)),
    };
  }

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_queue_controls (
        queue_name TEXT PRIMARY KEY,
        paused INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workflow_queue_jobs (
        id TEXT PRIMARY KEY,
        queue_name TEXT NOT NULL,
        workflow_id TEXT NOT NULL,
        step_name TEXT NOT NULL,
        state TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        error TEXT,
        payload TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        next_run_at TEXT
      );
    `);
    this.seedDefaults();
  }

  private seedDefaults() {
    const now = new Date().toISOString();
    for (const queueName of queueNames) {
      this.db
        .prepare(
          `
            INSERT INTO workflow_queue_controls (queue_name, paused, updated_at)
            VALUES (?, 0, ?)
            ON CONFLICT(queue_name) DO NOTHING
          `,
        )
        .run(queueName, now);
    }
  }

  async getQueueHealth(): Promise<QueueHealth[]> {
    return queueNames.map((queueName) => {
      const pausedRow = this.db
        .prepare("SELECT paused FROM workflow_queue_controls WHERE queue_name = ?")
        .get(queueName) as { paused?: number } | undefined;

      const stateRows = this.db
        .prepare(
          `
            SELECT state, COUNT(1) AS total
            FROM workflow_queue_jobs
            WHERE queue_name = ?
            GROUP BY state
          `,
        )
        .all(queueName) as Array<{ state: QueueState; total: number }>;

      const oldestQueuedRow = this.db
        .prepare(
          `
            SELECT MIN(created_at) AS oldest
            FROM workflow_queue_jobs
            WHERE queue_name = ? AND state = 'queued'
          `,
        )
        .get(queueName) as { oldest?: string | null } | undefined;

      const totals: Record<QueueState, number> = {
        queued: 0,
        running: 0,
        failed: 0,
        completed: 0,
        cancelled: 0,
      };
      for (const row of stateRows) {
        totals[row.state] = Number(row.total ?? 0);
      }

      return {
        queueName,
        paused: Number(pausedRow?.paused ?? 0) === 1,
        totals,
        oldestQueuedAt: oldestQueuedRow?.oldest ?? null,
      };
    });
  }

  async listJobs(input: {
    queueName?: string;
    state?: QueueState;
    limit: number;
  }): Promise<QueueJob[]> {
    let query = `
      SELECT
        id,
        queue_name AS queueName,
        workflow_id AS workflowId,
        step_name AS stepName,
        state,
        attempts,
        max_attempts AS maxAttempts,
        error,
        payload,
        created_at AS createdAt,
        updated_at AS updatedAt,
        next_run_at AS nextRunAt
      FROM workflow_queue_jobs
      WHERE 1=1
    `;
    const params: Array<string | number> = [];

    if (input.queueName && queueNames.includes(input.queueName as (typeof queueNames)[number])) {
      query += " AND queue_name = ?";
      params.push(input.queueName);
    }

    if (input.state) {
      query += " AND state = ?";
      params.push(input.state);
    }

    query += " ORDER BY updated_at DESC LIMIT ?";
    params.push(input.limit);

    const rows = this.db.prepare(query).all(...params) as Array<Omit<QueueJob, "lifecycleState">>;
    return rows.map((row) => this.withLifecycle(row));
  }

  async getJobById(id: string): Promise<QueueJob | null> {
    const job = this.db
      .prepare(
        `
          SELECT
            id,
            queue_name AS queueName,
            workflow_id AS workflowId,
            step_name AS stepName,
            state,
            attempts,
            max_attempts AS maxAttempts,
            error,
            payload,
            created_at AS createdAt,
            updated_at AS updatedAt,
            next_run_at AS nextRunAt
          FROM workflow_queue_jobs
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(id) as Omit<QueueJob, "lifecycleState"> | undefined;
    return job ? this.withLifecycle(job) : null;
  }

  async setQueuePaused(queueName: string, paused: boolean): Promise<boolean> {
    if (!queueNames.includes(queueName as (typeof queueNames)[number])) {
      return false;
    }

    const result = this.db
      .prepare(
        `
          UPDATE workflow_queue_controls
          SET paused = ?, updated_at = ?
          WHERE queue_name = ?
        `,
      )
      .run(paused ? 1 : 0, new Date().toISOString(), queueName);

    return Number(result.changes ?? 0) > 0;
  }

  async retryJob(id: string): Promise<QueueJob | null> {
    const job = this.db
      .prepare(
        `
          SELECT
            id,
            queue_name AS queueName,
            workflow_id AS workflowId,
            step_name AS stepName,
            state,
            attempts,
            max_attempts AS maxAttempts,
            error,
            payload,
            created_at AS createdAt,
            updated_at AS updatedAt,
            next_run_at AS nextRunAt
          FROM workflow_queue_jobs
          WHERE id = ?
        `,
      )
      .get(id) as Omit<QueueJob, "lifecycleState"> | undefined;

    if (!job || job.state !== "failed") {
      return null;
    }

    const nextAttempts = Math.min(job.attempts + 1, job.maxAttempts);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE workflow_queue_jobs
          SET state = 'queued', attempts = ?, error = NULL, next_run_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(nextAttempts, now, now, id);

    const retried = this.db
      .prepare(
        `
          SELECT
            id,
            queue_name AS queueName,
            workflow_id AS workflowId,
            step_name AS stepName,
            state,
            attempts,
            max_attempts AS maxAttempts,
            error,
            payload,
            created_at AS createdAt,
            updated_at AS updatedAt,
            next_run_at AS nextRunAt
          FROM workflow_queue_jobs
          WHERE id = ?
        `,
      )
      .get(id) as Omit<QueueJob, "lifecycleState"> | null;
    return retried ? this.withLifecycle(retried) : null;
  }

  async addDemoJob(input: {
    queueName: string;
    workflowId: string;
    stepName: string;
    state: QueueState;
    payload?: string;
    error?: string | null;
  }): Promise<QueueJob> {
    const now = new Date().toISOString();
    const id = `job_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO workflow_queue_jobs (
            id, queue_name, workflow_id, step_name, state, attempts, max_attempts, error, payload, created_at, updated_at, next_run_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        input.queueName,
        input.workflowId,
        input.stepName,
        input.state,
        0,
        3,
        input.error ?? null,
        input.payload ?? null,
        now,
        now,
        input.state === "queued" ? now : null,
      );

    const created = this.db
      .prepare(
        `
          SELECT
            id,
            queue_name AS queueName,
            workflow_id AS workflowId,
            step_name AS stepName,
            state,
            attempts,
            max_attempts AS maxAttempts,
            error,
            payload,
            created_at AS createdAt,
            updated_at AS updatedAt,
            next_run_at AS nextRunAt
          FROM workflow_queue_jobs
          WHERE id = ?
        `,
      )
      .get(id) as Omit<QueueJob, "lifecycleState">;
    return this.withLifecycle(created);
  }
}

class BullMqQueueOpsStore implements QueueOpsStore {
  private readonly connection: IORedis;
  private readonly queueMap = new Map<string, Queue>();

  constructor(redisUrl: string) {
    this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
  }

  private getQueue(queueName: string): Queue {
    const existing = this.queueMap.get(queueName);
    if (existing) {
      return existing;
    }

    const created = new Queue(`workflow:${queueName}`, {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 3,
        removeOnComplete: false,
        removeOnFail: false,
      },
    });
    this.queueMap.set(queueName, created);
    return created;
  }

  private normalizeState(state: string): QueueState {
    if (state === "active") {
      return "running";
    }
    if (state === "waiting" || state === "delayed" || state === "prioritized" || state === "waiting-children") {
      return "queued";
    }
    if (state === "failed") {
      return "failed";
    }
    if (state === "completed") {
      return "completed";
    }
    return "cancelled";
  }

  private async toQueueJob(queueName: string, job: Job): Promise<QueueJob> {
    const state = this.normalizeState(await job.getState());
    const attempts = Number(job.attemptsMade);
    const maxAttempts = Number(job.opts.attempts ?? 1);
    return {
      id: String(job.id),
      queueName,
      workflowId: typeof job.data?.workflowId === "string" ? job.data.workflowId : "",
      stepName: typeof job.name === "string" ? job.name : "workflow_step",
      state,
      lifecycleState: resolveQueueLifecycleState(state, attempts, maxAttempts),
      attempts,
      maxAttempts,
      error: job.failedReason ?? null,
      payload: JSON.stringify(job.data ?? {}),
      createdAt: new Date(job.timestamp).toISOString(),
      updatedAt: new Date(job.processedOn ?? job.timestamp).toISOString(),
      nextRunAt: job.delay ? new Date(job.timestamp + job.delay).toISOString() : null,
    };
  }

  async getQueueHealth(): Promise<QueueHealth[]> {
    const health = await Promise.all(
      queueNames.map(async (queueName) => {
        const queue = this.getQueue(queueName);
        const counts = await queue.getJobCounts(
          "waiting",
          "active",
          "failed",
          "completed",
          "delayed",
          "prioritized",
          "waiting-children",
        );
        const paused = await queue.isPaused();
        const oldestQueued = await queue.getJobs(["waiting", "delayed", "prioritized"], 0, 0, true);
        const oldestQueuedAt = oldestQueued[0]?.timestamp
          ? new Date(oldestQueued[0].timestamp).toISOString()
          : null;

        const totals: Record<QueueState, number> = {
          queued:
            (counts.waiting ?? 0) +
            (counts.delayed ?? 0) +
            (counts.prioritized ?? 0) +
            (counts["waiting-children"] ?? 0),
          running: counts.active ?? 0,
          failed: counts.failed ?? 0,
          completed: counts.completed ?? 0,
          cancelled: 0,
        };

        return {
          queueName,
          paused,
          totals,
          oldestQueuedAt,
        };
      }),
    );

    return health;
  }

  async listJobs(input: { queueName?: string; state?: QueueState; limit: number }): Promise<QueueJob[]> {
    const targetQueues = input.queueName && queueNames.includes(input.queueName as (typeof queueNames)[number])
      ? [input.queueName]
      : [...queueNames];

    const jobTypes: Array<"waiting" | "active" | "failed" | "completed" | "delayed" | "prioritized" | "waiting-children"> =
      input.state === "queued"
        ? ["waiting", "delayed", "prioritized", "waiting-children"]
        : input.state === "running"
          ? ["active"]
          : input.state === "failed"
            ? ["failed"]
            : input.state === "completed"
              ? ["completed"]
              : ["waiting", "active", "failed", "completed", "delayed", "prioritized", "waiting-children"];

    const perQueueLimit = Math.max(10, input.limit);
    const jobs = await Promise.all(
      targetQueues.map(async (queueName) => {
        const queue = this.getQueue(queueName);
        const found = await queue.getJobs(jobTypes, 0, perQueueLimit - 1, false);
        const mapped = await Promise.all(found.map((job) => this.toQueueJob(queueName, job)));
        return mapped;
      }),
    );

    return jobs.flat().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, input.limit);
  }

  async getJobById(id: string): Promise<QueueJob | null> {
    for (const queueName of queueNames) {
      const queue = this.getQueue(queueName);
      const job = await queue.getJob(id);
      if (!job) {
        continue;
      }
      return this.toQueueJob(queueName, job);
    }
    return null;
  }

  async setQueuePaused(queueName: string, paused: boolean): Promise<boolean> {
    if (!queueNames.includes(queueName as (typeof queueNames)[number])) {
      return false;
    }
    const queue = this.getQueue(queueName);
    if (paused) {
      await queue.pause();
    } else {
      await queue.resume();
    }
    return true;
  }

  async retryJob(id: string): Promise<QueueJob | null> {
    for (const queueName of queueNames) {
      const queue = this.getQueue(queueName);
      const job = await queue.getJob(id);
      if (!job) {
        continue;
      }
      const state = await job.getState();
      if (state !== "failed") {
        return null;
      }
      await job.retry();
      const retried = await queue.getJob(id);
      return retried ? this.toQueueJob(queueName, retried) : null;
    }

    return null;
  }

  async addDemoJob(input: {
    queueName: string;
    workflowId: string;
    stepName: string;
    state: QueueState;
    payload?: string;
    error?: string | null;
  }): Promise<QueueJob> {
    const queue = this.getQueue(input.queueName);
    let payloadValue: unknown = input.payload ?? null;
    if (typeof payloadValue === "string") {
      try {
        payloadValue = JSON.parse(payloadValue) as unknown;
      } catch {
        payloadValue = input.payload;
      }
    }
    const payloadObject =
      payloadValue && typeof payloadValue === "object" && !Array.isArray(payloadValue)
        ? (payloadValue as Record<string, unknown>)
        : undefined;
    const correlationId =
      typeof payloadObject?.correlationId === "string" && payloadObject.correlationId.trim().length > 0
        ? payloadObject.correlationId.trim()
        : undefined;
    const idempotencyKey =
      typeof payloadObject?.idempotencyKey === "string" && payloadObject.idempotencyKey.trim().length > 0
        ? payloadObject.idempotencyKey.trim()
        : undefined;
    const simulateFailure = payloadObject?.simulateFailure === true;
    const failureMode: "retryable" | "unrecoverable" | undefined =
      payloadObject?.failureMode === "retryable" || payloadObject?.failureMode === "unrecoverable"
        ? payloadObject.failureMode
        : undefined;
    const job = await queue.add(
      input.stepName,
      {
        workflowId: input.workflowId,
        correlationId,
        idempotencyKey,
        simulateFailure,
        failureMode,
        payload: payloadValue,
        seededState: input.state,
        seededError: input.error ?? null,
      },
      {
        jobId: `job_${randomUUID()}`,
        attempts: 3,
      },
    );

    return this.toQueueJob(input.queueName, job);
  }
}

const sqliteStoreByPath = new Map<string, SqliteQueueOpsStore>();
const bullMqStoreByKey = new Map<string, BullMqQueueOpsStore>();

const getSqliteStore = (sqlitePath: string): SqliteQueueOpsStore => {
  const existing = sqliteStoreByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new SqliteQueueOpsStore(sqlitePath);
  sqliteStoreByPath.set(sqlitePath, created);
  return created;
};

const getBullMqStore = (redisUrl: string): BullMqQueueOpsStore => {
  const existing = bullMqStoreByKey.get(redisUrl);
  if (existing) {
    return existing;
  }
  const created = new BullMqQueueOpsStore(redisUrl);
  bullMqStoreByKey.set(redisUrl, created);
  return created;
};

const getStore = (sqlitePath: string): QueueOpsStore => {
  const provider = (process.env.QUEUE_PROVIDER ?? "sqlite").trim().toLowerCase();
  if (provider === "bullmq") {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (!redisUrl) {
      throw new Error("QUEUE_PROVIDER is bullmq but REDIS_URL is not set");
    }
    return getBullMqStore(redisUrl);
  }
  return getSqliteStore(sqlitePath);
};

const getProviderMeta = () => {
  const provider = (process.env.QUEUE_PROVIDER ?? "sqlite").trim().toLowerCase();
  return {
    provider,
    redisConfigured: Boolean(process.env.REDIS_URL?.trim()),
    queueNames: [...queueNames],
  };
};

const isQueueState = (value: string): value is QueueState => {
  return (
    value === "queued" ||
    value === "running" ||
    value === "failed" ||
    value === "completed" ||
    value === "cancelled"
  );
};

const createQueueRunEventStore = (filePath: string) =>
  createSqliteWorkflowRunEventStore({
    db: new DatabaseSync(filePath),
    tableName: "workflow_queue_run_events",
    idPrefix: "queue_event",
    reuseLastCorrelationId: true,
  });

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);
  const eventStore = createQueueRunEventStore(context.sqlitePath);

  router.get("/meta", context.guards.permission("queues:list"), (_req, res) => {
    res.json({ data: getProviderMeta() });
  });

  router.get("/health", context.guards.permission("queues:list"), async (_req, res) => {
    const data = await store.getQueueHealth();
    res.json({ data });
  });

  router.get("/jobs", context.guards.permission("queues:list"), async (req, res) => {
    const queueName = typeof req.query.queueName === "string" ? req.query.queueName.trim() : undefined;
    const stateRaw = typeof req.query.state === "string" ? req.query.state.trim() : undefined;
    const state = stateRaw && isQueueState(stateRaw) ? stateRaw : undefined;
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 200) : 50;

    const data = await store.listJobs({ queueName, state, limit });
    res.json({ data });
  });

  router.post("/queues/:queueName/pause", context.guards.permission("queues:pause"), async (req, res) => {
    const queueName = String(req.params.queueName ?? "").trim();
    if (!(await store.setQueuePaused(queueName, true))) {
      res.status(404).json({ ok: false, error: "Queue not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.post("/queues/:queueName/resume", context.guards.permission("queues:pause"), async (req, res) => {
    const queueName = String(req.params.queueName ?? "").trim();
    if (!(await store.setQueuePaused(queueName, false))) {
      res.status(404).json({ ok: false, error: "Queue not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.post("/jobs/:id/retry", context.guards.permission("queues:retry"), async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Job id is required" });
      return;
    }
    const retried = await store.retryJob(id);
    if (!retried) {
      res.status(404).json({ ok: false, error: "Failed job not found" });
      return;
    }
    emitQueueJobLifecycleEvents({
      job: retried,
      source: "queue-ops.retry",
      emitEvent: (event) => {
        eventStore.record({
          runId: retried.id,
          eventType: event.eventType,
          stepId: event.stepId,
          payload: event.payload,
          correlationSourceJson: retried.payload,
        });
      },
    });
    eventStore.record({
      runId: retried.id,
      eventType: "workflow.action.dispatched",
      stepId: retried.stepName,
      payload: {
        action: "retry",
        queueName: retried.queueName,
        workflowId: retried.workflowId,
        attempts: retried.attempts,
      },
      correlationSourceJson: retried.payload,
    });
    res.json({ ok: true, data: retried });
  });

  router.get("/jobs/:id/events", context.guards.permission("queues:list"), async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Job id is required" });
      return;
    }
    const job = await store.getJobById(id);
    if (!job) {
      res.status(404).json({ ok: false, error: "Queue job not found" });
      return;
    }
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 200) : 50;
    const data = eventStore.list(job.id, limit);
    res.json({ ok: true, data });
  });

  // Temporary endpoint to unblock initial integration and demos while orchestrator workers are being integrated.
  router.post("/jobs", context.guards.permission("queues:retry"), async (req, res) => {
    const queueName = typeof req.body?.queueName === "string" ? req.body.queueName.trim() : "";
    const workflowId = typeof req.body?.workflowId === "string" ? req.body.workflowId.trim() : "";
    const stepName = typeof req.body?.stepName === "string" ? req.body.stepName.trim() : "";
    const stateRaw = typeof req.body?.state === "string" ? req.body.state.trim() : "queued";
    const state = isQueueState(stateRaw) ? stateRaw : "queued";
    const payload = typeof req.body?.payload === "string" ? req.body.payload : null;
    const error = typeof req.body?.error === "string" ? req.body.error : null;

    if (!queueNames.includes(queueName as (typeof queueNames)[number]) || !workflowId || !stepName) {
      res.status(400).json({ ok: false, error: "Invalid queue job payload" });
      return;
    }

    const created = await store.addDemoJob({
      queueName,
      workflowId,
      stepName,
      state,
      payload: payload ?? undefined,
      error,
    });
    emitQueueJobLifecycleEvents({
      job: created,
      source: "queue-ops.create",
      emitEvent: (event) => {
        eventStore.record({
          runId: created.id,
          eventType: event.eventType,
          stepId: event.stepId,
          payload: event.payload,
          correlationSourceJson: created.payload,
        });
      },
    });
    res.status(201).json({ ok: true, data: created });
  });

  return router;
};

export const queueOpsApiPlugin: ApiPluginDefinition = {
  id: "queue-ops",
  mountPath: "/plugin/queue-ops",
  register: (app, context) => {
    app.use("/plugin/queue-ops", buildRouter(context));
  },
};
