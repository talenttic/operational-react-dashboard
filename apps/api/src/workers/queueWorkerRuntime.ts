import { UnrecoverableError } from "bullmq";

export const queueNames = [
  "trello_ingest",
  "ai_processing",
  "rag_enrichment",
  "indesign_push",
  "canto_push",
] as const;

export type QueueName = (typeof queueNames)[number];

export type QueueWorkerJobData = {
  workflowId?: string;
  correlationId?: string;
  idempotencyKey?: string;
  payload?: unknown;
  simulateFailure?: boolean;
  failureMode?: "retryable" | "unrecoverable";
};

export type QueueJobMetadata = {
  jobId: string;
  queueName: QueueName;
  stepName: string;
  attempt: number;
  maxAttempts: number;
  correlationId: string;
  idempotencyKey: string;
};

export type QueueHandlerResult = {
  status: "completed" | "noop";
  summary: string;
  details?: Record<string, unknown>;
};

export type QueueWorkerHandler = (
  input: QueueWorkerJobData,
  metadata: QueueJobMetadata,
) => Promise<QueueHandlerResult>;

export type QueueHandlerRegistry = Record<QueueName, Record<string, QueueWorkerHandler>>;

const trimToNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const asObject = (value: unknown): Record<string, unknown> | undefined => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
};

const normalizePayload = (payload: unknown): unknown => {
  if (typeof payload !== "string") {
    return payload;
  }
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return payload;
  }
};

export const normalizeQueueWorkerJobData = (value: unknown): QueueWorkerJobData => {
  const input = asObject(value) ?? {};
  return {
    workflowId: trimToNonEmptyString(input.workflowId),
    correlationId: trimToNonEmptyString(input.correlationId),
    idempotencyKey: trimToNonEmptyString(input.idempotencyKey),
    payload: normalizePayload(input.payload),
    simulateFailure: input.simulateFailure === true,
    failureMode: input.failureMode === "unrecoverable" ? "unrecoverable" : input.failureMode === "retryable" ? "retryable" : undefined,
  };
};

export const resolveCorrelationId = (jobId: string, input: QueueWorkerJobData): string => {
  const fromPayload = trimToNonEmptyString(asObject(input.payload)?.correlationId);
  return input.correlationId ?? fromPayload ?? `corr_${jobId}`;
};

export const resolveQueueIdempotencyKey = (
  queueName: QueueName,
  jobId: string,
  stepName: string,
  input: QueueWorkerJobData,
): string => {
  const fromPayload = trimToNonEmptyString(asObject(input.payload)?.idempotencyKey);
  const fromCorrelation = trimToNonEmptyString(input.correlationId) ?? trimToNonEmptyString(asObject(input.payload)?.correlationId);
  if (input.idempotencyKey) {
    return `${queueName}:${input.idempotencyKey}`;
  }
  if (fromPayload) {
    return `${queueName}:${fromPayload}`;
  }
  if (input.workflowId && fromCorrelation) {
    return `${queueName}:${input.workflowId}:${stepName}:${fromCorrelation}`;
  }
  if (input.workflowId) {
    return `${queueName}:${input.workflowId}:${stepName}:${jobId}`;
  }
  return `${queueName}:${stepName}:${jobId}`;
};

export const isTerminalAttempt = (attempt: number, maxAttempts: number): boolean => {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const safeMaxAttempts = Math.max(1, Math.floor(maxAttempts));
  return safeAttempt >= safeMaxAttempts;
};

const sleep = async (ms: number): Promise<void> => {
  if (ms <= 0) {
    return;
  }
  await new Promise((resolve) => setTimeout(resolve, ms));
};

const createDefaultHandler = (
  queueName: QueueName,
  operation: string,
  defaultDelayMs: number,
): QueueWorkerHandler => {
  return async (input, metadata) => {
    if (input.failureMode === "unrecoverable") {
      throw new UnrecoverableError(`${queueName}/${metadata.stepName} unrecoverable failure requested`);
    }
    if (input.failureMode === "retryable" || input.simulateFailure) {
      throw new Error(`${queueName}/${metadata.stepName} retryable failure requested`);
    }

    await sleep(defaultDelayMs);

    return {
      status: "completed",
      summary: `${operation} completed`,
      details: {
        workflowId: input.workflowId ?? null,
        queueName,
        stepName: metadata.stepName,
      },
    };
  };
};

export const createDefaultQueueHandlerRegistry = (
  processingDelayMs: number,
): QueueHandlerRegistry => ({
  trello_ingest: {
    default: createDefaultHandler("trello_ingest", "Trello ingest", processingDelayMs),
    sync_card: createDefaultHandler("trello_ingest", "Trello card sync", processingDelayMs),
  },
  ai_processing: {
    default: createDefaultHandler("ai_processing", "AI dispatch", processingDelayMs),
    dispatch: createDefaultHandler("ai_processing", "AI model dispatch", processingDelayMs),
  },
  rag_enrichment: {
    default: createDefaultHandler("rag_enrichment", "RAG enrichment", processingDelayMs),
    index: createDefaultHandler("rag_enrichment", "RAG index", processingDelayMs),
  },
  indesign_push: {
    default: createDefaultHandler("indesign_push", "InDesign push", processingDelayMs),
    build: createDefaultHandler("indesign_push", "InDesign build", processingDelayMs),
  },
  canto_push: {
    default: createDefaultHandler("canto_push", "Canto publish", processingDelayMs),
    publish: createDefaultHandler("canto_push", "Canto publish", processingDelayMs),
  },
});

export const resolveQueueHandler = (
  registry: QueueHandlerRegistry,
  queueName: QueueName,
  stepName: string,
): QueueWorkerHandler => {
  const scoped = registry[queueName];
  const exact = scoped[stepName];
  if (exact) {
    return exact;
  }
  return scoped.default;
};
