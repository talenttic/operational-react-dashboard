import type { DatabaseSync } from "node:sqlite";

type AiJobLike = {
  id: string;
  status: string;
  playwrightCommand: string;
  reportRef: string | null;
  traceRef: string | null;
  videoRef: string | null;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
};

type RowMapper<T> = (row: Record<string, unknown>) => T;

export const getQaAiExecutionJobById = <T extends AiJobLike>(
  db: DatabaseSync,
  input: { runId: string; executionJobId: string },
  mapAiExecutionJobRow: RowMapper<T>,
): T => {
  const row = db
    .prepare("SELECT * FROM qa_ai_execution_jobs WHERE id = ? AND run_id = ?")
    .get(input.executionJobId, input.runId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new Error("qa_ai_execution_job_not_found");
  }
  return mapAiExecutionJobRow(row);
};

export const getQaAiExecutionJob = <T extends AiJobLike>(
  db: DatabaseSync,
  input: { runId: string; executionJobId?: string },
  ensureRunExists: (runId: string) => void,
  mapAiExecutionJobRow: RowMapper<T>,
): T => {
  ensureRunExists(input.runId);
  if (input.executionJobId) {
    return getQaAiExecutionJobById(db, { runId: input.runId, executionJobId: input.executionJobId }, mapAiExecutionJobRow);
  }
  const row = db
    .prepare("SELECT * FROM qa_ai_execution_jobs WHERE run_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(input.runId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new Error("qa_ai_execution_job_not_found");
  }
  return mapAiExecutionJobRow(row);
};

export const getQaPlaywrightArtifacts = <T extends AiJobLike>(
  input: {
    runId: string;
    executionJobId?: string;
    getAiExecutionJob: (input: { runId: string; executionJobId?: string }) => T;
  },
): {
  runId: string;
  executionJobId: string;
  status: T["status"];
  playwrightCommand: string;
  artifacts: {
    reportRef: string;
    traceRef: string;
    videoRef: string;
  };
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
} => {
  const job = input.getAiExecutionJob({
    runId: input.runId,
    executionJobId: input.executionJobId,
  });
  return {
    runId: input.runId,
    executionJobId: job.id,
    status: job.status,
    playwrightCommand: job.playwrightCommand,
    artifacts: {
      reportRef: job.reportRef ?? "",
      traceRef: job.traceRef ?? "",
      videoRef: job.videoRef ?? "",
    },
    error: job.error ?? null,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    updatedAt: job.updatedAt,
  };
};
