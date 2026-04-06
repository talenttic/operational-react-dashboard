import type { DatabaseSync } from "node:sqlite";

type AiExecutionLike = {
  id: string;
  reportRef: string | null;
  traceRef: string | null;
  videoRef: string | null;
};

export const markQaAiExecutionRunning = (input: {
  db: DatabaseSync;
  executionId: string;
  startedAt: string;
  originalCommand: string;
  normalizedCommand: string;
}): void => {
  input.db
    .prepare(
      `UPDATE qa_ai_execution_jobs
       SET status = 'running', started_at = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(input.startedAt, input.startedAt, input.executionId);

  if (input.normalizedCommand !== input.originalCommand) {
    input.db
      .prepare("UPDATE qa_ai_execution_jobs SET playwright_command = ?, updated_at = ? WHERE id = ?")
      .run(input.normalizedCommand, input.startedAt, input.executionId);
  }
};

export const buildQaAiExecuteResult = <TExecution extends AiExecutionLike>(input: {
  runId: string;
  execution: TExecution;
  startedAt: string;
  command: string;
}) => ({
  runId: input.runId,
  executionJobId: input.execution.id,
  status: "running" as const,
  startedAt: input.startedAt,
  completedAt: null,
  playwrightCommand: input.command,
  artifacts: {
    reportRef: input.execution.reportRef ?? "",
    traceRef: input.execution.traceRef ?? "",
    videoRef: input.execution.videoRef ?? "",
  },
});
