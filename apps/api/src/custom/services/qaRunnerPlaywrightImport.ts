import type { DatabaseSync } from "node:sqlite";

type QaAiExecutionStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export const persistQaPlaywrightImport = (input: {
  db: DatabaseSync;
  runId: string;
  requestedExecutionId: string;
  now: string;
  status: QaAiExecutionStatus;
  command: string;
  reportRef: string | null;
  traceRef: string | null;
  videoRef: string | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
  generateId: () => string;
}): { executionJobId: string } => {
  const existing =
    input.requestedExecutionId.length > 0
      ? input.db
          .prepare("SELECT * FROM qa_ai_execution_jobs WHERE id = ? AND run_id = ?")
          .get(input.requestedExecutionId, input.runId)
      : undefined;
  const executionJobId = input.requestedExecutionId || `ai_import_${input.generateId()}`;

  if (existing) {
    input.db
      .prepare(
        `UPDATE qa_ai_execution_jobs
         SET status = ?, playwright_command = ?, report_ref = ?, trace_ref = ?, video_ref = ?, error = ?, started_at = ?, completed_at = ?, updated_at = ?
         WHERE id = ? AND run_id = ?`,
      )
      .run(
        input.status,
        input.command,
        input.reportRef,
        input.traceRef,
        input.videoRef,
        input.errorMessage,
        input.startedAt,
        input.completedAt,
        input.now,
        executionJobId,
        input.runId,
      );
  } else {
    input.db
      .prepare(
        `INSERT INTO qa_ai_execution_jobs (
          id, run_id, status, playwright_command, report_ref, trace_ref, video_ref, error, started_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        executionJobId,
        input.runId,
        input.status,
        input.command,
        input.reportRef,
        input.traceRef,
        input.videoRef,
        input.errorMessage,
        input.startedAt,
        input.completedAt,
        input.now,
        input.now,
      );
  }

  input.db
    .prepare("UPDATE qa_runs SET status = ?, updated_at = ? WHERE id = ?")
    .run(input.status === "failed" ? "failed" : "in_progress", input.now, input.runId);

  return { executionJobId };
};
