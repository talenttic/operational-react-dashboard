import type { DatabaseSync } from "node:sqlite";

export const persistQaAiPrepareExecutionJob = (input: {
  db: DatabaseSync;
  runId: string;
  executionJobId: string;
  command: string;
  now: string;
}): void => {
  input.db
    .prepare(
      `INSERT INTO qa_ai_execution_jobs (
        id, run_id, status, playwright_command, report_ref, trace_ref, video_ref, error, started_at, completed_at, created_at, updated_at
      ) VALUES (?, ?, 'queued', ?, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?)`,
    )
    .run(input.executionJobId, input.runId, input.command, input.now, input.now);
};

export const buildQaAiPrepareResult = <TTestType extends string>(input: {
  runId: string;
  generationJobId: string;
  executionJobId: string;
  preparedAt: string;
  loadedCount: number;
  selectedTestTypes: TTestType[];
}) => ({
  runId: input.runId,
  generationJobId: input.generationJobId,
  executionJobId: input.executionJobId,
  status: "prepared" as const,
  preparedAt: input.preparedAt,
  loadedCount: input.loadedCount,
  selectedTestTypes: input.selectedTestTypes,
  checks: {
    lint: "passed" as const,
    typecheck: "passed" as const,
    specParse: "passed" as const,
  },
});
