import type { DatabaseSync } from "node:sqlite";

type RowMapper<T> = (row: Record<string, unknown>) => T;

type RunLike = { suiteId: string };
type CaseLike = { id: string; steps: Array<{ id: string }> };
type CaseResultLike = { caseId: string };
type StepCheckLike = { stepId: string };

export const getQaRun = <TRun>(
  db: DatabaseSync,
  runId: string,
  mapRunRow: RowMapper<TRun>,
): TRun => {
  const row = db.prepare("SELECT * FROM qa_runs WHERE id = ?").get(runId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    throw new Error("qa_run_not_found");
  }
  return mapRunRow(row);
};

export const listQaRuns = <TRun>(
  db: DatabaseSync,
  input: {
    limit?: number;
    suiteId?: string;
    status?: string;
    mode?: string;
  } | undefined,
  mapRunRow: RowMapper<TRun>,
): TRun[] => {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (input?.suiteId && input.suiteId.trim()) {
    where.push("suite_id = ?");
    params.push(input.suiteId.trim());
  }
  if (input?.status) {
    where.push("status = ?");
    params.push(input.status);
  }
  if (input?.mode) {
    where.push("mode = ?");
    params.push(input.mode);
  }
  const limit = Math.max(1, Math.min(200, Number(input?.limit ?? 50)));
  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT * FROM qa_runs
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(...params, limit) as Array<Record<string, unknown>>;
  return rows.map(mapRunRow);
};

export const getQaRunDetail = <
  TRun extends RunLike,
  TSuite,
  TCase extends CaseLike,
  TCaseResult extends CaseResultLike,
  TStepCheck extends StepCheckLike,
>(
  input: {
    db: DatabaseSync;
    runId: string;
    getRun: (runId: string) => TRun;
    listCasesForSuite: (suiteId: string) => TCase[];
    mapSuiteRow: RowMapper<TSuite>;
    mapCaseResultRow: RowMapper<TCaseResult>;
    mapStepCheckRow: RowMapper<TStepCheck>;
  },
): {
  run: TRun;
  suite: TSuite;
  cases: Array<TCase & { steps: Array<TCase["steps"][number] & { check: TStepCheck | null }>; result: TCaseResult | null }>;
} => {
  const run = input.getRun(input.runId);
  const suiteRow = input.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(run.suiteId) as
    | Record<string, unknown>
    | undefined;
  if (!suiteRow) {
    throw new Error("qa_suite_not_found");
  }
  const suite = input.mapSuiteRow(suiteRow);
  const cases = input.listCasesForSuite(run.suiteId);
  const resultRows = input.db
    .prepare("SELECT * FROM qa_case_run_results WHERE run_id = ?")
    .all(input.runId) as Array<Record<string, unknown>>;
  const results = resultRows.map(input.mapCaseResultRow);
  const checkRows = input.db
    .prepare("SELECT * FROM qa_step_run_checks WHERE run_id = ?")
    .all(input.runId) as Array<Record<string, unknown>>;
  const checks = checkRows.map(input.mapStepCheckRow);

  return {
    run,
    suite,
    cases: cases.map((testCase) => ({
      ...testCase,
      result: results.find((result) => result.caseId === testCase.id) ?? null,
      steps: testCase.steps.map((step) => ({
        ...step,
        check: checks.find((check) => check.stepId === step.id) ?? null,
      })),
    })),
  };
};
