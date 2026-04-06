import {
  asPriority,
  parseJsonEvidence,
  parseJsonRecord,
  parseJsonStringArray,
} from "./qaRunnerPrimitives";

type QaCaseStatus = "not_started" | "in_progress" | "passed" | "failed" | "blocked";
type QaRunMode = "manual" | "ai";
type QaPriority = "low" | "medium" | "high" | "critical";

export const mapQaSuiteRow = (row: Record<string, unknown>): {
  id: string;
  name: string;
  description: string;
  status: "active" | "inactive";
  version: number;
  createdAt: string;
  updatedAt: string;
} => ({
  id: String(row.id),
  name: String(row.name),
  description: String(row.description ?? ""),
  status: row.status === "inactive" ? ("inactive" as const) : ("active" as const),
  version: Number(row.version ?? 1),
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? ""),
});

export const mapQaCaseRow = (row: Record<string, unknown>): {
  id: string;
  suiteId: string;
  title: string;
  useCase: string;
  expectedResult: string;
  priority: QaPriority;
  tags: string[];
  playwrightMap: Record<string, unknown>;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
} => ({
  id: String(row.id),
  suiteId: String(row.suite_id),
  title: String(row.title),
  useCase: String(row.use_case),
  expectedResult: String(row.expected_result),
  priority: asPriority(row.priority),
  tags: parseJsonStringArray(String(row.tags_json ?? "[]")),
  playwrightMap: parseJsonRecord(String(row.playwright_map_json ?? "{}")),
  orderIndex: Number(row.order_index ?? 0),
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? ""),
});

export const mapQaStepRow = (row: Record<string, unknown>): {
  id: string;
  caseId: string;
  text: string;
  expectedStepResult: string | null;
  orderIndex: number;
} => ({
  id: String(row.id),
  caseId: String(row.case_id),
  text: String(row.text),
  expectedStepResult: row.expected_step_result ? String(row.expected_step_result) : null,
  orderIndex: Number(row.order_index ?? 0),
});

export const mapQaRunRow = (row: Record<string, unknown>): {
  id: string;
  suiteId: string;
  mode: QaRunMode;
  executedByUserId: string;
  status: QaCaseStatus;
  notes: string;
  testedBy: string | null;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
} => ({
  id: String(row.id),
  suiteId: String(row.suite_id),
  mode: row.mode === "ai" ? ("ai" as const) : ("manual" as const),
  executedByUserId: String(row.executed_by_user_id),
  status:
    row.status === "in_progress" ||
    row.status === "passed" ||
    row.status === "failed" ||
    row.status === "blocked"
      ? (row.status as QaCaseStatus)
      : "not_started",
  notes: String(row.notes ?? ""),
  testedBy: row.tested_by ? String(row.tested_by) : null,
  startedAt: String(row.started_at ?? ""),
  completedAt: row.completed_at ? String(row.completed_at) : null,
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? ""),
});

export const mapQaCaseResultRow = (row: Record<string, unknown>): {
  id: string;
  runId: string;
  caseId: string;
  status: QaCaseStatus;
  notes: string;
  failureReason: string | null;
  testedBy: string | null;
  completedAt: string | null;
  evidence: Array<{ type: string; label: string; ref: string }>;
  updatedByUserId: string | null;
  updatedAt: string;
} => ({
  id: String(row.id),
  runId: String(row.run_id),
  caseId: String(row.case_id),
  status:
    row.status === "in_progress" ||
    row.status === "passed" ||
    row.status === "failed" ||
    row.status === "blocked"
      ? (row.status as QaCaseStatus)
      : "not_started",
  notes: String(row.notes ?? ""),
  failureReason: row.failure_reason ? String(row.failure_reason) : null,
  testedBy: row.tested_by ? String(row.tested_by) : null,
  completedAt: row.completed_at ? String(row.completed_at) : null,
  evidence: parseJsonEvidence(String(row.evidence_json ?? "[]")),
  updatedByUserId: row.updated_by_user_id ? String(row.updated_by_user_id) : null,
  updatedAt: String(row.updated_at ?? ""),
});

export const mapQaStepCheckRow = (row: Record<string, unknown>): {
  id: string;
  runId: string;
  caseId: string;
  stepId: string;
  checked: boolean;
  autoChecked: boolean;
  failureReason: string | null;
  updatedByUserId: string | null;
  updatedAt: string;
} => ({
  id: String(row.id),
  runId: String(row.run_id),
  caseId: String(row.case_id),
  stepId: String(row.step_id),
  checked: Number(row.checked ?? 0) === 1,
  autoChecked: Number(row.auto_checked ?? 0) === 1,
  failureReason: row.failure_reason ? String(row.failure_reason) : null,
  updatedByUserId: row.updated_by_user_id ? String(row.updated_by_user_id) : null,
  updatedAt: String(row.updated_at ?? ""),
});
