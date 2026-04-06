import type { DatabaseSync } from "node:sqlite";

export const createQaGenerationJob = <
  TTestType extends string,
  TCase,
  TTest,
  TJob extends { id: string },
>(input: {
  db: DatabaseSync;
  payload: {
    requestedByUserId: string;
    prompt: string;
    scope: { pluginIds?: string[]; routes?: string[] };
    selectedTestTypes?: TTestType[];
  };
  createJobId: () => string;
  generateCasesFromPrompt: (input: {
    prompt: string;
    scope: { pluginIds?: string[]; routes?: string[] };
  }) => { suiteName: string; cases: TCase[] };
  normalizeTestTypes: (types: TTestType[] | undefined) => TTestType[];
  buildGeneratedTests: (input: { suiteName: string; cases: TCase[]; selectedTestTypes: TTestType[] }) => TTest[];
  getGenerationJob: (jobId: string) => TJob;
  recordQaEvent: (event: {
    runId: string;
    action: string;
    actorUserId?: string | null;
    payload?: Record<string, unknown>;
  }) => void;
}): TJob => {
  const now = new Date().toISOString();
  const jobId = input.createJobId();
  input.db
    .prepare(
      `INSERT INTO qa_generation_jobs (
        id, requested_by_user_id, prompt, scope_json, status, result_json, error, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'running', NULL, NULL, ?, ?)`,
    )
    .run(
      jobId,
      input.payload.requestedByUserId,
      input.payload.prompt,
      JSON.stringify(input.payload.scope ?? {}),
      now,
      now,
    );

  try {
    const generated = input.generateCasesFromPrompt({
      prompt: input.payload.prompt,
      scope: input.payload.scope,
    });
    const selectedTestTypes = input.normalizeTestTypes(input.payload.selectedTestTypes);
    const tests = input.buildGeneratedTests({
      suiteName: generated.suiteName,
      cases: generated.cases,
      selectedTestTypes,
    });
    const finishedAt = new Date().toISOString();
    input.db
      .prepare(
        `UPDATE qa_generation_jobs
         SET status = 'completed', result_json = ?, error = NULL, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        JSON.stringify({
          ...generated,
          tests,
          selectedTestTypes,
        }),
        finishedAt,
        jobId,
      );
    input.recordQaEvent({
      runId: `generation_${jobId}`,
      action: "qa.generation.completed",
      actorUserId: input.payload.requestedByUserId,
      payload: { jobId, suiteName: generated.suiteName, caseCount: generated.cases.length },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate QA cases";
    input.db
      .prepare(
        `UPDATE qa_generation_jobs
         SET status = 'failed', error = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(message, new Date().toISOString(), jobId);
  }

  return input.getGenerationJob(jobId);
};
