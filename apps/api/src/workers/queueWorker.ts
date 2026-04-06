import { Job, UnrecoverableError, Worker } from "bullmq";
import IORedis from "ioredis";
import {
  createDefaultQueueHandlerRegistry,
  isTerminalAttempt,
  normalizeQueueWorkerJobData,
  queueNames,
  resolveCorrelationId,
  resolveQueueHandler,
  resolveQueueIdempotencyKey,
  type QueueName,
} from "./queueWorkerRuntime";

type IdempotencyStatus = "processing" | "retrying" | "completed" | "dead_letter";

type IdempotencyRecord = {
  status: IdempotencyStatus;
  queueName: QueueName;
  stepName: string;
  jobId: string;
  attempt: number;
  maxAttempts: number;
  correlationId: string;
  updatedAt: string;
  detail?: string;
};

const envInt = (name: string, fallback: number, min: number, max: number): number => {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.floor(raw)));
};

const redisUrl = process.env.REDIS_URL?.trim();
if (!redisUrl) {
  throw new Error("REDIS_URL is required to run queue workers");
}

const workerConcurrency = envInt("QUEUE_WORKER_CONCURRENCY", 4, 1, 64);
const idempotencyTtlSeconds = envInt("QUEUE_WORKER_IDEMPOTENCY_TTL_SECONDS", 24 * 60 * 60, 60, 14 * 24 * 60 * 60);
const defaultProcessingDelayMs = envInt("QUEUE_WORKER_PROCESSING_DELAY_MS", 120, 0, 10_000);

const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
const handlerRegistry = createDefaultQueueHandlerRegistry(defaultProcessingDelayMs);

const logEvent = (level: "info" | "error", event: string, fields: Record<string, unknown>) => {
  const row = {
    ts: new Date().toISOString(),
    level,
    service: "queue-worker",
    event,
    ...fields,
  };
  const line = JSON.stringify(row);
  if (level === "error") {
    // eslint-disable-next-line no-console
    console.error(line);
    return;
  }
  // eslint-disable-next-line no-console
  console.log(line);
};

const parseIdempotencyRecord = (value: string | null): IdempotencyRecord | null => {
  if (!value) {
    return null;
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Partial<IdempotencyRecord>;
    if (
      (record.status === "processing" ||
        record.status === "retrying" ||
        record.status === "completed" ||
        record.status === "dead_letter") &&
      typeof record.queueName === "string" &&
      typeof record.stepName === "string" &&
      typeof record.jobId === "string" &&
      typeof record.attempt === "number" &&
      typeof record.maxAttempts === "number" &&
      typeof record.correlationId === "string" &&
      typeof record.updatedAt === "string"
    ) {
      return record as IdempotencyRecord;
    }
    return null;
  } catch {
    return null;
  }
};

const persistIdempotencyRecord = async (idempotencyKey: string, record: IdempotencyRecord): Promise<void> => {
  const redisKey = `workflow:idempotency:${idempotencyKey}`;
  await connection.set(redisKey, JSON.stringify(record), "EX", idempotencyTtlSeconds);
};

const loadIdempotencyRecord = async (idempotencyKey: string): Promise<IdempotencyRecord | null> => {
  const redisKey = `workflow:idempotency:${idempotencyKey}`;
  return parseIdempotencyRecord(await connection.get(redisKey));
};

const processQueueJob = async (queueName: QueueName, job: Job): Promise<Record<string, unknown>> => {
  const startedAt = Date.now();
  const stepName = typeof job.name === "string" && job.name.trim().length > 0 ? job.name.trim() : "default";
  const jobId = String(job.id ?? "unknown");
  const attempt = Math.max(1, job.attemptsMade + 1);
  const maxAttempts = Math.max(1, Number(job.opts.attempts ?? 1));
  const input = normalizeQueueWorkerJobData(job.data);
  const correlationId = resolveCorrelationId(jobId, input);
  const idempotencyKey = resolveQueueIdempotencyKey(queueName, jobId, stepName, input);

  const metadata = {
    jobId,
    queueName,
    stepName,
    attempt,
    maxAttempts,
    correlationId,
    idempotencyKey,
  };

  const existingRecord = await loadIdempotencyRecord(idempotencyKey);
  if (existingRecord?.status === "completed") {
    logEvent("info", "worker.idempotent_hit", {
      ...metadata,
      existingJobId: existingRecord.jobId,
      existingUpdatedAt: existingRecord.updatedAt,
    });
    return {
      queueName,
      status: "noop",
      idempotencyKey,
      correlationId,
      processedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      detail: "duplicate run ignored",
    };
  }

  await persistIdempotencyRecord(idempotencyKey, {
    status: "processing",
    queueName,
    stepName,
    jobId,
    attempt,
    maxAttempts,
    correlationId,
    updatedAt: new Date().toISOString(),
  });

  logEvent("info", "worker.job_started", {
    ...metadata,
    workflowId: input.workflowId ?? null,
  });

  const handler = resolveQueueHandler(handlerRegistry, queueName, stepName);
  try {
    const result = await handler(input, metadata);
    const completedAt = new Date().toISOString();
    await persistIdempotencyRecord(idempotencyKey, {
      status: "completed",
      queueName,
      stepName,
      jobId,
      attempt,
      maxAttempts,
      correlationId,
      updatedAt: completedAt,
      detail: result.summary,
    });

    const durationMs = Date.now() - startedAt;
    logEvent("info", "worker.job_completed", {
      ...metadata,
      durationMs,
      status: result.status,
      summary: result.summary,
    });

    return {
      queueName,
      status: result.status,
      idempotencyKey,
      correlationId,
      processedAt: completedAt,
      durationMs,
      summary: result.summary,
      details: result.details ?? null,
    };
  } catch (error) {
    const err = error instanceof Error ? error : new Error("Unknown queue worker failure");
    const terminal = error instanceof UnrecoverableError || isTerminalAttempt(attempt, maxAttempts);
    const failureStatus: IdempotencyStatus = terminal ? "dead_letter" : "retrying";
    const updatedAt = new Date().toISOString();

    await persistIdempotencyRecord(idempotencyKey, {
      status: failureStatus,
      queueName,
      stepName,
      jobId,
      attempt,
      maxAttempts,
      correlationId,
      updatedAt,
      detail: err.message,
    });

    logEvent("error", terminal ? "worker.job_dead_letter" : "worker.job_retry_scheduled", {
      ...metadata,
      error: err.message,
      durationMs: Date.now() - startedAt,
    });

    throw err;
  }
};

const workers = queueNames.map(
  (queueName) =>
    new Worker(`workflow:${queueName}`, (job) => processQueueJob(queueName, job), {
      connection,
      concurrency: workerConcurrency,
    }),
);

for (const worker of workers) {
  worker.on("completed", (job, result) => {
    logEvent("info", "worker.completed_event", {
      queue: worker.name,
      jobId: job?.id ?? "unknown",
      result,
    });
  });

  worker.on("failed", (job, error) => {
    logEvent("error", "worker.failed_event", {
      queue: worker.name,
      jobId: job?.id ?? "unknown",
      error: error?.message ?? "unknown",
    });
  });

  worker.on("error", (error) => {
    logEvent("error", "worker.runtime_error", {
      queue: worker.name,
      error: error.message,
    });
  });
}

const shutdown = async () => {
  await Promise.all(workers.map((worker) => worker.close()));
  await connection.quit();
};

process.on("SIGINT", () => {
  void shutdown().finally(() => process.exit(0));
});
process.on("SIGTERM", () => {
  void shutdown().finally(() => process.exit(0));
});

logEvent("info", "worker.started", {
  queues: queueNames,
  concurrency: workerConcurrency,
  idempotencyTtlSeconds,
  processingDelayMs: defaultProcessingDelayMs,
});
