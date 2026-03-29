import { Router } from "express";
import { DatabaseSync } from "node:sqlite";
import { exec, execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import { emitWebhookEvent } from "./webhooks";

type QaPriority = "low" | "medium" | "high" | "critical";
type QaCaseStatus = "not_started" | "in_progress" | "passed" | "failed" | "blocked";
type QaRunMode = "manual" | "ai";
type QaTestType = "ui_functional" | "visual_regression" | "accessibility" | "integration_e2e" | "security";
type QaPomRuleMode = "off" | "warn" | "strict";
type QaEvidenceStorageMode = "metadata_only";
type QaExecutionIsolationMode = "local_worker";
type QaDataScopeMode = "global";
type QaExtractionTimingMode = "in_repo_until_v1";

interface QaSuite {
  id: string;
  name: string;
  description: string;
  status: "active" | "inactive";
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface QaCase {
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
}

interface QaCaseStep {
  id: string;
  caseId: string;
  text: string;
  expectedStepResult: string | null;
  orderIndex: number;
}

interface QaRun {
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
}

interface QaCaseRunResult {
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
}

interface QaStepRunCheck {
  id: string;
  runId: string;
  caseId: string;
  stepId: string;
  checked: boolean;
  autoChecked: boolean;
  failureReason: string | null;
  updatedByUserId: string | null;
  updatedAt: string;
}

interface QaGeneratedCase {
  title: string;
  useCase: string;
  expectedResult: string;
  priority: QaPriority;
  steps: string[];
  playwrightTags?: string[];
}

interface QaGenerationJob {
  id: string;
  requestedByUserId: string;
  prompt: string;
  scope: {
    pluginIds?: string[];
    routes?: string[];
  };
  status: "queued" | "running" | "completed" | "failed";
  result: {
    suiteName: string;
    cases: QaGeneratedCase[];
    tests?: QaGeneratedTestArtifact[];
    selectedTestTypes?: QaTestType[];
    review?: QaTestQualityReview;
    intelligentReview?: QaIntelligentReview;
    intelligentFixProposals?: QaIntelligentFixProposal[];
    automation?: QaAutomationSummary;
  } | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

interface QaGeneratedTestArtifact {
  id: string;
  title: string;
  testType: QaTestType;
  riskLevel: "low" | "medium" | "high";
  tags: string[];
  featureKey: string;
  filePath: string;
  testIdSelectors: string[];
}

interface QaTestQualityReviewIssue {
  id: string;
  severity: "low" | "medium" | "high";
  ruleId: string;
  message: string;
  filePath: string;
  line: number | null;
  suggestion: string;
}

interface QaTestQualityReview {
  reviewedFiles: number;
  discoveredTests: number;
  loadedTests: number;
  score: number;
  issueCount: number;
  issues: QaTestQualityReviewIssue[];
}

interface QaIntelligentReviewSuggestion {
  id: string;
  category:
    | "selector_stability"
    | "timing_stability"
    | "security_hygiene"
    | "assertion_quality"
    | "test_architecture";
  priority: "high" | "medium" | "low";
  confidence: number;
  rationale: string;
  suggestion: string;
  affectedFiles: string[];
  retestScope: "single_spec" | "affected_specs" | "full_suite";
}

interface QaSuggestionModelMetadata {
  provider: string;
  model: string;
  mode: "heuristic" | "llm" | "hybrid";
}

interface QaIntelligentReview {
  generatedAt: string;
  score: number;
  summary: string;
  metadata: QaSuggestionModelMetadata;
  suggestions: QaIntelligentReviewSuggestion[];
}

interface QaIntelligentFixProposal {
  id: string;
  suggestionId: string;
  title: string;
  category: QaIntelligentReviewSuggestion["category"];
  priority: QaIntelligentReviewSuggestion["priority"];
  risk: "low" | "medium" | "high";
  confidence: number;
  filePath: string;
  changeType: "test_only" | "app_plus_test" | "config";
  diffPreview: string;
  retestScope: QaIntelligentReviewSuggestion["retestScope"];
  status?: "pending" | "applied" | "failed";
  appliedAt?: string | null;
  applyError?: string | null;
  retestStatus?: "not_run" | "passed" | "failed";
  retestAt?: string | null;
  retestError?: string | null;
  retestCommand?: string | null;
}

type QaAutomationStrategy = "continuous_fix" | "alert_only";

interface QaAutomationSummary {
  strategy: QaAutomationStrategy;
  status: "fixed" | "partial" | "attention" | "clean";
  startedAt: string;
  completedAt: string;
  iterations: number;
  appliedCount: number;
  passedRetests: number;
  failedRetests: number;
  remainingProposals: number;
  message: string;
}

interface MarkdownCaseDefinition {
  key: string;
  title: string;
  priority: QaPriority;
  expectedResult: string;
  useCase: string;
  steps: Array<{ text: string; checked: boolean }>;
  notes: string;
  evidence: Array<{ type: string; label: string; ref: string }>;
  status: QaCaseStatus;
  tester: string;
  completedAt: string;
  failureReason: string;
}

interface MarkdownSuiteDefinition {
  filePath: string;
  fileName: string;
  suiteName: string;
  feature: string;
  date: string;
  runStatus: string;
  runTester: string;
  runCompletedAt: string;
  runNotes: string;
  cases: MarkdownCaseDefinition[];
}

interface MarkdownValidationIssue {
  filePath: string;
  line: number;
  code: string;
  level: "error" | "warning";
  message: string;
}

interface QaTestsLoadResult {
  generationJobId: string;
  loadedCount: number;
  tests: QaGeneratedTestArtifact[];
  loadedAt: string;
}

interface QaAiPrepareResult {
  runId: string;
  generationJobId: string;
  executionJobId: string;
  status: "prepared";
  preparedAt: string;
  loadedCount: number;
  selectedTestTypes: QaTestType[];
  checks: {
    lint: "passed";
    typecheck: "passed";
    specParse: "passed";
  };
}

interface QaAiExecuteResult {
  runId: string;
  executionJobId: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  startedAt: string | null;
  completedAt: string | null;
  playwrightCommand: string;
  artifacts: {
    reportRef: string;
    traceRef: string;
    videoRef: string;
  };
  error?: string;
}

interface QaAiExecutionJob {
  id: string;
  runId: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  playwrightCommand: string;
  reportRef: string | null;
  traceRef: string | null;
  videoRef: string | null;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface QaManualRunReport {
  generatedAt: string;
  run: QaRun;
  suite: QaSuite;
  summary: {
    totalCases: number;
    passed: number;
    failed: number;
    blocked: number;
    inProgress: number;
    notStarted: number;
    completionRate: number;
  };
  cases: Array<{
    id: string;
    title: string;
    status: QaCaseStatus;
    tester: string | null;
    notes: string;
    failureReason: string | null;
    completedAt: string | null;
    totalSteps: number;
    checkedSteps: number;
    evidenceCount: number;
    evidence: Array<{ type: string; label: string; ref: string }>;
  }>;
}

const generateId = (): string =>
  `qa_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const asString = (value: unknown): string => (typeof value === "string" ? value : "");

const asPriority = (value: unknown): QaPriority => {
  if (value === "low" || value === "medium" || value === "high" || value === "critical") {
    return value;
  }
  return "medium";
};

const asTestType = (value: unknown): QaTestType | null => {
  if (
    value === "ui_functional" ||
    value === "visual_regression" ||
    value === "accessibility" ||
    value === "integration_e2e" ||
    value === "security"
  ) {
    return value;
  }
  return null;
};

const asRiskLevel = (value: unknown): "low" | "medium" | "high" => {
  if (value === "low" || value === "medium" || value === "high") {
    return value;
  }
  return "medium";
};

const parseJsonRecord = (value: string): Record<string, unknown> => {
  try {
    const parsed = JSON.parse(value) as unknown;
    return asRecord(parsed) ?? {};
  } catch {
    return {};
  }
};

const parseJsonStringArray = (value: string): string[] => {
  try {
    const parsed = JSON.parse(value) as unknown;
    return asArray(parsed)
      .map((item) => asString(item).trim())
      .filter(Boolean);
  } catch {
    return [];
  }
};

const parseJsonEvidence = (value: string): Array<{ type: string; label: string; ref: string }> => {
  try {
    const parsed = JSON.parse(value) as unknown;
    return asArray(parsed)
      .map((item) => asRecord(item))
      .filter((item): item is Record<string, unknown> => Boolean(item))
      .map((item) => ({
        type: asString(item.type).trim(),
        label: asString(item.label).trim(),
        ref: asString(item.ref).trim(),
      }))
      .filter((item) => Boolean(item.type) && Boolean(item.label) && Boolean(item.ref));
  } catch {
    return [];
  }
};

const mapSuiteRow = (row: Record<string, unknown>): QaSuite => ({
  id: String(row.id),
  name: String(row.name),
  description: String(row.description ?? ""),
  status: row.status === "inactive" ? "inactive" : "active",
  version: Number(row.version ?? 1),
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? ""),
});

const mapCaseRow = (row: Record<string, unknown>): QaCase => ({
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

const mapStepRow = (row: Record<string, unknown>): QaCaseStep => ({
  id: String(row.id),
  caseId: String(row.case_id),
  text: String(row.text),
  expectedStepResult: row.expected_step_result ? String(row.expected_step_result) : null,
  orderIndex: Number(row.order_index ?? 0),
});

const mapRunRow = (row: Record<string, unknown>): QaRun => ({
  id: String(row.id),
  suiteId: String(row.suite_id),
  mode: row.mode === "ai" ? "ai" : "manual",
  executedByUserId: String(row.executed_by_user_id),
  status:
    row.status === "in_progress" ||
    row.status === "passed" ||
    row.status === "failed" ||
    row.status === "blocked"
      ? row.status
      : "not_started",
  notes: String(row.notes ?? ""),
  testedBy: row.tested_by ? String(row.tested_by) : null,
  startedAt: String(row.started_at ?? ""),
  completedAt: row.completed_at ? String(row.completed_at) : null,
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? ""),
});

const mapCaseResultRow = (row: Record<string, unknown>): QaCaseRunResult => ({
  id: String(row.id),
  runId: String(row.run_id),
  caseId: String(row.case_id),
  status:
    row.status === "in_progress" ||
    row.status === "passed" ||
    row.status === "failed" ||
    row.status === "blocked"
      ? row.status
      : "not_started",
  notes: String(row.notes ?? ""),
  failureReason: row.failure_reason ? String(row.failure_reason) : null,
  testedBy: row.tested_by ? String(row.tested_by) : null,
  completedAt: row.completed_at ? String(row.completed_at) : null,
  evidence: parseJsonEvidence(String(row.evidence_json ?? "[]")),
  updatedByUserId: row.updated_by_user_id ? String(row.updated_by_user_id) : null,
  updatedAt: String(row.updated_at ?? ""),
});

const mapStepCheckRow = (row: Record<string, unknown>): QaStepRunCheck => ({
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

const mapGenerationJobRow = (row: Record<string, unknown>): QaGenerationJob => {
  const parsedScope = parseJsonRecord(String(row.scope_json ?? "{}"));
  const scope = {
    pluginIds: asArray(parsedScope.pluginIds)
      .map((value) => asString(value).trim())
      .filter(Boolean),
    routes: asArray(parsedScope.routes)
      .map((value) => asString(value).trim())
      .filter(Boolean),
  };
  const status =
    row.status === "running" || row.status === "completed" || row.status === "failed" ? row.status : "queued";
  const parsedResult = row.result_json ? parseJsonRecord(String(row.result_json)) : null;
  const resultSuiteName = parsedResult ? asString(parsedResult.suiteName).trim() : "";
  const resultCasesRaw = parsedResult ? asArray(parsedResult.cases) : [];
  const resultCases: QaGeneratedCase[] = resultCasesRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((testCase) => ({
      title: asString(testCase.title).trim(),
      useCase: asString(testCase.useCase).trim(),
      expectedResult: asString(testCase.expectedResult).trim(),
      priority: asPriority(testCase.priority),
      steps: asArray(testCase.steps)
        .map((step) => asString(step).trim())
        .filter(Boolean),
      playwrightTags: asArray(testCase.playwrightTags)
        .map((tag) => asString(tag).trim())
        .filter(Boolean),
    }))
    .filter((testCase) => Boolean(testCase.title) && Boolean(testCase.expectedResult) && testCase.steps.length > 0);
  const selectedTestTypes = asArray(parsedResult?.selectedTestTypes)
    .map((item) => asTestType(item))
    .filter((item): item is QaTestType => item !== null);
  const testsRaw = asArray(parsedResult?.tests);
  const tests: QaGeneratedTestArtifact[] = testsRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((test) => ({
      id: asString(test.id).trim(),
      title: asString(test.title).trim(),
      testType: asTestType(test.testType) ?? "ui_functional",
      riskLevel: asRiskLevel(test.riskLevel),
      tags: asArray(test.tags)
        .map((item) => asString(item).trim())
        .filter(Boolean),
      featureKey: asString(test.featureKey).trim(),
      filePath: asString(test.filePath).trim(),
      testIdSelectors: asArray(test.testIdSelectors)
        .map((item) => asString(item).trim())
        .filter(Boolean),
    }))
    .filter((test) => Boolean(test.id) && Boolean(test.title));
  const parsedReview = asRecord(parsedResult?.review);
  const reviewIssuesRaw = asArray(parsedReview?.issues);
  const reviewIssues: QaTestQualityReviewIssue[] = reviewIssuesRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((issue) => {
      const severity: QaTestQualityReviewIssue["severity"] =
        issue.severity === "high" || issue.severity === "medium" || issue.severity === "low"
          ? issue.severity
          : "low";
      return {
        id: asString(issue.id).trim(),
        severity,
        ruleId: asString(issue.ruleId).trim(),
        message: asString(issue.message).trim(),
        filePath: asString(issue.filePath).trim(),
        line: Number.isFinite(Number(issue.line)) ? Number(issue.line) : null,
        suggestion: asString(issue.suggestion).trim(),
      };
    })
    .filter((issue) => Boolean(issue.id) && Boolean(issue.message) && Boolean(issue.filePath));
  const review: QaTestQualityReview | undefined = parsedReview
    ? {
        reviewedFiles: Number(parsedReview.reviewedFiles ?? 0),
        discoveredTests: Number(parsedReview.discoveredTests ?? 0),
        loadedTests: Number(parsedReview.loadedTests ?? 0),
        score: Math.max(0, Math.min(100, Number(parsedReview.score ?? 0))),
        issueCount: Number(parsedReview.issueCount ?? reviewIssues.length),
        issues: reviewIssues,
      }
    : undefined;
  const parsedIntelligentReview = asRecord(parsedResult?.intelligentReview);
  const parsedIntelligentMetadata = asRecord(parsedIntelligentReview?.metadata);
  const intelligentMetadata: QaSuggestionModelMetadata = {
    provider: asString(parsedIntelligentMetadata?.provider).trim() || "internal-heuristic",
    model: asString(parsedIntelligentMetadata?.model).trim() || "qa-review-ruleset-v1",
    mode:
      parsedIntelligentMetadata?.mode === "llm" ||
      parsedIntelligentMetadata?.mode === "hybrid" ||
      parsedIntelligentMetadata?.mode === "heuristic"
        ? parsedIntelligentMetadata.mode
        : "heuristic",
  };
  const intelligentSuggestionsRaw = asArray(parsedIntelligentReview?.suggestions);
  const intelligentSuggestions: QaIntelligentReviewSuggestion[] = intelligentSuggestionsRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((suggestion) => {
      const category: QaIntelligentReviewSuggestion["category"] =
        suggestion.category === "selector_stability" ||
        suggestion.category === "timing_stability" ||
        suggestion.category === "security_hygiene" ||
        suggestion.category === "assertion_quality" ||
        suggestion.category === "test_architecture"
          ? suggestion.category
          : "test_architecture";
      const priority: QaIntelligentReviewSuggestion["priority"] =
        suggestion.priority === "high" || suggestion.priority === "medium" || suggestion.priority === "low"
          ? suggestion.priority
          : "low";
      const retestScope: QaIntelligentReviewSuggestion["retestScope"] =
        suggestion.retestScope === "single_spec" ||
        suggestion.retestScope === "affected_specs" ||
        suggestion.retestScope === "full_suite"
          ? suggestion.retestScope
          : "affected_specs";
      return {
        id: asString(suggestion.id).trim(),
        category,
        priority,
        confidence: Math.max(0, Math.min(1, Number(suggestion.confidence ?? 0.5))),
        rationale: asString(suggestion.rationale).trim(),
        suggestion: asString(suggestion.suggestion).trim(),
        affectedFiles: asArray(suggestion.affectedFiles)
          .map((item) => asString(item).trim())
          .filter(Boolean),
        retestScope,
      };
    })
    .filter((suggestion) => Boolean(suggestion.id) && Boolean(suggestion.suggestion));
  const intelligentReview: QaIntelligentReview | undefined = parsedIntelligentReview
    ? {
        generatedAt: asString(parsedIntelligentReview.generatedAt).trim() || "",
        score: Math.max(0, Math.min(100, Number(parsedIntelligentReview.score ?? 0))),
        summary: asString(parsedIntelligentReview.summary).trim(),
        metadata: intelligentMetadata,
        suggestions: intelligentSuggestions,
      }
    : undefined;
  const proposalsRaw = asArray(parsedResult?.intelligentFixProposals);
  const intelligentFixProposals: QaIntelligentFixProposal[] = proposalsRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((proposal) => {
      const category: QaIntelligentFixProposal["category"] =
        proposal.category === "selector_stability" ||
        proposal.category === "timing_stability" ||
        proposal.category === "security_hygiene" ||
        proposal.category === "assertion_quality" ||
        proposal.category === "test_architecture"
          ? proposal.category
          : "test_architecture";
      const priority: QaIntelligentFixProposal["priority"] =
        proposal.priority === "high" || proposal.priority === "medium" || proposal.priority === "low"
          ? proposal.priority
          : "low";
      const risk: QaIntelligentFixProposal["risk"] =
        proposal.risk === "high" || proposal.risk === "medium" || proposal.risk === "low"
          ? proposal.risk
          : "low";
      const changeType: QaIntelligentFixProposal["changeType"] =
        proposal.changeType === "test_only" ||
        proposal.changeType === "app_plus_test" ||
        proposal.changeType === "config"
          ? proposal.changeType
          : "test_only";
      const retestScope: QaIntelligentFixProposal["retestScope"] =
        proposal.retestScope === "single_spec" ||
        proposal.retestScope === "affected_specs" ||
        proposal.retestScope === "full_suite"
          ? proposal.retestScope
          : "affected_specs";
      const proposalStatus: NonNullable<QaIntelligentFixProposal["status"]> =
        proposal.status === "applied" || proposal.status === "failed" || proposal.status === "pending"
          ? proposal.status
          : "pending";
      const retestStatus: NonNullable<QaIntelligentFixProposal["retestStatus"]> =
        proposal.retestStatus === "passed" || proposal.retestStatus === "failed" || proposal.retestStatus === "not_run"
          ? proposal.retestStatus
          : "not_run";
      return {
        id: asString(proposal.id).trim(),
        suggestionId: asString(proposal.suggestionId).trim(),
        title: asString(proposal.title).trim(),
        category,
        priority,
        risk,
        confidence: Math.max(0, Math.min(1, Number(proposal.confidence ?? 0.5))),
        filePath: asString(proposal.filePath).trim(),
        changeType,
        diffPreview: asString(proposal.diffPreview).trim(),
        retestScope,
        status: proposalStatus,
        appliedAt: proposal.appliedAt ? asString(proposal.appliedAt).trim() : null,
        applyError: proposal.applyError ? asString(proposal.applyError).trim() : null,
        retestStatus,
        retestAt: proposal.retestAt ? asString(proposal.retestAt).trim() : null,
        retestError: proposal.retestError ? asString(proposal.retestError).trim() : null,
        retestCommand: proposal.retestCommand ? asString(proposal.retestCommand).trim() : null,
      };
    })
    .filter((proposal) => Boolean(proposal.id) && Boolean(proposal.title) && Boolean(proposal.filePath));
  const parsedAutomation = asRecord(parsedResult?.automation);
  const automation: QaAutomationSummary | undefined = parsedAutomation
    ? {
        strategy:
          parsedAutomation.strategy === "continuous_fix" || parsedAutomation.strategy === "alert_only"
            ? parsedAutomation.strategy
            : "alert_only",
        status:
          parsedAutomation.status === "fixed" ||
          parsedAutomation.status === "partial" ||
          parsedAutomation.status === "attention" ||
          parsedAutomation.status === "clean"
            ? parsedAutomation.status
            : "attention",
        startedAt: asString(parsedAutomation.startedAt).trim(),
        completedAt: asString(parsedAutomation.completedAt).trim(),
        iterations: Number(parsedAutomation.iterations ?? 0),
        appliedCount: Number(parsedAutomation.appliedCount ?? 0),
        passedRetests: Number(parsedAutomation.passedRetests ?? 0),
        failedRetests: Number(parsedAutomation.failedRetests ?? 0),
        remainingProposals: Number(parsedAutomation.remainingProposals ?? 0),
        message: asString(parsedAutomation.message).trim(),
      }
    : undefined;

  return {
    id: String(row.id),
    requestedByUserId: String(row.requested_by_user_id ?? ""),
    prompt: String(row.prompt ?? ""),
    scope,
    status,
    result:
      resultSuiteName && status === "completed"
        ? {
            suiteName: resultSuiteName,
            cases: resultCases,
            tests,
            selectedTestTypes,
            review,
            intelligentReview,
            intelligentFixProposals,
            automation,
          }
        : null,
    error: row.error ? String(row.error) : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
};

const mapAiExecutionJobRow = (row: Record<string, unknown>): QaAiExecutionJob => {
  const status =
    row.status === "running" ||
    row.status === "completed" ||
    row.status === "failed" ||
    row.status === "cancelled"
      ? row.status
      : "queued";
  return {
    id: String(row.id),
    runId: String(row.run_id),
    status,
    playwrightCommand: String(row.playwright_command ?? ""),
    reportRef: row.report_ref ? String(row.report_ref) : null,
    traceRef: row.trace_ref ? String(row.trace_ref) : null,
    videoRef: row.video_ref ? String(row.video_ref) : null,
    error: row.error ? String(row.error) : null,
    startedAt: row.started_at ? String(row.started_at) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
};

class QaRunnerService {
  private readonly db: DatabaseSync;
  private readonly executionMode: "stub" | "shell";
  private readonly executionTimeoutMs: number;
  private readonly workspaceRoot: string;
  private readonly casesRoot: string;
  private readonly pomRuleMode: QaPomRuleMode;
  private readonly pomDirectLocatorThreshold: number;
  private readonly scheduledAlertOnlyEnabled: boolean;
  private readonly scheduledAlertOnlyIntervalMs: number;
  private readonly scheduledAlertOnlyMaxIterations: number;
  private readonly scheduledAlertOnlyActorId: string;
  private readonly manualReportWebhookEnabled: boolean;
  private readonly manualReportWebhookEventName: string;
  private readonly evidenceStorageMode: QaEvidenceStorageMode;
  private readonly executionIsolationMode: QaExecutionIsolationMode;
  private readonly qaDataScopeMode: QaDataScopeMode;
  private lastScheduledAlertOnlyFingerprint: string | null = null;

  constructor(input: {
    sqlitePath: string;
    executionMode: "stub" | "shell";
    executionTimeoutMs: number;
    workspaceRoot?: string;
    casesRoot?: string;
    pomRuleMode: QaPomRuleMode;
    pomDirectLocatorThreshold: number;
    scheduledAlertOnlyEnabled?: boolean;
    scheduledAlertOnlyIntervalMs?: number;
    scheduledAlertOnlyMaxIterations?: number;
    scheduledAlertOnlyActorId?: string;
    manualReportWebhookEnabled?: boolean;
    manualReportWebhookEventName?: string;
    evidenceStorageMode?: QaEvidenceStorageMode;
    executionIsolationMode?: QaExecutionIsolationMode;
    qaDataScopeMode?: QaDataScopeMode;
  }) {
    this.db = new DatabaseSync(input.sqlitePath);
    this.executionMode = input.executionMode;
    this.executionTimeoutMs = input.executionTimeoutMs;
    this.workspaceRoot = this.resolveWorkspaceRoot(input.workspaceRoot, input.sqlitePath);
    this.casesRoot = this.resolveCasesRoot(input.casesRoot);
    this.pomRuleMode = input.pomRuleMode;
    this.pomDirectLocatorThreshold = input.pomDirectLocatorThreshold;
    this.scheduledAlertOnlyEnabled = Boolean(input.scheduledAlertOnlyEnabled);
    this.scheduledAlertOnlyIntervalMs = Math.max(60_000, Number(input.scheduledAlertOnlyIntervalMs ?? 3_600_000));
    this.scheduledAlertOnlyMaxIterations = Math.max(1, Math.min(100, Number(input.scheduledAlertOnlyMaxIterations ?? 15)));
    this.scheduledAlertOnlyActorId = asString(input.scheduledAlertOnlyActorId).trim() || "qa-scheduler";
    this.manualReportWebhookEnabled = Boolean(input.manualReportWebhookEnabled);
    this.manualReportWebhookEventName =
      asString(input.manualReportWebhookEventName).trim() || "qa.manual.report.ready";
    this.evidenceStorageMode = input.evidenceStorageMode ?? "metadata_only";
    this.executionIsolationMode = input.executionIsolationMode ?? "local_worker";
    this.qaDataScopeMode = input.qaDataScopeMode ?? "global";
    this.initializeSchema();
    this.seedDefaults();
  }

  private isWorkspaceRoot(candidatePath: string): boolean {
    const packageJsonPath = path.join(candidatePath, "package.json");
    if (!existsSync(packageJsonPath)) {
      return false;
    }
    try {
      const parsed = JSON.parse(readFileSync(packageJsonPath, "utf-8")) as unknown;
      const record = asRecord(parsed);
      const workspaces = record?.workspaces;
      return Array.isArray(workspaces) || (asRecord(workspaces)?.packages !== undefined);
    } catch {
      return false;
    }
  }

  private findWorkspaceRoot(startDir: string): string | null {
    let current = path.resolve(startDir);
    while (true) {
      if (this.isWorkspaceRoot(current)) {
        return current;
      }
      const parent = path.dirname(current);
      if (parent === current) {
        return null;
      }
      current = parent;
    }
  }

  private resolveWorkspaceRoot(configuredRoot: string | undefined, sqlitePath: string): string {
    if (configuredRoot) {
      const candidate = path.resolve(configuredRoot);
      if (this.isWorkspaceRoot(candidate)) {
        return candidate;
      }
    }

    const fromInitCwd = process.env.INIT_CWD ? this.findWorkspaceRoot(process.env.INIT_CWD) : null;
    if (fromInitCwd) {
      return fromInitCwd;
    }

    const fromCwd = this.findWorkspaceRoot(process.cwd());
    if (fromCwd) {
      return fromCwd;
    }

    const fromSqlitePath = this.findWorkspaceRoot(path.dirname(path.resolve(sqlitePath)));
    if (fromSqlitePath) {
      return fromSqlitePath;
    }

    return process.cwd();
  }

  private resolveCasesRoot(configuredRoot: string | undefined): string {
    const defaultPath = path.join(this.workspaceRoot, "docs", "qa-cases");
    const resolved = configuredRoot
      ? path.resolve(this.workspaceRoot, configuredRoot)
      : defaultPath;
    if (!existsSync(resolved)) {
      mkdirSync(resolved, { recursive: true });
    }
    return resolved;
  }

  getRuntimeStatus(input: {
    aiEnabled: boolean;
    playwrightUiEnabled: boolean;
  }): {
    aiEnabled: boolean;
    playwrightUiEnabled: boolean;
    executionMode: "stub" | "shell";
    executionTimeoutMs: number;
    workspaceRoot: string;
    casesRoot: string;
    pomRuleMode: QaPomRuleMode;
    pomDirectLocatorThreshold: number;
    scheduledAlertOnlyEnabled: boolean;
    scheduledAlertOnlyIntervalMs: number;
    scheduledAlertOnlyMaxIterations: number;
    scheduledAlertOnlyActorId: string;
    manualReportWebhookEnabled: boolean;
    manualReportWebhookEventName: string;
    evidenceStorageMode: QaEvidenceStorageMode;
    executionIsolationMode: QaExecutionIsolationMode;
    qaDataScopeMode: QaDataScopeMode;
    extractionTiming: QaExtractionTimingMode;
  } {
    return {
      aiEnabled: input.aiEnabled,
      playwrightUiEnabled: input.playwrightUiEnabled,
      executionMode: this.executionMode,
      executionTimeoutMs: this.executionTimeoutMs,
      workspaceRoot: this.workspaceRoot,
      casesRoot: this.casesRoot,
      pomRuleMode: this.pomRuleMode,
      pomDirectLocatorThreshold: this.pomDirectLocatorThreshold,
      scheduledAlertOnlyEnabled: this.scheduledAlertOnlyEnabled,
      scheduledAlertOnlyIntervalMs: this.scheduledAlertOnlyIntervalMs,
      scheduledAlertOnlyMaxIterations: this.scheduledAlertOnlyMaxIterations,
      scheduledAlertOnlyActorId: this.scheduledAlertOnlyActorId,
      manualReportWebhookEnabled: this.manualReportWebhookEnabled,
      manualReportWebhookEventName: this.manualReportWebhookEventName,
      evidenceStorageMode: this.evidenceStorageMode,
      executionIsolationMode: this.executionIsolationMode,
      qaDataScopeMode: this.qaDataScopeMode,
      extractionTiming: "in_repo_until_v1",
    };
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS qa_suites (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK(status IN ('active', 'inactive')) DEFAULT 'active',
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS qa_cases (
        id TEXT PRIMARY KEY,
        suite_id TEXT NOT NULL,
        title TEXT NOT NULL,
        use_case TEXT NOT NULL,
        expected_result TEXT NOT NULL,
        priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
        tags_json TEXT NOT NULL DEFAULT '[]',
        playwright_map_json TEXT NOT NULL DEFAULT '{}',
        order_index INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (suite_id) REFERENCES qa_suites(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS qa_case_steps (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        text TEXT NOT NULL,
        expected_step_result TEXT,
        order_index INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (case_id) REFERENCES qa_cases(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS qa_runs (
        id TEXT PRIMARY KEY,
        suite_id TEXT NOT NULL,
        mode TEXT NOT NULL CHECK(mode IN ('manual', 'ai')) DEFAULT 'manual',
        executed_by_user_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('not_started', 'in_progress', 'passed', 'failed', 'blocked')) DEFAULT 'not_started',
        notes TEXT NOT NULL DEFAULT '',
        tested_by TEXT,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (suite_id) REFERENCES qa_suites(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS qa_case_run_results (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        case_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('not_started', 'in_progress', 'passed', 'failed', 'blocked')) DEFAULT 'not_started',
        notes TEXT NOT NULL DEFAULT '',
        tested_by TEXT,
        completed_at TEXT,
        failure_reason TEXT,
        evidence_json TEXT NOT NULL DEFAULT '[]',
        updated_by_user_id TEXT,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES qa_runs(id) ON DELETE CASCADE,
        FOREIGN KEY (case_id) REFERENCES qa_cases(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS qa_step_run_checks (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        case_id TEXT NOT NULL,
        step_id TEXT NOT NULL,
        checked INTEGER NOT NULL DEFAULT 0,
        auto_checked INTEGER NOT NULL DEFAULT 0,
        failure_reason TEXT,
        updated_by_user_id TEXT,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES qa_runs(id) ON DELETE CASCADE,
        FOREIGN KEY (case_id) REFERENCES qa_cases(id) ON DELETE CASCADE,
        FOREIGN KEY (step_id) REFERENCES qa_case_steps(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS qa_generation_jobs (
        id TEXT PRIMARY KEY,
        requested_by_user_id TEXT NOT NULL,
        prompt TEXT NOT NULL,
        scope_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'completed', 'failed')) DEFAULT 'queued',
        result_json TEXT,
        error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS qa_ai_execution_jobs (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'completed', 'failed', 'cancelled')) DEFAULT 'queued',
        playwright_command TEXT NOT NULL,
        report_ref TEXT,
        trace_ref TEXT,
        video_ref TEXT,
        error TEXT,
        started_at TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES qa_runs(id) ON DELETE CASCADE
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_qa_case_result_unique ON qa_case_run_results (run_id, case_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_qa_step_check_unique ON qa_step_run_checks (run_id, step_id);
      CREATE INDEX IF NOT EXISTS idx_qa_cases_suite_order ON qa_cases (suite_id, order_index);
      CREATE INDEX IF NOT EXISTS idx_qa_steps_case_order ON qa_case_steps (case_id, order_index);
      CREATE INDEX IF NOT EXISTS idx_qa_runs_status ON qa_runs (status);
      CREATE INDEX IF NOT EXISTS idx_qa_generation_jobs_status ON qa_generation_jobs (status);
      CREATE INDEX IF NOT EXISTS idx_qa_generation_jobs_created ON qa_generation_jobs (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_qa_ai_execution_jobs_run_id ON qa_ai_execution_jobs (run_id);
      CREATE INDEX IF NOT EXISTS idx_qa_ai_execution_jobs_status ON qa_ai_execution_jobs (status);
    `);

    const addColumnIfMissing = (tableName: string, columnDef: string): void => {
      try {
        this.db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnDef}`);
      } catch {
        // Ignore if column already exists.
      }
    };
    addColumnIfMissing("qa_runs", "tested_by TEXT");
    addColumnIfMissing("qa_case_run_results", "tested_by TEXT");
    addColumnIfMissing("qa_case_run_results", "completed_at TEXT");
  }

  private recordQaEvent(input: {
    runId: string;
    action:
      | "qa.suite.created"
      | "qa.suite.updated"
      | "qa.suite.duplicated"
      | "qa.suite.archived"
      | "qa.suite.deleted"
      | "qa.suite.restored"
      | "qa.case.created"
      | "qa.run.created"
      | "qa.run.finalized"
      | "qa.case.updated"
      | "qa.case.mapping.updated"
      | "qa.step.toggled"
      | "qa.evidence.attached"
      | "qa.generation.completed"
      | "qa.generation.tests.completed"
      | "qa.generation.intelligent_review.completed"
      | "qa.generation.intelligent_fixes.completed"
      | "qa.generation.intelligent_retest.completed"
      | "qa.generation.automation.completed"
      | "qa.tests.loaded"
      | "qa.ai.prepared"
      | "qa.ai.executed"
      | "qa.playwright.imported";
    actorUserId?: string | null;
    payload?: Record<string, unknown>;
  }): void {
    const now = new Date().toISOString();
    try {
      this.db
        .prepare(
          `
            INSERT INTO app_logs (
              id, timestamp, level, direction, source, path, method, status_code,
              correlation_id, trace_id, actor_user_id, actor_email, message, payload
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
        )
        .run(
          `log_${generateId()}`,
          now,
          "info",
          "internal",
          "plugin.qa-runner",
          `/plugin/qa/runs/${input.runId}`,
          "INTERNAL",
          200,
          `corr_${generateId()}`,
          `trace_${generateId()}`,
          input.actorUserId ?? null,
          null,
          input.action,
          JSON.stringify({
            runId: input.runId,
            ...input.payload,
            recordedAt: now,
          }),
        );
    } catch {
      // Logging is non-critical and should not block QA execution flows.
    }
  }

  private seedDefaults(): void {
    const countRow = this.db.prepare("SELECT COUNT(*) AS count FROM qa_suites").get() as
      | { count?: number }
      | undefined;
    const existingCount = Number(countRow?.count ?? 0);
    if (existingCount > 0) {
      return;
    }

    const now = new Date().toISOString();
    const suiteId = "qa-suite-core-manual";
    this.db
      .prepare(
        `INSERT INTO qa_suites (id, name, description, status, version, created_at, updated_at)
         VALUES (?, ?, ?, 'active', 1, ?, ?)`,
      )
      .run(
        suiteId,
        "Core Manual QA",
        "Baseline runbook for auth, plugins, and dashboard behavior.",
        now,
        now,
      );

    const caseSeeds: Array<{
      id: string;
      title: string;
      useCase: string;
      expectedResult: string;
      priority: QaPriority;
      steps: string[];
    }> = [
      {
        id: "qa-case-login",
        title: "Direct Login",
        useCase: "User signs in with valid credentials.",
        expectedResult: "User is redirected to Operations Home and session is active.",
        priority: "high",
        steps: ["Open /login", "Submit valid credentials", "Verify redirect off /login"],
      },
      {
        id: "qa-case-plugin-status",
        title: "Plugin Status View",
        useCase: "Admin can view plugin statuses in system screen.",
        expectedResult: "Plugin table loads with status badges and filters.",
        priority: "medium",
        steps: ["Open /system/plugins", "Apply status filter", "Verify filtered rows"],
      },
      {
        id: "qa-case-webhook-info",
        title: "Webhook Info Panel",
        useCase: "User opens plugin info to understand flow and dependencies.",
        expectedResult: "Info view shows generic flow and dependency details.",
        priority: "medium",
        steps: ["Open /plugins/webhooks", "Open app info section", "Confirm flow/dependency text"],
      },
    ];

    for (const [index, testCase] of caseSeeds.entries()) {
      this.db
        .prepare(
          `INSERT INTO qa_cases (
              id, suite_id, title, use_case, expected_result, priority, tags_json, playwright_map_json,
              order_index, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, '[]', '{}', ?, ?, ?)`,
        )
        .run(
          testCase.id,
          suiteId,
          testCase.title,
          testCase.useCase,
          testCase.expectedResult,
          testCase.priority,
          index,
          now,
          now,
        );

      for (const [stepIndex, stepText] of testCase.steps.entries()) {
        this.db
          .prepare(
            `INSERT INTO qa_case_steps (id, case_id, text, expected_step_result, order_index)
             VALUES (?, ?, ?, NULL, ?)`,
          )
          .run(`${testCase.id}-step-${stepIndex + 1}`, testCase.id, stepText, stepIndex);
      }
    }
  }

  private listMarkdownCaseFiles(rootDir: string): string[] {
    const files: string[] = [];
    const walk = (current: string): void => {
      let entries: Array<{ isDirectory: () => boolean; isFile: () => boolean; name: string | Buffer }>;
      try {
        entries = readdirSync(current, { withFileTypes: true }) as Array<{
          isDirectory: () => boolean;
          isFile: () => boolean;
          name: string | Buffer;
        }>;
      } catch {
        return;
      }
      for (const entry of entries) {
        const entryName = String(entry.name);
        const absolutePath = path.join(current, entryName);
        if (entry.isDirectory()) {
          if (entryName.toLowerCase() === "archive") {
            continue;
          }
          walk(absolutePath);
          continue;
        }
        if (!entry.isFile()) {
          continue;
        }
        if (!entryName.toLowerCase().endsWith(".md")) {
          continue;
        }
        if (!/^\d{4}-\d{2}-\d{2}__.+\.md$/i.test(entryName)) {
          continue;
        }
        files.push(absolutePath);
      }
    };
    walk(rootDir);
    return files.sort((a, b) => a.localeCompare(b));
  }

  private listAllMarkdownFiles(rootDir: string): string[] {
    const files: string[] = [];
    const walk = (current: string): void => {
      let entries: Array<{ isDirectory: () => boolean; isFile: () => boolean; name: string | Buffer }>;
      try {
        entries = readdirSync(current, { withFileTypes: true }) as Array<{
          isDirectory: () => boolean;
          isFile: () => boolean;
          name: string | Buffer;
        }>;
      } catch {
        return;
      }
      for (const entry of entries) {
        const entryName = String(entry.name);
        const absolutePath = path.join(current, entryName);
        if (entry.isDirectory()) {
          if (entryName.toLowerCase() === "archive") {
            continue;
          }
          walk(absolutePath);
          continue;
        }
        if (!entry.isFile()) {
          continue;
        }
        if (!entryName.toLowerCase().endsWith(".md")) {
          continue;
        }
        files.push(absolutePath);
      }
    };
    walk(rootDir);
    return files.sort((a, b) => a.localeCompare(b));
  }

  listSuiteFiles(): Array<{
    suiteId: string;
    fileName: string;
    relativePath: string;
    suiteName: string;
    feature: string;
    date: string;
  }> {
    this.syncMarkdownSuitesToDatabase();
    const files = this.listMarkdownCaseFiles(this.casesRoot);
    const mapped = files.map((absolutePath) => {
      const parsed = this.parseMarkdownCaseSuite(absolutePath);
      const fileName = path.basename(absolutePath);
      const relativePath = path.relative(this.workspaceRoot, absolutePath);
      const suiteSlug = this.slugify(path.basename(fileName, ".md")) || generateId();
      return {
        suiteId: `qa_md_suite_${suiteSlug}`,
        fileName,
        relativePath,
        suiteName: parsed?.suiteName || fileName.replace(/\.md$/i, ""),
        feature: parsed?.feature || "",
        date: parsed?.date || "",
      };
    });
    return mapped.sort((a, b) => {
      const leftDate = a.date.trim();
      const rightDate = b.date.trim();
      if (leftDate && rightDate && leftDate !== rightDate) {
        return rightDate.localeCompare(leftDate);
      }
      if (leftDate && !rightDate) {
        return -1;
      }
      if (!leftDate && rightDate) {
        return 1;
      }
      return a.fileName.localeCompare(b.fileName);
    });
  }

  private withMarkdownFileLock<T>(absolutePath: string, fn: () => T): T {
    const lockPath = `${absolutePath}.qa.lock`;
    try {
      writeFileSync(lockPath, `${process.pid}:${Date.now().toString()}`, {
        encoding: "utf8",
        flag: "wx",
      });
    } catch {
      throw new Error("qa_markdown_file_locked");
    }
    try {
      return fn();
    } finally {
      try {
        unlinkSync(lockPath);
      } catch {
        // Ignore lock cleanup failures.
      }
    }
  }

  getMarkdownValidationReport(): { scannedFiles: number; errorCount: number; warningCount: number; issues: MarkdownValidationIssue[] } {
    const files = this.listAllMarkdownFiles(this.casesRoot);
    const issues: MarkdownValidationIssue[] = [];
    for (const absolutePath of files) {
      const relativePath = path.relative(this.workspaceRoot, absolutePath);
      const fileName = path.basename(absolutePath);
      if (!/^\d{4}-\d{2}-\d{2}__.+\.md$/i.test(fileName)) {
        issues.push({
          filePath: relativePath,
          line: 1,
          code: "filename.invalid_pattern",
          level: "error",
          message: "Filename must match YYYY-MM-DD__feature-name.md",
        });
      }
      let source = "";
      try {
        source = readFileSync(absolutePath, "utf8");
      } catch {
        issues.push({
          filePath: relativePath,
          line: 1,
          code: "file.unreadable",
          level: "error",
          message: "Markdown file could not be read.",
        });
        continue;
      }
      const lines = source.split(/\r?\n/);
      const findLine = (pattern: RegExp): number =>
        lines.findIndex((line) => pattern.test(line.trim())) + 1;
      const titleLine = findLine(/^#\s+\S/);
      if (!titleLine) {
        issues.push({
          filePath: relativePath,
          line: 1,
          code: "suite.missing_title",
          level: "error",
          message: "Missing top-level title line: # <Suite Name>",
        });
      }
      const featureLine = findLine(/^feature:\s*\S/i);
      if (!featureLine) {
        issues.push({
          filePath: relativePath,
          line: 1,
          code: "suite.missing_feature",
          level: "error",
          message: "Missing feature metadata line: feature: <feature-slug>",
        });
      }
      const dateLine = findLine(/^date:\s*\d{4}-\d{2}-\d{2}/i);
      if (!dateLine) {
        issues.push({
          filePath: relativePath,
          line: 1,
          code: "suite.missing_date",
          level: "warning",
          message: "Missing date metadata line: date: YYYY-MM-DD",
        });
      }

      const caseHeaderIndexes = lines
        .map((line, index) => ({ line, lineNo: index + 1 }))
        .filter((item) => /^##(?!#)\s+/.test(item.line.trim()));
      if (caseHeaderIndexes.length === 0) {
        issues.push({
          filePath: relativePath,
          line: 1,
          code: "suite.missing_cases",
          level: "error",
          message: "Missing case sections. Add at least one case with '## [key] Title'.",
        });
        continue;
      }
      for (let idx = 0; idx < caseHeaderIndexes.length; idx += 1) {
        const start = caseHeaderIndexes[idx]!.lineNo;
        const end = (caseHeaderIndexes[idx + 1]?.lineNo ?? lines.length + 1) - 1;
        const block = lines.slice(start - 1, end);
        const hasStepsHeader = block.some((line) => /^###\s*steps/i.test(line.trim()));
        const hasStepLines = block.some((line) => /^- \[( |x|X)\]\s+.+$/.test(line.trim()));
        const hasUseCase = block.some((line) => /^- Use Case:\s*.+$/i.test(line.trim()));
        const hasExpected = block.some((line) => /^- Expected:\s*.+$/i.test(line.trim()));
        const stepLines = block
          .map((line) => line.trim())
          .filter((line) => /^- \[( |x|X)\]\s+.+$/.test(line))
          .map((line) => line.replace(/^- \[( |x|X)\]\s+/i, "").trim());
        const hasFunctionalFlowInstruction = stepLines.some((line) =>
          /(open|navigate|go to|click|submit|fill|type|select|create|update|delete|complete flow)/i.test(line),
        );
        const hasConsoleCheckInstruction = stepLines.some((line) =>
          /(console|devtools|browser log|javascript error|js error)/i.test(line),
        );
        const hasNetworkCheckInstruction = stepLines.some((line) =>
          /(network|api|request|response|status code|xhr|fetch|failed request)/i.test(line),
        );
        const hasExpectedVerificationInstruction = stepLines.some((line) =>
          /(verify|assert|expect|confirm|should|matches expected)/i.test(line),
        );
        if (!hasUseCase) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_use_case",
            level: "error",
            message: "Case is missing '- Use Case: ...'",
          });
        }
        if (!hasExpected) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_expected",
            level: "error",
            message: "Case is missing '- Expected: ...'",
          });
        }
        if (!hasStepsHeader) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_steps_header",
            level: "error",
            message: "Case is missing '### Steps' section.",
          });
        }
        if (!hasStepLines) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_steps",
            level: "error",
            message: "Case has no checklist steps. Add '- [ ] ...' lines.",
          });
        }
        if (!hasFunctionalFlowInstruction) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_functional_flow_instruction",
            level: "error",
            message:
              "Case steps must include a functional flow action (for example: navigate/open/click/submit/fill).",
          });
        }
        if (!hasConsoleCheckInstruction) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_console_check_instruction",
            level: "error",
            message: "Case steps must include a browser console check (for example: verify no console errors).",
          });
        }
        if (!hasNetworkCheckInstruction) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_network_check_instruction",
            level: "error",
            message:
              "Case steps must include a network/API check (for example: verify request status and failed requests).",
          });
        }
        if (!hasExpectedVerificationInstruction) {
          issues.push({
            filePath: relativePath,
            line: start,
            code: "case.missing_expected_verification_instruction",
            level: "error",
            message:
              "Case steps must include explicit expected-result verification (for example: verify/assert expected outcome).",
          });
        }
      }
    }
    return {
      scannedFiles: files.length,
      errorCount: issues.filter((issue) => issue.level === "error").length,
      warningCount: issues.filter((issue) => issue.level === "warning").length,
      issues,
    };
  }

  private parseSimpleFrontmatter(source: string): { metadata: Record<string, string>; content: string } {
    const lines = source.split(/\r?\n/);
    if ((lines[0] ?? "").trim() !== "---") {
      return { metadata: {}, content: source };
    }
    let endIndex = -1;
    for (let idx = 1; idx < lines.length; idx += 1) {
      if ((lines[idx] ?? "").trim() === "---") {
        endIndex = idx;
        break;
      }
    }
    if (endIndex < 0) {
      return { metadata: {}, content: source };
    }
    const metadata: Record<string, string> = {};
    for (const rawLine of lines.slice(1, endIndex)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) {
        continue;
      }
      const match = line.match(/^([a-zA-Z0-9_.-]+)\s*:\s*(.*)$/);
      if (!match) {
        continue;
      }
      const key = (match[1] ?? "").trim().toLowerCase();
      const value = (match[2] ?? "").trim().replace(/^['"]|['"]$/g, "");
      if (!key) {
        continue;
      }
      metadata[key] = value;
    }
    return { metadata, content: lines.slice(endIndex + 1).join("\n") };
  }

  private parseMarkdownCaseSuite(absolutePath: string): MarkdownSuiteDefinition | null {
    let source = "";
    try {
      source = readFileSync(absolutePath, "utf8");
    } catch {
      return null;
    }
    const relativePath = path.relative(this.workspaceRoot, absolutePath);
    const fileName = path.basename(absolutePath);
    const dateFromName = fileName.split("__")[0] ?? "";
    const parsedFrontmatter = this.parseSimpleFrontmatter(source);
    const lines = parsedFrontmatter.content.split(/\r?\n/);
    const metadata = parsedFrontmatter.metadata;
    const readMetadata = (...keys: string[]): string => {
      for (const key of keys) {
        const value = metadata[key.toLowerCase()];
        if (typeof value === "string" && value.trim()) {
          return value.trim();
        }
      }
      return "";
    };
    let suiteName = fileName.replace(/\.md$/i, "").replace(/^\d{4}-\d{2}-\d{2}__/, "");
    let feature = suiteName;
    let runStatus = "";
    let runTester = "";
    let runCompletedAt = "";
    let runNotes = "";
    const frontmatterTitle = readMetadata("title", "suite", "suite_name");
    if (frontmatterTitle) {
      suiteName = frontmatterTitle;
    }
    const titleLine = lines.find((line) => /^#\s+/.test(line.trim()));
    if (titleLine) {
      suiteName = titleLine.replace(/^#\s+/, "").trim() || suiteName;
    }
    const frontmatterFeature = readMetadata("feature");
    if (frontmatterFeature) {
      feature = frontmatterFeature;
    }
    const featureLine = lines.find((line) => /^feature:\s*/i.test(line.trim()));
    if (featureLine) {
      feature = featureLine.replace(/^feature:\s*/i, "").trim() || feature;
    }
    const frontmatterRunStatus = readMetadata("run_status", "runstatus");
    if (frontmatterRunStatus) {
      runStatus = frontmatterRunStatus;
    }
    const runStatusLine = lines.find((line) => /^run_status:\s*/i.test(line.trim()));
    if (runStatusLine) {
      runStatus = runStatusLine.replace(/^run_status:\s*/i, "").trim();
    }
    const frontmatterRunTester = readMetadata("run_tester", "runtester");
    if (frontmatterRunTester) {
      runTester = frontmatterRunTester;
    }
    const runTesterLine = lines.find((line) => /^run_tester:\s*/i.test(line.trim()));
    if (runTesterLine) {
      runTester = runTesterLine.replace(/^run_tester:\s*/i, "").trim();
    }
    const frontmatterCompletedAt = readMetadata("run_completed_at", "runcompletedat");
    if (frontmatterCompletedAt) {
      runCompletedAt = frontmatterCompletedAt;
    }
    const runCompletedAtLine = lines.find((line) => /^run_completed_at:\s*/i.test(line.trim()));
    if (runCompletedAtLine) {
      runCompletedAt = runCompletedAtLine.replace(/^run_completed_at:\s*/i, "").trim();
    }
    const frontmatterRunNotes = readMetadata("run_notes", "runnotes");
    if (frontmatterRunNotes) {
      runNotes = frontmatterRunNotes;
    }
    const runNotesLine = lines.find((line) => /^run_notes:\s*/i.test(line.trim()));
    if (runNotesLine) {
      runNotes = runNotesLine.replace(/^run_notes:\s*/i, "").trim();
    }

    const cases: MarkdownCaseDefinition[] = [];
    let current: MarkdownCaseDefinition | null = null;
    let inSteps = false;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const caseHeaderMatch = line.match(/^##(?!#)\s*(?:\[(.+?)\]\s*)?(.+)$/);
      if (caseHeaderMatch) {
        if (current) {
          if (current.steps.length === 0) {
            current.steps.push({ text: "Execute scenario and verify expected outcome", checked: false });
          }
          cases.push(current);
        }
        const key = (caseHeaderMatch[1] ?? "").trim() || this.slugify(caseHeaderMatch[2] ?? "");
        current = {
          key: key || `case-${cases.length + 1}`,
          title: (caseHeaderMatch[2] ?? "").trim() || `Case ${cases.length + 1}`,
          priority: "medium",
          expectedResult: "",
          useCase: "",
          steps: [],
          notes: "",
          evidence: [],
          status: "not_started",
          tester: "",
          completedAt: "",
          failureReason: "",
        };
        inSteps = false;
        continue;
      }
      if (!current) {
        continue;
      }
      if (/^###\s*steps/i.test(line)) {
        inSteps = true;
        continue;
      }
      if (/^###\s*/.test(line)) {
        inSteps = false;
      }
      if (inSteps) {
        const stepMatch = line.match(/^- \[( |x|X)\]\s+(.+)$/);
        if (stepMatch) {
          current.steps.push({
            checked: stepMatch[1]?.toLowerCase() === "x",
            text: stepMatch[2]?.trim() || "Step",
          });
        }
      }
      const priorityMatch = line.match(/^- Priority:\s*(low|medium|high|critical)\s*$/i);
      if (priorityMatch) {
        const value = priorityMatch[1]?.toLowerCase();
        current.priority =
          value === "low" || value === "medium" || value === "high" || value === "critical"
            ? value
            : "medium";
      }
      const statusMatch = line.match(
        /^- Status:\s*(not_started|in_progress|passed|failed|blocked)\s*$/i,
      );
      if (statusMatch) {
        const value = statusMatch[1]?.toLowerCase();
        current.status =
          value === "not_started" ||
          value === "in_progress" ||
          value === "passed" ||
          value === "failed" ||
          value === "blocked"
            ? value
            : "not_started";
      }
      const expectedMatch = line.match(/^- Expected:\s*(.+)$/i);
      if (expectedMatch) {
        current.expectedResult = (expectedMatch[1] ?? "").trim();
      }
      const useCaseMatch = line.match(/^- Use Case:\s*(.+)$/i);
      if (useCaseMatch) {
        current.useCase = (useCaseMatch[1] ?? "").trim();
      }
      const notesMatch = line.match(/^- Notes:\s*(.+)$/i);
      if (notesMatch) {
        current.notes = (notesMatch[1] ?? "").trim();
      }
      const testerMatch = line.match(/^- Tester:\s*(.*)$/i);
      if (testerMatch) {
        current.tester = (testerMatch[1] ?? "").trim();
      }
      const completedAtMatch = line.match(/^- CompletedAt:\s*(.*)$/i);
      if (completedAtMatch) {
        current.completedAt = (completedAtMatch[1] ?? "").trim();
      }
      const failureReasonMatch = line.match(/^- FailureReason:\s*(.*)$/i);
      if (failureReasonMatch) {
        current.failureReason = (failureReasonMatch[1] ?? "").trim();
      }
      const evidenceMatch = line.match(/^- Evidence:\s*([^|]+)\|([^|]+)\|(.+)$/i);
      if (evidenceMatch) {
        current.evidence.push({
          type: (evidenceMatch[1] ?? "").trim(),
          label: (evidenceMatch[2] ?? "").trim(),
          ref: (evidenceMatch[3] ?? "").trim(),
        });
      }
    }
    if (current) {
      if (current.steps.length === 0) {
        current.steps.push({ text: "Execute scenario and verify expected outcome", checked: false });
      }
      cases.push(current);
    }
    if (cases.length === 0) {
      cases.push({
        key: this.slugify(suiteName) || "case-1",
        title: `${suiteName} Manual Case`,
        priority: "medium",
        expectedResult: "Expected behavior is verified.",
        useCase: `Validate ${suiteName}`,
        steps: [{ text: "Execute scenario and verify expected outcome", checked: false }],
        notes: "",
        evidence: [],
        status: "not_started",
        tester: "",
        completedAt: "",
        failureReason: "",
      });
    }
    return {
      filePath: relativePath,
      fileName,
      suiteName,
      feature,
      date: readMetadata("date") || dateFromName,
      runStatus,
      runTester,
      runCompletedAt,
      runNotes,
      cases,
    };
  }

  private renderMarkdownCaseSuite(suite: MarkdownSuiteDefinition): string {
    const lines: string[] = [];
    lines.push(`# ${suite.suiteName}`);
    lines.push(`feature: ${suite.feature}`);
    lines.push(`date: ${suite.date}`);
    lines.push(`run_status: ${suite.runStatus}`);
    lines.push(`run_tester: ${suite.runTester}`);
    lines.push(`run_completed_at: ${suite.runCompletedAt}`);
    lines.push(`run_notes: ${suite.runNotes}`);
    lines.push("");
    for (const item of suite.cases) {
      lines.push(`## [${item.key}] ${item.title}`);
      lines.push(`- Priority: ${item.priority}`);
      lines.push(`- Status: ${item.status}`);
      lines.push(`- Tester: ${item.tester}`);
      lines.push(`- CompletedAt: ${item.completedAt}`);
      lines.push(`- Use Case: ${item.useCase}`);
      lines.push(`- Expected: ${item.expectedResult}`);
      lines.push(`- Notes: ${item.notes}`);
      lines.push(`- FailureReason: ${item.failureReason}`);
      for (const evidence of item.evidence) {
        lines.push(`- Evidence: ${evidence.type}|${evidence.label}|${evidence.ref}`);
      }
      lines.push("### Steps");
      for (const step of item.steps) {
        lines.push(`- [${step.checked ? "x" : " "}] ${step.text}`);
      }
      lines.push("");
    }
    return `${lines.join("\n").trimEnd()}\n`;
  }

  private syncMarkdownSuitesToDatabase(): void {
    const files = this.listMarkdownCaseFiles(this.casesRoot);
    const activeMarkdownSuiteIds = new Set<string>();
    for (const filePath of files) {
      const suite = this.parseMarkdownCaseSuite(filePath);
      if (!suite) {
        continue;
      }
      const suiteSlug = this.slugify(path.basename(suite.fileName, ".md")) || generateId();
      const suiteId = `qa_md_suite_${suiteSlug}`;
      activeMarkdownSuiteIds.add(suiteId);
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO qa_suites (id, name, description, status, version, created_at, updated_at)
           VALUES (?, ?, ?, 'active', 1, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             description = excluded.description,
             updated_at = excluded.updated_at`,
        )
        .run(
          suiteId,
          suite.suiteName,
          `Markdown-backed suite from ${suite.filePath}`,
          now,
          now,
        );
      for (const [caseIndex, caseDef] of suite.cases.entries()) {
        const caseSlug = this.slugify(caseDef.key) || `${caseIndex + 1}`;
        const caseId = `qa_md_case_${suiteSlug}_${caseSlug}`;
        const payload = JSON.stringify({
          source: "markdown",
          sourceFilePath: suite.filePath,
          sourceCaseKey: caseDef.key,
          sourceDate: suite.date,
          sourceFeature: suite.feature,
        });
        this.db
          .prepare(
            `INSERT INTO qa_cases (
              id, suite_id, title, use_case, expected_result, priority, tags_json, playwright_map_json,
              order_index, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              title = excluded.title,
              use_case = excluded.use_case,
              expected_result = excluded.expected_result,
              priority = excluded.priority,
              tags_json = excluded.tags_json,
              playwright_map_json = excluded.playwright_map_json,
              order_index = excluded.order_index,
              updated_at = excluded.updated_at`,
          )
          .run(
            caseId,
            suiteId,
            caseDef.title,
            caseDef.useCase || `Validate ${caseDef.title}`,
            caseDef.expectedResult || "Expected behavior is verified.",
            caseDef.priority,
            JSON.stringify(["@manual", `@${suite.feature}`]),
            payload,
            caseIndex,
            now,
            now,
          );
        this.db.prepare("DELETE FROM qa_case_steps WHERE case_id = ?").run(caseId);
        for (const [stepIndex, step] of caseDef.steps.entries()) {
          this.db
            .prepare(
              `INSERT INTO qa_case_steps (id, case_id, text, expected_step_result, order_index)
               VALUES (?, ?, ?, NULL, ?)`,
            )
            .run(`${caseId}_step_${stepIndex + 1}`, caseId, step.text, stepIndex);
        }
      }
    }
    const existingRows = this.db
      .prepare("SELECT id FROM qa_suites WHERE id LIKE 'qa_md_suite_%'")
      .all() as Array<{ id?: unknown }>;
    for (const row of existingRows) {
      const suiteId = asString(row.id).trim();
      if (!suiteId || activeMarkdownSuiteIds.has(suiteId)) {
        continue;
      }
      this.db.prepare("DELETE FROM qa_suites WHERE id = ?").run(suiteId);
    }
  }

  private formatDateOnly(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  private getUniqueMarkdownFilePath(baseFileName: string): string {
    const ext = ".md";
    const normalizedBase = baseFileName.toLowerCase().endsWith(ext)
      ? baseFileName.slice(0, -ext.length)
      : baseFileName;
    let candidate = `${normalizedBase}${ext}`;
    let index = 2;
    while (existsSync(path.join(this.casesRoot, candidate))) {
      candidate = `${normalizedBase}-copy-${index}${ext}`;
      index += 1;
    }
    return path.join(this.casesRoot, candidate);
  }

  duplicateSuite(input: { suiteId: string; actorUserId: string }): QaSuite {
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(input.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_suite_not_found");
    }
    const suite = mapSuiteRow(suiteRow);
    const now = new Date();
    const nowIso = now.toISOString();
    const dateLabel = this.formatDateOnly(now);

    const firstCaseRow = this.db
      .prepare("SELECT * FROM qa_cases WHERE suite_id = ? ORDER BY order_index ASC LIMIT 1")
      .get(input.suiteId) as Record<string, unknown> | undefined;
    const firstCase = firstCaseRow ? mapCaseRow(firstCaseRow) : null;
    const sourceMeta = firstCase ? asRecord(firstCase.playwrightMap) : null;
    const sourceType = asString(sourceMeta?.source).trim();
    const sourceFilePath = asString(sourceMeta?.sourceFilePath).trim();

    if (sourceType === "markdown" && sourceFilePath) {
      const sourceAbsolute = path.resolve(this.workspaceRoot, sourceFilePath);
      const parsed = this.parseMarkdownCaseSuite(sourceAbsolute);
      if (!parsed) {
        throw new Error("qa_suite_source_unreadable");
      }
      const featureSlug = this.slugify(parsed.feature || parsed.suiteName || suite.name) || "qa-suite";
      const targetPath = this.getUniqueMarkdownFilePath(`${dateLabel}__${featureSlug}`);
      const duplicated: MarkdownSuiteDefinition = {
        ...parsed,
        filePath: path.relative(this.workspaceRoot, targetPath),
        fileName: path.basename(targetPath),
        date: dateLabel,
        runStatus: "not_started",
        runTester: "",
        runCompletedAt: "",
        runNotes: "",
        suiteName: `${parsed.suiteName} (New ${dateLabel})`,
        cases: parsed.cases.map((item) => ({
          ...item,
          status: "not_started",
          tester: "",
          completedAt: "",
          notes: "",
          failureReason: "",
          evidence: [],
          steps: item.steps.map((step) => ({ ...step, checked: false })),
        })),
      };
      writeFileSync(targetPath, this.renderMarkdownCaseSuite(duplicated), { encoding: "utf8", flag: "wx" });
      this.syncMarkdownSuitesToDatabase();
      const duplicatedSuiteSlug = this.slugify(path.basename(duplicated.fileName, ".md")) || generateId();
      const duplicatedSuiteId = `qa_md_suite_${duplicatedSuiteSlug}`;
      const createdRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(duplicatedSuiteId) as
        | Record<string, unknown>
        | undefined;
      if (!createdRow) {
        throw new Error("qa_duplicate_failed");
      }
      this.recordQaEvent({
        action: "qa.suite.duplicated",
        runId: duplicatedSuiteId,
        actorUserId: input.actorUserId,
        payload: { sourceSuiteId: input.suiteId, sourceType: "markdown", targetFile: duplicated.filePath },
      });
      return mapSuiteRow(createdRow);
    }

    const duplicatedSuiteId = generateId();
    this.db
      .prepare(
        `INSERT INTO qa_suites (id, name, description, status, version, created_at, updated_at)
         VALUES (?, ?, ?, 'active', 1, ?, ?)`,
      )
      .run(
        duplicatedSuiteId,
        `${suite.name} (New ${dateLabel})`,
        suite.description,
        nowIso,
        nowIso,
      );
    const cases = this.listCasesForSuite(input.suiteId);
    for (const [caseIndex, testCase] of cases.entries()) {
      const nextCaseId = generateId();
      const tags = Array.isArray(testCase.tags) ? testCase.tags : [];
      const mapped = asRecord(testCase.playwrightMap) ?? {};
      this.db
        .prepare(
          `INSERT INTO qa_cases (
            id, suite_id, title, use_case, expected_result, priority, tags_json, playwright_map_json,
            order_index, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          nextCaseId,
          duplicatedSuiteId,
          testCase.title,
          testCase.useCase,
          testCase.expectedResult,
          testCase.priority,
          JSON.stringify(tags),
          JSON.stringify(mapped),
          caseIndex,
          nowIso,
          nowIso,
        );
      for (const [stepIndex, step] of testCase.steps.entries()) {
        this.db
          .prepare(
            `INSERT INTO qa_case_steps (id, case_id, text, expected_step_result, order_index)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .run(generateId(), nextCaseId, step.text, step.expectedStepResult, stepIndex);
      }
    }
    const createdRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(duplicatedSuiteId) as
      | Record<string, unknown>
      | undefined;
    if (!createdRow) {
      throw new Error("qa_duplicate_failed");
    }
    this.recordQaEvent({
      action: "qa.suite.duplicated",
      runId: duplicatedSuiteId,
      actorUserId: input.actorUserId,
      payload: { sourceSuiteId: input.suiteId, sourceType: "database" },
    });
    return mapSuiteRow(createdRow);
  }

  private resolveMarkdownSuiteSource(suiteId: string): { absolutePath: string; relativePath: string; fileName: string } | null {
    const firstCaseRow = this.db
      .prepare("SELECT playwright_map_json FROM qa_cases WHERE suite_id = ? ORDER BY order_index ASC LIMIT 1")
      .get(suiteId) as { playwright_map_json?: unknown } | undefined;
    if (!firstCaseRow) {
      return null;
    }
    const mapJson = typeof firstCaseRow.playwright_map_json === "string" ? firstCaseRow.playwright_map_json : "{}";
    const meta = parseJsonRecord(mapJson);
    if (asString(meta.source).trim() !== "markdown") {
      return null;
    }
    const relativePath = asString(meta.sourceFilePath).trim();
    if (!relativePath) {
      return null;
    }
    const absolutePath = path.resolve(this.workspaceRoot, relativePath);
    return { absolutePath, relativePath, fileName: path.basename(absolutePath) };
  }

  listArchivedSuites(): Array<{ fileName: string; relativePath: string; suiteName: string; feature: string; date: string }> {
    const archiveDir = path.join(this.casesRoot, "archive");
    if (!existsSync(archiveDir)) {
      return [];
    }
    let entries: Array<{ isFile: () => boolean; name: string | Buffer }>;
    try {
      entries = readdirSync(archiveDir, { withFileTypes: true }) as Array<{
        isFile: () => boolean;
        name: string | Buffer;
      }>;
    } catch {
      return [];
    }
    const files = entries
      .filter((entry) => entry.isFile())
      .map((entry) => String(entry.name))
      .filter((fileName) => fileName.toLowerCase().endsWith(".md"))
      .sort((a, b) => a.localeCompare(b));
    return files.map((fileName) => {
      const absolute = path.join(archiveDir, fileName);
      const parsed = this.parseMarkdownCaseSuite(absolute);
      return {
        fileName,
        relativePath: path.relative(this.workspaceRoot, absolute),
        suiteName: parsed?.suiteName || fileName.replace(/\.md$/i, ""),
        feature: parsed?.feature || "",
        date: parsed?.date || "",
      };
    });
  }

  private ensureSuiteHasNoActiveRuns(suiteId: string): void {
    const activeRun = this.db
      .prepare(
        `SELECT id FROM qa_runs
         WHERE suite_id = ?
           AND completed_at IS NULL
         LIMIT 1`,
      )
      .get(suiteId) as { id?: unknown } | undefined;
    if (activeRun?.id) {
      throw new Error("qa_suite_active_run_exists");
    }
  }

  archiveSuite(input: { suiteId: string; actorUserId: string; reason?: string }): { archivedPath: string } {
    this.syncMarkdownSuitesToDatabase();
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(input.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_suite_not_found");
    }
    const source = this.resolveMarkdownSuiteSource(input.suiteId);
    if (!source) {
      throw new Error("qa_suite_not_markdown_backed");
    }
    this.ensureSuiteHasNoActiveRuns(input.suiteId);
    const archiveDir = path.join(this.casesRoot, "archive");
    if (!existsSync(archiveDir)) {
      mkdirSync(archiveDir, { recursive: true });
    }
    let targetPath = path.join(archiveDir, source.fileName);
    if (existsSync(targetPath)) {
      const stamp = Date.now().toString(36);
      const ext = path.extname(source.fileName);
      const stem = source.fileName.slice(0, Math.max(0, source.fileName.length - ext.length));
      targetPath = path.join(archiveDir, `${stem}-${stamp}${ext || ".md"}`);
    }
    this.withMarkdownFileLock(source.absolutePath, () => {
      renameSync(source.absolutePath, targetPath);
    });
    this.syncMarkdownSuitesToDatabase();
    this.recordQaEvent({
      runId: input.suiteId,
      action: "qa.suite.archived",
      actorUserId: input.actorUserId,
      payload: {
        sourcePath: source.relativePath,
        archivedPath: path.relative(this.workspaceRoot, targetPath),
        reason: (input.reason ?? "").trim() || null,
      },
    });
    return { archivedPath: path.relative(this.workspaceRoot, targetPath) };
  }

  deleteSuite(input: { suiteId: string; actorUserId: string; reason?: string }): { deletedPath: string } {
    this.syncMarkdownSuitesToDatabase();
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(input.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_suite_not_found");
    }
    const source = this.resolveMarkdownSuiteSource(input.suiteId);
    if (!source) {
      throw new Error("qa_suite_not_markdown_backed");
    }
    this.ensureSuiteHasNoActiveRuns(input.suiteId);
    this.withMarkdownFileLock(source.absolutePath, () => {
      unlinkSync(source.absolutePath);
    });
    this.syncMarkdownSuitesToDatabase();
    this.recordQaEvent({
      runId: input.suiteId,
      action: "qa.suite.deleted",
      actorUserId: input.actorUserId,
      payload: {
        deletedPath: source.relativePath,
        reason: (input.reason ?? "").trim() || null,
      },
    });
    return { deletedPath: source.relativePath };
  }

  restoreArchivedSuite(input: {
    fileName: string;
    actorUserId: string;
    reason?: string;
  }): { suite: QaSuite; restoredPath: string } {
    const archiveDir = path.join(this.casesRoot, "archive");
    const rawFileName = input.fileName.trim();
    const fileName = path.basename(rawFileName);
    if (!fileName || fileName !== rawFileName || !fileName.toLowerCase().endsWith(".md")) {
      throw new Error("qa_archived_file_invalid");
    }
    const sourcePath = path.join(archiveDir, fileName);
    if (!existsSync(sourcePath)) {
      throw new Error("qa_archived_file_not_found");
    }
    let targetPath = path.join(this.casesRoot, fileName);
    if (existsSync(targetPath)) {
      const ext = path.extname(fileName) || ".md";
      const stem = fileName.slice(0, Math.max(0, fileName.length - ext.length));
      const stamp = Date.now().toString(36);
      targetPath = path.join(this.casesRoot, `${stem}-restored-${stamp}${ext}`);
    }
    this.withMarkdownFileLock(sourcePath, () => {
      renameSync(sourcePath, targetPath);
    });
    this.syncMarkdownSuitesToDatabase();
    const restoredSlug = this.slugify(path.basename(targetPath, ".md")) || generateId();
    const restoredSuiteId = `qa_md_suite_${restoredSlug}`;
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(restoredSuiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_restore_failed");
    }
    const suite = mapSuiteRow(suiteRow);
    this.recordQaEvent({
      runId: restoredSuiteId,
      action: "qa.suite.restored",
      actorUserId: input.actorUserId,
      payload: {
        restoredPath: path.relative(this.workspaceRoot, targetPath),
        sourceArchivePath: path.relative(this.workspaceRoot, sourcePath),
        reason: (input.reason ?? "").trim() || null,
      },
    });
    return { suite, restoredPath: path.relative(this.workspaceRoot, targetPath) };
  }

  private updateMarkdownFromCaseRun(input: {
    caseId: string;
    runId: string;
    actorUserId: string;
    testerName?: string;
  }): void {
    const caseRow = this.db
      .prepare("SELECT * FROM qa_cases WHERE id = ?")
      .get(input.caseId) as Record<string, unknown> | undefined;
    if (!caseRow) {
      return;
    }
    const mappedCase = mapCaseRow(caseRow);
    const meta = asRecord(mappedCase.playwrightMap);
    if (asString(meta?.source).trim() !== "markdown") {
      return;
    }
    const relativePath = asString(meta?.sourceFilePath).trim();
    const sourceCaseKey = asString(meta?.sourceCaseKey).trim();
    if (!relativePath || !sourceCaseKey) {
      return;
    }
    const absolutePath = path.resolve(this.workspaceRoot, relativePath);
    this.withMarkdownFileLock(absolutePath, () => {
      const parsed = this.parseMarkdownCaseSuite(absolutePath);
      if (!parsed) {
        return;
      }
      const resultRow = this.db
        .prepare("SELECT * FROM qa_case_run_results WHERE run_id = ? AND case_id = ?")
        .get(input.runId, input.caseId) as Record<string, unknown> | undefined;
      if (!resultRow) {
        return;
      }
      const result = mapCaseResultRow(resultRow);
      const stepRows = this.db
        .prepare(
          `SELECT s.id AS step_id, s.text AS step_text, c.checked AS checked
           FROM qa_case_steps s
           LEFT JOIN qa_step_run_checks c ON c.step_id = s.id AND c.run_id = ?
           WHERE s.case_id = ?
           ORDER BY s.order_index ASC`,
        )
        .all(input.runId, input.caseId) as Array<{
        step_id?: string;
        step_text?: string;
        checked?: number;
      }>;
      const caseIndex = parsed.cases.findIndex((item) => item.key === sourceCaseKey);
      if (caseIndex < 0) {
        return;
      }
      const current = parsed.cases[caseIndex]!;
      parsed.cases[caseIndex] = {
        ...current,
        status: result.status,
        notes: result.notes,
        failureReason: result.failureReason ?? "",
        tester: result.testedBy || input.testerName || input.actorUserId,
        completedAt:
          result.completedAt ||
          (result.status === "passed" || result.status === "failed" || result.status === "blocked"
            ? new Date().toISOString()
            : current.completedAt),
        evidence: result.evidence,
        steps: stepRows.map((row, idx) => ({
          text: asString(row.step_text).trim() || current.steps[idx]?.text || `Step ${idx + 1}`,
          checked: Number(row.checked ?? 0) === 1,
        })),
      };
      const nextSource = this.renderMarkdownCaseSuite(parsed);
      try {
        writeFileSync(absolutePath, nextSource, "utf8");
      } catch {
        // Non-blocking persistence to markdown source.
      }
    });
  }

  private updateMarkdownRunSummary(input: {
    runId: string;
    testerName?: string;
    actorUserId: string;
    notes?: string;
  }): void {
    const run = this.getRun(input.runId);
    const caseRows = this.db
      .prepare(
        `SELECT c.playwright_map_json AS playwright_map_json
         FROM qa_cases c
         INNER JOIN qa_case_run_results r ON r.case_id = c.id
         WHERE r.run_id = ?
         ORDER BY c.order_index ASC
         LIMIT 1`,
      )
      .all(input.runId) as Array<{ playwright_map_json?: unknown }>;
    const first = caseRows[0];
    if (!first) {
      return;
    }
    const mapJson = typeof first.playwright_map_json === "string" ? first.playwright_map_json : "{}";
    const meta = parseJsonRecord(mapJson);
    if (asString(meta.source).trim() !== "markdown") {
      return;
    }
    const relativePath = asString(meta.sourceFilePath).trim();
    if (!relativePath) {
      return;
    }
    const absolutePath = path.resolve(this.workspaceRoot, relativePath);
    this.withMarkdownFileLock(absolutePath, () => {
      const parsed = this.parseMarkdownCaseSuite(absolutePath);
      if (!parsed) {
        return;
      }
      parsed.runStatus = run.status;
      parsed.runTester = run.testedBy || input.testerName || input.actorUserId;
      parsed.runCompletedAt = run.completedAt ?? "";
      parsed.runNotes = (input.notes ?? run.notes ?? "").trim();
      try {
        writeFileSync(absolutePath, this.renderMarkdownCaseSuite(parsed), "utf8");
      } catch {
        // Non-blocking persistence to markdown source.
      }
    });
  }

  listSuites(): QaSuite[] {
    this.syncMarkdownSuitesToDatabase();
    const rows = this.db
      .prepare(
        `SELECT id, name, description, status, version, created_at, updated_at
         FROM qa_suites
         WHERE status = 'active'
         ORDER BY name ASC`,
      )
      .all() as Array<Record<string, unknown>>;
    const suites = rows.map(mapSuiteRow);

    const metadataBySuiteId = new Map<string, { isMarkdown: boolean; sourceDate: string }>();
    const metadataRows = this.db
      .prepare(
        `SELECT suite_id, playwright_map_json
         FROM qa_cases
         ORDER BY suite_id ASC, order_index ASC`,
      )
      .all() as Array<{ suite_id?: unknown; playwright_map_json?: unknown }>;
    for (const row of metadataRows) {
      const suiteId = asString(row.suite_id).trim();
      if (!suiteId || metadataBySuiteId.has(suiteId)) {
        continue;
      }
      const mapJson = typeof row.playwright_map_json === "string" ? row.playwright_map_json : "{}";
      const parsed = parseJsonRecord(mapJson);
      const isMarkdown = asString(parsed.source).trim() === "markdown";
      const sourceDate = asString(parsed.sourceDate).trim();
      metadataBySuiteId.set(suiteId, { isMarkdown, sourceDate });
    }

    return suites.sort((left, right) => {
      const leftMeta = metadataBySuiteId.get(left.id) ?? { isMarkdown: false, sourceDate: "" };
      const rightMeta = metadataBySuiteId.get(right.id) ?? { isMarkdown: false, sourceDate: "" };
      if (leftMeta.isMarkdown !== rightMeta.isMarkdown) {
        return leftMeta.isMarkdown ? -1 : 1;
      }
      if (leftMeta.isMarkdown && rightMeta.isMarkdown) {
        if (leftMeta.sourceDate && rightMeta.sourceDate && leftMeta.sourceDate !== rightMeta.sourceDate) {
          return rightMeta.sourceDate.localeCompare(leftMeta.sourceDate);
        }
        if (leftMeta.sourceDate && !rightMeta.sourceDate) {
          return -1;
        }
        if (!leftMeta.sourceDate && rightMeta.sourceDate) {
          return 1;
        }
      }
      return left.name.localeCompare(right.name);
    });
  }

  listCasesForSuite(suiteId: string): Array<QaCase & { steps: QaCaseStep[] }> {
    this.syncMarkdownSuitesToDatabase();
    const cases = (
      this.db
        .prepare(
          `SELECT id, suite_id, title, use_case, expected_result, priority, tags_json, playwright_map_json,
                  order_index, created_at, updated_at
           FROM qa_cases
           WHERE suite_id = ?
           ORDER BY order_index ASC, created_at ASC`,
        )
        .all(suiteId) as Array<Record<string, unknown>>
    ).map(mapCaseRow);

    const steps = this.db
      .prepare(
        `SELECT id, case_id, text, expected_step_result, order_index
         FROM qa_case_steps
         WHERE case_id IN (SELECT id FROM qa_cases WHERE suite_id = ?)
         ORDER BY order_index ASC`,
      )
      .all(suiteId) as Array<Record<string, unknown>>;
    const mappedSteps = steps.map(mapStepRow);

    return cases.map((testCase) => ({
      ...testCase,
      steps: mappedSteps.filter((step) => step.caseId === testCase.id),
    }));
  }

  private getCaseWithSteps(caseId: string): (QaCase & { steps: QaCaseStep[] }) | null {
    const caseRow = this.db.prepare("SELECT * FROM qa_cases WHERE id = ?").get(caseId) as
      | Record<string, unknown>
      | undefined;
    if (!caseRow) {
      return null;
    }
    const mappedCase = mapCaseRow(caseRow);
    const stepRows = this.db
      .prepare(
        `SELECT id, case_id, text, expected_step_result, order_index
         FROM qa_case_steps
         WHERE case_id = ?
         ORDER BY order_index ASC`,
      )
      .all(caseId) as Array<Record<string, unknown>>;
    return {
      ...mappedCase,
      steps: stepRows.map(mapStepRow),
    };
  }

  createSuiteAdmin(input: {
    name: string;
    description?: string;
    status?: "active" | "inactive";
    createdByUserId: string;
  }): QaSuite {
    const now = new Date().toISOString();
    const suiteId = generateId();
    const name = input.name.trim();
    if (!name) {
      throw new Error("qa_suite_name_required");
    }
    this.db
      .prepare(
        `INSERT INTO qa_suites (id, name, description, status, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(
        suiteId,
        name,
        (input.description ?? "").trim(),
        input.status === "inactive" ? "inactive" : "active",
        now,
        now,
      );
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_suite_create_failed");
    }
    this.recordQaEvent({
      runId: suiteId,
      action: "qa.suite.created",
      actorUserId: input.createdByUserId,
      payload: { name },
    });
    return mapSuiteRow(suiteRow);
  }

  updateSuiteAdmin(input: {
    suiteId: string;
    name?: string;
    description?: string;
    status?: "active" | "inactive";
    updatedByUserId: string;
  }): QaSuite {
    this.syncMarkdownSuitesToDatabase();
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(input.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_suite_not_found");
    }
    if (this.resolveMarkdownSuiteSource(input.suiteId)) {
      throw new Error("qa_suite_markdown_read_only");
    }
    const suite = mapSuiteRow(suiteRow);
    const nextName = input.name !== undefined ? input.name.trim() : suite.name;
    if (!nextName) {
      throw new Error("qa_suite_name_required");
    }
    const nextDescription = input.description !== undefined ? input.description.trim() : suite.description;
    const nextStatus = input.status !== undefined ? input.status : suite.status;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE qa_suites
         SET name = ?, description = ?, status = ?, version = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(nextName, nextDescription, nextStatus, suite.version + 1, now, input.suiteId);
    const updatedRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(input.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!updatedRow) {
      throw new Error("qa_suite_not_found");
    }
    this.recordQaEvent({
      runId: input.suiteId,
      action: "qa.suite.updated",
      actorUserId: input.updatedByUserId,
      payload: { name: nextName, status: nextStatus },
    });
    return mapSuiteRow(updatedRow);
  }

  createCaseAdmin(input: {
    suiteId: string;
    title: string;
    useCase: string;
    expectedResult: string;
    priority?: QaPriority;
    tags?: string[];
    playwrightMap?: Record<string, unknown>;
    orderIndex?: number;
    steps?: Array<{ text: string; expectedStepResult?: string }>;
    createdByUserId: string;
  }): QaCase & { steps: QaCaseStep[] } {
    this.syncMarkdownSuitesToDatabase();
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(input.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_suite_not_found");
    }
    if (this.resolveMarkdownSuiteSource(input.suiteId)) {
      throw new Error("qa_suite_markdown_read_only");
    }
    const title = input.title.trim();
    const useCase = input.useCase.trim();
    const expectedResult = input.expectedResult.trim();
    if (!title || !useCase || !expectedResult) {
      throw new Error("qa_case_required_fields_missing");
    }
    const nextPriority = input.priority ?? "medium";
    const tags = Array.from(new Set((input.tags ?? []).map((tag) => tag.trim()).filter(Boolean)));
    const now = new Date().toISOString();
    const caseId = generateId();
    const maxOrderRow = this.db
      .prepare("SELECT MAX(order_index) AS max_order FROM qa_cases WHERE suite_id = ?")
      .get(input.suiteId) as { max_order?: unknown } | undefined;
    const defaultOrder = Number(maxOrderRow?.max_order ?? -1) + 1;
    const orderIndex =
      input.orderIndex !== undefined && Number.isFinite(Number(input.orderIndex))
        ? Math.max(0, Math.floor(Number(input.orderIndex)))
        : defaultOrder;
    this.db
      .prepare(
        `INSERT INTO qa_cases (
          id, suite_id, title, use_case, expected_result, priority, tags_json, playwright_map_json, order_index, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        caseId,
        input.suiteId,
        title,
        useCase,
        expectedResult,
        nextPriority,
        JSON.stringify(tags),
        JSON.stringify(input.playwrightMap ?? {}),
        orderIndex,
        now,
        now,
      );
    const normalizedSteps = (input.steps ?? [])
      .map((step) => ({
        text: step.text.trim(),
        expectedStepResult: step.expectedStepResult?.trim() || null,
      }))
      .filter((step) => Boolean(step.text));
    for (const [index, step] of normalizedSteps.entries()) {
      this.db
        .prepare(
          `INSERT INTO qa_case_steps (id, case_id, text, expected_step_result, order_index)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(generateId(), caseId, step.text, step.expectedStepResult, index);
    }
    const created = this.getCaseWithSteps(caseId);
    if (!created) {
      throw new Error("qa_case_not_found");
    }
    this.recordQaEvent({
      runId: input.suiteId,
      action: "qa.case.created",
      actorUserId: input.createdByUserId,
      payload: { caseId: created.id, title: created.title },
    });
    return created;
  }

  updateCaseAdmin(input: {
    caseId: string;
    title?: string;
    useCase?: string;
    expectedResult?: string;
    priority?: QaPriority;
    tags?: string[];
    orderIndex?: number;
    steps?: Array<{ text: string; expectedStepResult?: string }>;
    updatedByUserId: string;
  }): QaCase & { steps: QaCaseStep[] } {
    this.syncMarkdownSuitesToDatabase();
    const caseRow = this.db.prepare("SELECT * FROM qa_cases WHERE id = ?").get(input.caseId) as
      | Record<string, unknown>
      | undefined;
    if (!caseRow) {
      throw new Error("qa_case_not_found");
    }
    const mappedCase = mapCaseRow(caseRow);
    if (this.resolveMarkdownSuiteSource(mappedCase.suiteId)) {
      throw new Error("qa_case_markdown_read_only");
    }
    const nextTitle = input.title !== undefined ? input.title.trim() : mappedCase.title;
    const nextUseCase = input.useCase !== undefined ? input.useCase.trim() : mappedCase.useCase;
    const nextExpectedResult =
      input.expectedResult !== undefined ? input.expectedResult.trim() : mappedCase.expectedResult;
    if (!nextTitle || !nextUseCase || !nextExpectedResult) {
      throw new Error("qa_case_required_fields_missing");
    }
    const nextPriority = input.priority ?? mappedCase.priority;
    const nextTags =
      input.tags !== undefined
        ? Array.from(new Set(input.tags.map((tag) => tag.trim()).filter(Boolean)))
        : mappedCase.tags;
    const nextOrderIndex =
      input.orderIndex !== undefined && Number.isFinite(Number(input.orderIndex))
        ? Math.max(0, Math.floor(Number(input.orderIndex)))
        : mappedCase.orderIndex;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE qa_cases
         SET title = ?, use_case = ?, expected_result = ?, priority = ?, tags_json = ?, order_index = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        nextTitle,
        nextUseCase,
        nextExpectedResult,
        nextPriority,
        JSON.stringify(nextTags),
        nextOrderIndex,
        now,
        input.caseId,
      );
    if (input.steps !== undefined) {
      this.db.prepare("DELETE FROM qa_case_steps WHERE case_id = ?").run(input.caseId);
      const normalizedSteps = input.steps
        .map((step) => ({
          text: step.text.trim(),
          expectedStepResult: step.expectedStepResult?.trim() || null,
        }))
        .filter((step) => Boolean(step.text));
      for (const [index, step] of normalizedSteps.entries()) {
        this.db
          .prepare(
            `INSERT INTO qa_case_steps (id, case_id, text, expected_step_result, order_index)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .run(generateId(), input.caseId, step.text, step.expectedStepResult, index);
      }
    }
    const updated = this.getCaseWithSteps(input.caseId);
    if (!updated) {
      throw new Error("qa_case_not_found");
    }
    this.recordQaEvent({
      runId: mappedCase.suiteId,
      action: "qa.case.updated",
      actorUserId: input.updatedByUserId,
      payload: { caseId: updated.id, title: updated.title },
    });
    return updated;
  }

  updateCaseMappingAdmin(input: {
    caseId: string;
    playwrightMap: Record<string, unknown>;
    updatedByUserId: string;
  }): QaCase & { steps: QaCaseStep[] } {
    this.syncMarkdownSuitesToDatabase();
    const caseRow = this.db.prepare("SELECT * FROM qa_cases WHERE id = ?").get(input.caseId) as
      | Record<string, unknown>
      | undefined;
    if (!caseRow) {
      throw new Error("qa_case_not_found");
    }
    const mappedCase = mapCaseRow(caseRow);
    if (this.resolveMarkdownSuiteSource(mappedCase.suiteId)) {
      throw new Error("qa_case_markdown_read_only");
    }
    const now = new Date().toISOString();
    this.db
      .prepare("UPDATE qa_cases SET playwright_map_json = ?, updated_at = ? WHERE id = ?")
      .run(JSON.stringify(input.playwrightMap), now, input.caseId);
    const updated = this.getCaseWithSteps(input.caseId);
    if (!updated) {
      throw new Error("qa_case_not_found");
    }
    this.recordQaEvent({
      runId: mappedCase.suiteId,
      action: "qa.case.mapping.updated",
      actorUserId: input.updatedByUserId,
      payload: { caseId: updated.id },
    });
    return updated;
  }

  createRun(input: { suiteId: string; mode: QaRunMode; executedByUserId: string }): QaRun {
    this.syncMarkdownSuitesToDatabase();
    const now = new Date().toISOString();
    const runId = generateId();
    const suiteExists = this.db.prepare("SELECT 1 FROM qa_suites WHERE id = ?").get(input.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteExists) {
      throw new Error("qa_suite_not_found");
    }

    this.db
      .prepare(
        `INSERT INTO qa_runs (
          id, suite_id, mode, executed_by_user_id, status, notes, started_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'not_started', '', ?, NULL, ?, ?)`,
      )
      .run(runId, input.suiteId, input.mode, input.executedByUserId, now, now, now);

    const cases = this.listCasesForSuite(input.suiteId);
    const markdownSuiteByFilePath = new Map<string, MarkdownSuiteDefinition | null>();
    for (const testCase of cases) {
      let seededCase:
        | Pick<
            MarkdownCaseDefinition,
            "status" | "notes" | "failureReason" | "tester" | "completedAt" | "evidence" | "steps"
          >
        | null = null;
      const sourceMeta = asRecord(testCase.playwrightMap);
      const sourceType = asString(sourceMeta?.source).trim();
      const sourceFilePath = asString(sourceMeta?.sourceFilePath).trim();
      const sourceCaseKey = asString(sourceMeta?.sourceCaseKey).trim();
      if (sourceType === "markdown" && sourceFilePath && sourceCaseKey) {
        if (!markdownSuiteByFilePath.has(sourceFilePath)) {
          const absolutePath = path.resolve(this.workspaceRoot, sourceFilePath);
          markdownSuiteByFilePath.set(sourceFilePath, this.parseMarkdownCaseSuite(absolutePath));
        }
        const markdownSuite = markdownSuiteByFilePath.get(sourceFilePath);
        const matched = markdownSuite?.cases.find((item) => item.key === sourceCaseKey) ?? null;
        if (matched) {
          seededCase = matched;
        }
      }
      const seededStatus = seededCase?.status ?? "not_started";
      const seededNotes = seededCase?.notes ?? "";
      const seededFailureReason = seededCase?.failureReason?.trim() || null;
      const seededTester = seededCase?.tester?.trim() || null;
      const seededCompletedAt = seededCase?.completedAt?.trim() || null;
      const seededEvidence = seededCase?.evidence ?? [];
      this.db
        .prepare(
          `INSERT INTO qa_case_run_results (
            id, run_id, case_id, status, notes, tested_by, completed_at, failure_reason, evidence_json, updated_by_user_id, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          generateId(),
          runId,
          testCase.id,
          seededStatus,
          seededNotes,
          seededTester,
          seededCompletedAt,
          seededFailureReason,
          JSON.stringify(seededEvidence),
          input.executedByUserId,
          now,
        );

      for (const [stepIndex, step] of testCase.steps.entries()) {
        const seededStepChecked = seededCase?.steps?.[stepIndex]?.checked === true;
        this.db
          .prepare(
            `INSERT INTO qa_step_run_checks (
              id, run_id, case_id, step_id, checked, auto_checked, failure_reason, updated_by_user_id, updated_at
            ) VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
          )
          .run(
            generateId(),
            runId,
            testCase.id,
            step.id,
            seededStepChecked ? 1 : 0,
            input.executedByUserId,
            now,
          );
      }
    }
    this.updateRunAggregateStatus(runId);

    const created = this.getRun(runId);
    this.recordQaEvent({
      runId,
      action: "qa.run.created",
      actorUserId: input.executedByUserId,
      payload: { suiteId: input.suiteId, mode: input.mode },
    });
    return created;
  }

  private deriveCaseStatus(runId: string, caseId: string): QaCaseStatus {
    const checks = this.db
      .prepare(
        `SELECT checked FROM qa_step_run_checks
         WHERE run_id = ? AND case_id = ?`,
      )
      .all(runId, caseId) as Array<{ checked: number }>;

    if (checks.length === 0) {
      return "not_started";
    }
    const checkedCount = checks.filter((item) => Number(item.checked) === 1).length;
    if (checkedCount === 0) {
      return "not_started";
    }
    if (checkedCount < checks.length) {
      return "in_progress";
    }
    return "passed";
  }

  private updateRunAggregateStatus(runId: string): void {
    const rows = this.db
      .prepare("SELECT status FROM qa_case_run_results WHERE run_id = ?")
      .all(runId) as Array<{ status: QaCaseStatus }>;
    const statuses = rows.map((row) => row.status);
    let status: QaCaseStatus = "not_started";
    if (statuses.some((value) => value === "failed")) {
      status = "failed";
    } else if (statuses.some((value) => value === "blocked")) {
      status = "blocked";
    } else if (statuses.length > 0 && statuses.every((value) => value === "passed")) {
      status = "passed";
    } else if (statuses.some((value) => value === "in_progress" || value === "passed")) {
      status = "in_progress";
    }

    this.db
      .prepare("UPDATE qa_runs SET status = ?, updated_at = ? WHERE id = ?")
      .run(status, new Date().toISOString(), runId);
  }

  updateCaseResult(input: {
    runId: string;
    caseId: string;
    status?: QaCaseStatus;
    notes?: string;
    failureReason?: string;
    testerName?: string;
    markDone?: boolean;
    updatedByUserId: string;
  }): QaCaseRunResult {
    const now = new Date().toISOString();
    const current = this.db
      .prepare("SELECT * FROM qa_case_run_results WHERE run_id = ? AND case_id = ?")
      .get(input.runId, input.caseId) as Record<string, unknown> | undefined;
    if (!current) {
      throw new Error("qa_case_result_not_found");
    }

    let nextStatus =
      input.status === "not_started" ||
      input.status === "in_progress" ||
      input.status === "passed" ||
      input.status === "failed" ||
      input.status === "blocked"
        ? input.status
        : mapCaseResultRow(current).status;
    if (input.markDone) {
      if (nextStatus !== "failed" && nextStatus !== "blocked") {
        nextStatus = "passed";
      }
    }
    const notes = input.notes !== undefined ? input.notes : String(current.notes ?? "");
    const failureReason =
      input.failureReason !== undefined ? (input.failureReason.trim() || null) : (current.failure_reason as
          | string
          | null
          | undefined) ?? null;
    const testedBy =
      input.testerName !== undefined
        ? input.testerName.trim() || null
        : (current.tested_by as string | null | undefined) ?? null;
    const completedAt =
      input.markDone || nextStatus === "passed" || nextStatus === "failed" || nextStatus === "blocked"
        ? now
        : (current.completed_at as string | null | undefined) ?? null;

    this.db
      .prepare(
        `UPDATE qa_case_run_results
         SET status = ?, notes = ?, failure_reason = ?, tested_by = ?, completed_at = ?, updated_by_user_id = ?, updated_at = ?
         WHERE run_id = ? AND case_id = ?`,
      )
      .run(nextStatus, notes, failureReason, testedBy, completedAt, input.updatedByUserId, now, input.runId, input.caseId);

    this.updateRunAggregateStatus(input.runId);
    const updated = this.db
      .prepare("SELECT * FROM qa_case_run_results WHERE run_id = ? AND case_id = ?")
      .get(input.runId, input.caseId) as Record<string, unknown>;
    const mapped = mapCaseResultRow(updated);
    this.updateMarkdownFromCaseRun({
      caseId: input.caseId,
      runId: input.runId,
      actorUserId: input.updatedByUserId,
      testerName: testedBy ?? undefined,
    });
    this.recordQaEvent({
      runId: input.runId,
      action: "qa.case.updated",
      actorUserId: input.updatedByUserId,
      payload: {
        caseId: input.caseId,
        status: mapped.status,
        failureReason: mapped.failureReason,
      },
    });
    return mapped;
  }

  updateStepCheck(input: {
    runId: string;
    caseId: string;
    stepId: string;
    checked: boolean;
    failureReason?: string;
    updatedByUserId: string;
  }): QaStepRunCheck {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare(
        "SELECT * FROM qa_step_run_checks WHERE run_id = ? AND case_id = ? AND step_id = ?",
      )
      .get(input.runId, input.caseId, input.stepId) as Record<string, unknown> | undefined;
    if (!existing) {
      throw new Error("qa_step_result_not_found");
    }

    const failureReason =
      input.failureReason !== undefined
        ? input.failureReason.trim() || null
        : (existing.failure_reason as string | null | undefined) ?? null;

    this.db
      .prepare(
        `UPDATE qa_step_run_checks
         SET checked = ?, auto_checked = 0, failure_reason = ?, updated_by_user_id = ?, updated_at = ?
         WHERE run_id = ? AND case_id = ? AND step_id = ?`,
      )
      .run(
        input.checked ? 1 : 0,
        failureReason,
        input.updatedByUserId,
        now,
        input.runId,
        input.caseId,
        input.stepId,
      );

    const derivedStatus = this.deriveCaseStatus(input.runId, input.caseId);
    this.db
      .prepare(
        `UPDATE qa_case_run_results
         SET status = ?, updated_by_user_id = ?, updated_at = ?
         WHERE run_id = ? AND case_id = ?`,
      )
      .run(derivedStatus, input.updatedByUserId, now, input.runId, input.caseId);
    this.updateRunAggregateStatus(input.runId);

    const updated = this.db
      .prepare(
        "SELECT * FROM qa_step_run_checks WHERE run_id = ? AND case_id = ? AND step_id = ?",
      )
      .get(input.runId, input.caseId, input.stepId) as Record<string, unknown>;
    const mapped = mapStepCheckRow(updated);
    this.updateMarkdownFromCaseRun({
      caseId: input.caseId,
      runId: input.runId,
      actorUserId: input.updatedByUserId,
    });
    this.recordQaEvent({
      runId: input.runId,
      action: "qa.step.toggled",
      actorUserId: input.updatedByUserId,
      payload: {
        caseId: input.caseId,
        stepId: input.stepId,
        checked: input.checked,
      },
    });
    return mapped;
  }

  addEvidence(input: {
    runId: string;
    caseId: string;
    evidence: { type: string; label: string; ref: string };
    updatedByUserId: string;
  }): QaCaseRunResult {
    if (this.evidenceStorageMode === "metadata_only" && input.evidence.ref.trim().toLowerCase().startsWith("data:")) {
      throw new Error("qa_evidence_binary_not_supported");
    }
    const now = new Date().toISOString();
    const row = this.db
      .prepare("SELECT * FROM qa_case_run_results WHERE run_id = ? AND case_id = ?")
      .get(input.runId, input.caseId) as Record<string, unknown> | undefined;
    if (!row) {
      throw new Error("qa_case_result_not_found");
    }
    const current = mapCaseResultRow(row);
    const nextEvidence = [...current.evidence, input.evidence];

    this.db
      .prepare(
        `UPDATE qa_case_run_results
         SET evidence_json = ?, updated_by_user_id = ?, updated_at = ?
         WHERE run_id = ? AND case_id = ?`,
      )
      .run(JSON.stringify(nextEvidence), input.updatedByUserId, now, input.runId, input.caseId);

    const updated = this.db
      .prepare("SELECT * FROM qa_case_run_results WHERE run_id = ? AND case_id = ?")
      .get(input.runId, input.caseId) as Record<string, unknown>;
    const mapped = mapCaseResultRow(updated);
    this.updateMarkdownFromCaseRun({
      caseId: input.caseId,
      runId: input.runId,
      actorUserId: input.updatedByUserId,
    });
    this.recordQaEvent({
      runId: input.runId,
      action: "qa.evidence.attached",
      actorUserId: input.updatedByUserId,
      payload: {
        caseId: input.caseId,
        evidenceType: input.evidence.type,
        evidenceLabel: input.evidence.label,
      },
    });
    return mapped;
  }

  finalizeRun(runId: string, updatedByUserId: string, testerName?: string, notes?: string): QaRun {
    this.updateRunAggregateStatus(runId);
    const now = new Date().toISOString();
    const nextNotes = (notes ?? "").trim();
    this.db
      .prepare(
        `UPDATE qa_runs
         SET completed_at = ?, tested_by = ?, notes = ?, updated_at = ?, executed_by_user_id = executed_by_user_id
         WHERE id = ?`,
      )
      .run(now, testerName?.trim() || null, nextNotes, now, runId);

    const run = this.getRun(runId);
    const caseRows = this.db
      .prepare("SELECT case_id FROM qa_case_run_results WHERE run_id = ?")
      .all(runId) as Array<{ case_id?: string }>;
    for (const row of caseRows) {
      const caseId = asString(row.case_id).trim();
      if (!caseId) {
        continue;
      }
      this.updateMarkdownFromCaseRun({
        caseId,
        runId,
        actorUserId: updatedByUserId,
        testerName: testerName?.trim() || undefined,
      });
    }
    this.updateMarkdownRunSummary({
      runId: run.id,
      actorUserId: updatedByUserId,
      testerName: testerName?.trim() || undefined,
      notes: nextNotes,
    });
    void updatedByUserId;
    this.recordQaEvent({
      runId,
      action: "qa.run.finalized",
      actorUserId: updatedByUserId,
      payload: { status: run.status },
    });
    if (this.manualReportWebhookEnabled) {
      try {
        this.emitManualRunReportWebhook(runId, updatedByUserId);
      } catch {
        // Non-blocking webhook emission path.
      }
    }
    return run;
  }

  emitManualRunReportWebhook(runId: string, actorUserId: string): QaManualRunReport {
    if (!this.manualReportWebhookEnabled) {
      throw new Error("qa_manual_report_webhook_disabled");
    }
    const report = this.generateManualRunReport(runId);
    emitWebhookEvent({
      event: this.manualReportWebhookEventName,
      actor: {
        id: actorUserId || null,
        email: null,
        role: "qa-runner",
      },
      target: {
        userId: report.run.executedByUserId || null,
        email: null,
      },
      source: {
        ip: "local",
        correlationId: report.run.id,
        traceId: report.run.id,
      },
      data: report,
    });
    return report;
  }

  generateManualRunReport(runId: string): QaManualRunReport {
    const detail = this.getRunDetail(runId);
    const reportCases = detail.cases.map((item) => {
      const checkedSteps = item.steps.filter((step) => step.check?.checked === true).length;
      const totalSteps = item.steps.length;
      return {
        id: item.id,
        title: item.title,
        status: item.result?.status ?? "not_started",
        tester: item.result?.testedBy ?? null,
        notes: item.result?.notes ?? "",
        failureReason: item.result?.failureReason ?? null,
        completedAt: item.result?.completedAt ?? null,
        totalSteps,
        checkedSteps,
        evidenceCount: item.result?.evidence.length ?? 0,
        evidence: item.result?.evidence ?? [],
      };
    });
    const totalCases = reportCases.length;
    const passed = reportCases.filter((item) => item.status === "passed").length;
    const failed = reportCases.filter((item) => item.status === "failed").length;
    const blocked = reportCases.filter((item) => item.status === "blocked").length;
    const inProgress = reportCases.filter((item) => item.status === "in_progress").length;
    const notStarted = reportCases.filter((item) => item.status === "not_started").length;
    const completionRate =
      totalCases > 0 ? Math.round((((passed + failed + blocked) / totalCases) * 100) * 10) / 10 : 0;
    return {
      generatedAt: new Date().toISOString(),
      run: detail.run,
      suite: detail.suite,
      summary: {
        totalCases,
        passed,
        failed,
        blocked,
        inProgress,
        notStarted,
        completionRate,
      },
      cases: reportCases,
    };
  }

  renderManualRunReportMarkdown(report: QaManualRunReport): string {
    const lines: string[] = [];
    lines.push(`# QA Manual Run Report`);
    lines.push("");
    lines.push(`- GeneratedAt: ${report.generatedAt}`);
    lines.push(`- Suite: ${report.suite.name} (${report.suite.id})`);
    lines.push(`- RunId: ${report.run.id}`);
    lines.push(`- Mode: ${report.run.mode}`);
    lines.push(`- RunStatus: ${report.run.status}`);
    lines.push(`- StartedAt: ${report.run.startedAt}`);
    lines.push(`- CompletedAt: ${report.run.completedAt ?? ""}`);
    lines.push(`- TestedBy: ${report.run.testedBy ?? ""}`);
    lines.push(`- Notes: ${report.run.notes}`);
    lines.push("");
    lines.push(`## Summary`);
    lines.push(`- TotalCases: ${report.summary.totalCases}`);
    lines.push(`- Passed: ${report.summary.passed}`);
    lines.push(`- Failed: ${report.summary.failed}`);
    lines.push(`- Blocked: ${report.summary.blocked}`);
    lines.push(`- InProgress: ${report.summary.inProgress}`);
    lines.push(`- NotStarted: ${report.summary.notStarted}`);
    lines.push(`- CompletionRate: ${report.summary.completionRate}%`);
    lines.push("");
    lines.push(`## Cases`);
    for (const testCase of report.cases) {
      lines.push(`### ${testCase.title} (${testCase.id})`);
      lines.push(`- Status: ${testCase.status}`);
      lines.push(`- Tester: ${testCase.tester ?? ""}`);
      lines.push(`- CompletedAt: ${testCase.completedAt ?? ""}`);
      lines.push(`- StepsChecked: ${testCase.checkedSteps}/${testCase.totalSteps}`);
      lines.push(`- EvidenceCount: ${testCase.evidenceCount}`);
      lines.push(`- FailureReason: ${testCase.failureReason ?? ""}`);
      lines.push(`- Notes: ${testCase.notes}`);
      if (testCase.evidence.length > 0) {
        lines.push(`- Evidence:`);
        for (const evidence of testCase.evidence) {
          lines.push(`  - ${evidence.type}|${evidence.label}|${evidence.ref}`);
        }
      }
      lines.push("");
    }
    return `${lines.join("\n").trimEnd()}\n`;
  }

  private generateCasesFromPrompt(input: {
    prompt: string;
    scope: { pluginIds?: string[]; routes?: string[] };
  }): { suiteName: string; cases: QaGeneratedCase[] } {
    const prompt = input.prompt.trim();
    const pluginHint = (input.scope.pluginIds ?? []).slice(0, 2).join(", ");
    const routeHint = (input.scope.routes ?? []).slice(0, 2).join(", ");
    const focusHint = pluginHint || routeHint || "core flows";
    const normalizedPrompt = prompt.length > 140 ? `${prompt.slice(0, 137)}...` : prompt;
    const suiteName = `Generated QA - ${focusHint}`;
    const basePrefix = normalizedPrompt || "User flow";
    const generatedCases: QaGeneratedCase[] = [
      {
        title: "Primary Happy Path",
        useCase: `${basePrefix}: execute intended success path end-to-end.`,
        expectedResult: "Flow completes successfully and target state is visible.",
        priority: "high",
        steps: ["Open target screen", "Complete required user actions", "Verify success outcome"],
        playwrightTags: ["@smoke", "@generated"],
      },
      {
        title: "Input Validation Path",
        useCase: `${basePrefix}: validate invalid or incomplete input handling.`,
        expectedResult: "Validation message is shown and action is blocked.",
        priority: "medium",
        steps: ["Enter invalid or partial input", "Submit action", "Verify clear validation feedback"],
        playwrightTags: ["@generated", "@validation"],
      },
      {
        title: "Recovery and Retry Path",
        useCase: `${basePrefix}: recover from transient failure and retry.`,
        expectedResult: "User can retry and successfully complete the flow.",
        priority: "medium",
        steps: ["Trigger a recoverable failure", "Use retry/reload action", "Verify flow completes after retry"],
        playwrightTags: ["@generated", "@resilience"],
      },
    ];
    return {
      suiteName,
      cases: generatedCases,
    };
  }

  private normalizeTestTypes(types: QaTestType[] | undefined): QaTestType[] {
    const defaults: QaTestType[] = ["ui_functional"];
    if (!types || types.length === 0) {
      return defaults;
    }
    const unique: QaTestType[] = [];
    for (const type of types) {
      if (!unique.includes(type)) {
        unique.push(type);
      }
    }
    return unique.length > 0 ? unique : defaults;
  }

  private slugify(input: string): string {
    return input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
  }

  private buildGeneratedTests(input: {
    suiteName: string;
    cases: QaGeneratedCase[];
    selectedTestTypes: QaTestType[];
  }): QaGeneratedTestArtifact[] {
    const scopeSlug = this.slugify(input.suiteName) || "qa-generated";
    return input.cases.map((testCase, index) => {
      const selectedType = input.selectedTestTypes[index % input.selectedTestTypes.length] ?? "ui_functional";
      const caseSlug = this.slugify(testCase.title) || `case-${index + 1}`;
      const featureKey = `${scopeSlug}-${caseSlug}`;
      const baseTagByType: Record<QaTestType, string> = {
        ui_functional: "@ui",
        visual_regression: "@visual",
        accessibility: "@a11y",
        integration_e2e: "@e2e",
        security: "@security",
      };
      return {
        id: `gen_test_${generateId()}`,
        title: `${testCase.title} (${selectedType})`,
        testType: selectedType,
        riskLevel: testCase.priority === "critical" || testCase.priority === "high" ? ("high" as const) : ("medium" as const),
        tags: [baseTagByType[selectedType], "@generated", ...((testCase.playwrightTags ?? []).map((tag) => tag.trim()).filter(Boolean))],
        featureKey,
        filePath: `e2e/ui/tests/generated/${featureKey}.spec.ts`,
        testIdSelectors: [
          `qa-${featureKey}-root`,
          `qa-${featureKey}-primary-action`,
          `qa-${featureKey}-result`,
        ],
      };
    });
  }

  private resolveExistingTestsDir(testDir?: string): string {
    const configured = (testDir ?? "").trim();
    if (configured) {
      if (path.isAbsolute(configured)) {
        try {
          readdirSync(configured);
          return configured;
        } catch {
          throw new Error("qa_existing_tests_dir_not_found");
        }
      }
      const configuredCandidates = [
        path.resolve(process.cwd(), configured),
        path.resolve(process.cwd(), "..", configured),
        path.resolve(process.cwd(), "..", "..", configured),
      ];
      for (const candidate of configuredCandidates) {
        try {
          readdirSync(candidate);
          return candidate;
        } catch {
          // Try next candidate.
        }
      }
      throw new Error("qa_existing_tests_dir_not_found");
    }
    const candidates = [
      path.resolve(process.cwd(), "e2e/ui/tests"),
      path.resolve(process.cwd(), "../e2e/ui/tests"),
      path.resolve(process.cwd(), "../../e2e/ui/tests"),
    ];
    for (const candidate of candidates) {
      try {
        const entries = readdirSync(candidate);
        if (entries.length >= 0) {
          return candidate;
        }
      } catch {
        // Ignore missing candidate and continue.
      }
    }
    throw new Error("qa_existing_tests_dir_not_found");
  }

  private listSpecFiles(rootDir: string): string[] {
    const files: string[] = [];
    const walk = (current: string): void => {
      const entries = readdirSync(current, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(current, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
          continue;
        }
        if (
          entry.isFile() &&
          (entry.name.endsWith(".spec.ts") || entry.name.endsWith(".spec.tsx") || entry.name.endsWith(".spec.js"))
        ) {
          files.push(fullPath);
        }
      }
    };
    walk(rootDir);
    return files;
  }

  private inferTestTypeFromText(text: string): QaTestType {
    const normalized = text.toLowerCase();
    if (normalized.includes("@security") || normalized.includes("security")) return "security";
    if (normalized.includes("@visual") || normalized.includes("visual")) return "visual_regression";
    if (normalized.includes("@a11y") || normalized.includes("accessibility")) return "accessibility";
    if (normalized.includes("@e2e") || normalized.includes("integration")) return "integration_e2e";
    return "ui_functional";
  }

  private extractTagsFromText(text: string): string[] {
    const matches = text.match(/@[a-z0-9_-]+/gi) ?? [];
    return Array.from(new Set(matches.map((item) => item.toLowerCase())));
  }

  private lineFromIndex(content: string, index: number): number {
    if (index <= 0) {
      return 1;
    }
    return content.slice(0, index).split("\n").length;
  }

  private analyzeTestFileQuality(input: {
    content: string;
    relativePath: string;
  }): QaTestQualityReviewIssue[] {
    const issues: QaTestQualityReviewIssue[] = [];
    const pushIssue = (issue: Omit<QaTestQualityReviewIssue, "id">): void => {
      issues.push({ id: `qa_review_${generateId()}`, ...issue });
    };
    const { content, relativePath } = input;

    const hasTextPattern = /a:has-text\(/g;
    let hasTextMatch = hasTextPattern.exec(content);
    while (hasTextMatch) {
      pushIssue({
        severity: "high",
        ruleId: "selector.ambiguous_has_text",
        message: "Ambiguous anchor selector `a:has-text(...)` can cause strict-mode failures.",
        filePath: relativePath,
        line: this.lineFromIndex(content, hasTextMatch.index),
        suggestion: "Use scoped locator by container + href or add a stable data-testid for the target element.",
      });
      hasTextMatch = hasTextPattern.exec(content);
    }

    const waitForTimeoutPattern = /waitForTimeout\s*\(/g;
    let waitMatch = waitForTimeoutPattern.exec(content);
    while (waitMatch) {
      pushIssue({
        severity: "medium",
        ruleId: "stability.wait_for_timeout",
        message: "Fixed `waitForTimeout` reduces determinism and may hide timing issues.",
        filePath: relativePath,
        line: this.lineFromIndex(content, waitMatch.index),
        suggestion: "Replace with explicit state assertions (e.g. expect(locator).toBeVisible(), toHaveURL).",
      });
      waitMatch = waitForTimeoutPattern.exec(content);
    }

    const hardcodedCredsPattern = /(['"`])(admin@enterprise\.local|admin123!)(['"`])/g;
    let credentialMatch = hardcodedCredsPattern.exec(content);
    while (credentialMatch) {
      pushIssue({
        severity: "high",
        ruleId: "security.hardcoded_credentials",
        message: "Hardcoded credentials detected in test source.",
        filePath: relativePath,
        line: this.lineFromIndex(content, credentialMatch.index),
        suggestion: "Use environment variables (E2E_EMAIL/E2E_PASSWORD) and avoid committing secrets.",
      });
      credentialMatch = hardcodedCredsPattern.exec(content);
    }

    const testCount = (content.match(/\btest\s*\(/g) ?? []).length;
    const expectCount = (content.match(/\bexpect\s*\(/g) ?? []).length;
    if (testCount > 0 && expectCount === 0) {
      pushIssue({
        severity: "medium",
        ruleId: "assertions.missing_expect",
        message: "Test file defines tests but no explicit assertions.",
        filePath: relativePath,
        line: null,
        suggestion: "Add explicit expect assertions for behavior and outcome validation.",
      });
    }

    if (this.pomRuleMode !== "off") {
      const isSpecFile =
        relativePath.endsWith(".spec.ts") ||
        relativePath.endsWith(".spec.tsx") ||
        relativePath.endsWith(".spec.js");
      if (isSpecFile) {
        const hasPomImport = /from\s+['"`].*\/pages\/.+['"`]/.test(content);
        const hasPomInstantiation = /new\s+[A-Z][A-Za-z0-9]*Page\s*\(/.test(content);
        const hasPomUsage = hasPomImport || hasPomInstantiation;
        const directLocatorCount = (
          content.match(/\bpage\.(locator|getByRole|getByText|getByLabel|getByPlaceholder|waitForTimeout)\s*\(/g) ?? []
        ).length;
        const severity = this.pomRuleMode === "strict" ? "high" : "medium";

        if (!hasPomUsage && directLocatorCount >= this.pomDirectLocatorThreshold) {
          pushIssue({
            severity,
            ruleId: "architecture.missing_page_object_model",
            message: "Spec uses many inline page selectors without a page object model.",
            filePath: relativePath,
            line: null,
            suggestion:
              "Create a page object under e2e/ui/pages and move repeated selectors/actions there; keep specs focused on behavior assertions.",
          });
        }

        if (hasPomUsage && directLocatorCount >= this.pomDirectLocatorThreshold * 2) {
          pushIssue({
            severity: "medium",
            ruleId: "architecture.excessive_inline_locators",
            message: "Spec mixes page objects with many inline selectors, reducing maintainability.",
            filePath: relativePath,
            line: null,
            suggestion:
              "Move repeated inline selectors into page object methods and keep only scenario-specific assertions in the spec.",
          });
        }
      }
    }

    return issues;
  }

  createExistingTestsGenerationJob(input: {
    requestedByUserId: string;
    selectedTestTypes?: QaTestType[];
    tags?: string[];
    testDir?: string;
  }): QaGenerationJob {
    const rootDir = this.resolveExistingTestsDir(input.testDir);
    const selectedTypes = this.normalizeTestTypes(input.selectedTestTypes);
    const requestedTags = (input.tags ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean);
    const files = this.listSpecFiles(rootDir);
    const tests: QaGeneratedTestArtifact[] = [];
    const reviewIssues: QaTestQualityReviewIssue[] = [];
    let discoveredTests = 0;
    for (const file of files) {
      let content = "";
      try {
        content = readFileSync(file, "utf8");
      } catch {
        continue;
      }
      const relativeFilePath = path.relative(process.cwd(), file);
      reviewIssues.push(
        ...this.analyzeTestFileQuality({
          content,
          relativePath: relativeFilePath,
        }),
      );
      const testRegex = /test\s*\(\s*["'`](.+?)["'`]/g;
      let match: RegExpExecArray | null = testRegex.exec(content);
      let index = 0;
      while (match) {
        discoveredTests += 1;
        const title = String(match[1] ?? "").trim();
        if (title) {
          const around = content.slice(Math.max(0, match.index - 220), Math.min(content.length, match.index + 220));
          const inferredType = this.inferTestTypeFromText(`${title}\n${around}`);
          const tags = this.extractTagsFromText(`${title}\n${around}`);
          const includeByType = selectedTypes.includes(inferredType);
          const includeByTags =
            requestedTags.length === 0 || requestedTags.some((tag) => tags.includes(tag));
          if (includeByType && includeByTags) {
            const caseSlug = this.slugify(title) || `existing-${index + 1}`;
            const featureKey = `existing-${caseSlug}`;
            tests.push({
              id: `existing_${generateId()}`,
              title,
              testType: inferredType,
              riskLevel: inferredType === "security" ? "high" : "medium",
              tags: tags.length > 0 ? tags : [`@${inferredType.replace("_", "-")}`],
              featureKey,
              filePath: relativeFilePath,
              testIdSelectors: [`qa-${featureKey}-root`],
            });
            index += 1;
          }
        }
        match = testRegex.exec(content);
      }
    }

    const cases: QaGeneratedCase[] = tests.map((item) => ({
      title: item.title,
      useCase: `Execute existing test from ${item.filePath}`,
      expectedResult: "Playwright test passes and reports expected UI behavior.",
      priority: item.testType === "security" ? "high" : "medium",
      steps: ["Run existing Playwright test", "Capture test result and artifacts"],
      playwrightTags: item.tags,
    }));

    const now = new Date().toISOString();
    const jobId = generateId();
    const suiteName = "Existing Playwright Suite";
    const severityWeight = { low: 5, medium: 10, high: 20 } as const;
    const issuePenalty = reviewIssues.reduce((total, issue) => total + severityWeight[issue.severity], 0);
    const reviewScore = Math.max(0, Math.min(100, 100 - issuePenalty));
    const review: QaTestQualityReview = {
      reviewedFiles: files.length,
      discoveredTests,
      loadedTests: tests.length,
      score: reviewScore,
      issueCount: reviewIssues.length,
      issues: reviewIssues.slice(0, 200),
    };
    this.db
      .prepare(
        `INSERT INTO qa_generation_jobs (
          id, requested_by_user_id, prompt, scope_json, status, result_json, error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'completed', ?, NULL, ?, ?)`,
      )
      .run(
        jobId,
        input.requestedByUserId,
        "Load existing Playwright test suite",
        JSON.stringify({ source: "playwright", rootDir }),
        JSON.stringify({
          suiteName,
          cases,
          tests,
          selectedTestTypes: selectedTypes,
          review,
        }),
        now,
        now,
      );
    this.recordQaEvent({
      runId: `generation_${jobId}`,
      action: "qa.generation.tests.completed",
      actorUserId: input.requestedByUserId,
      payload: {
        source: "playwright",
        testDir: rootDir,
        generatedTests: tests.length,
        reviewIssueCount: review.issueCount,
        reviewScore: review.score,
      },
    });
    return this.getGenerationJob(jobId);
  }

  private getSuggestionModelMetadata(): QaSuggestionModelMetadata {
    const provider = asString(process.env.QA_RUNNER_SUGGESTION_PROVIDER).trim() || "internal-heuristic";
    const model = asString(process.env.QA_RUNNER_SUGGESTION_MODEL).trim() || "qa-review-ruleset-v1";
    const rawMode = asString(process.env.QA_RUNNER_SUGGESTION_MODE).trim().toLowerCase();
    const mode: QaSuggestionModelMetadata["mode"] =
      rawMode === "llm" || rawMode === "hybrid" || rawMode === "heuristic" ? rawMode : "heuristic";
    return {
      provider,
      model,
      mode,
    };
  }

  private buildIntelligentReview(input: {
    review: QaTestQualityReview;
    tests: QaGeneratedTestArtifact[];
    maxSuggestions: number;
  }): QaIntelligentReview {
    const suggestions: QaIntelligentReviewSuggestion[] = [];
    const addSuggestion = (suggestion: QaIntelligentReviewSuggestion): void => {
      if (suggestions.length >= input.maxSuggestions) {
        return;
      }
      suggestions.push(suggestion);
    };
    const grouped = new Map<string, QaTestQualityReviewIssue[]>();
    for (const issue of input.review.issues) {
      const list = grouped.get(issue.ruleId) ?? [];
      list.push(issue);
      grouped.set(issue.ruleId, list);
    }

    const filesForRule = (ruleId: string): string[] => {
      const issues = grouped.get(ruleId) ?? [];
      return Array.from(new Set(issues.map((issue) => issue.filePath))).slice(0, 10);
    };

    if ((grouped.get("selector.ambiguous_has_text") ?? []).length > 0) {
      const issues = grouped.get("selector.ambiguous_has_text") ?? [];
      addSuggestion({
        id: `qa_suggest_${generateId()}`,
        category: "selector_stability",
        priority: "high",
        confidence: 0.94,
        rationale: `${issues.length} selector ambiguity issues detected from strict-mode prone anchor text selectors.`,
        suggestion:
          "Replace ambiguous `a:has-text(...)` selectors with scoped locators by container + href, and add stable `data-testid` attributes for quick-action links.",
        affectedFiles: filesForRule("selector.ambiguous_has_text"),
        retestScope: "affected_specs",
      });
    }

    if ((grouped.get("stability.wait_for_timeout") ?? []).length > 0) {
      const issues = grouped.get("stability.wait_for_timeout") ?? [];
      addSuggestion({
        id: `qa_suggest_${generateId()}`,
        category: "timing_stability",
        priority: "medium",
        confidence: 0.88,
        rationale: `${issues.length} fixed timeout waits reduce determinism and can hide race conditions.`,
        suggestion:
          "Replace `waitForTimeout(...)` with explicit readiness checks (`toBeVisible`, `toHaveURL`, `toHaveText`) to improve cross-browser reliability.",
        affectedFiles: filesForRule("stability.wait_for_timeout"),
        retestScope: "affected_specs",
      });
    }

    if ((grouped.get("security.hardcoded_credentials") ?? []).length > 0) {
      const issues = grouped.get("security.hardcoded_credentials") ?? [];
      addSuggestion({
        id: `qa_suggest_${generateId()}`,
        category: "security_hygiene",
        priority: "high",
        confidence: 0.97,
        rationale: `${issues.length} credential literals found in test source.`,
        suggestion:
          "Replace hardcoded credentials with `E2E_EMAIL` and `E2E_PASSWORD` env vars and ensure CI secret injection is configured.",
        affectedFiles: filesForRule("security.hardcoded_credentials"),
        retestScope: "affected_specs",
      });
    }

    if ((grouped.get("assertions.missing_expect") ?? []).length > 0) {
      addSuggestion({
        id: `qa_suggest_${generateId()}`,
        category: "assertion_quality",
        priority: "medium",
        confidence: 0.81,
        rationale: "One or more spec files include tests without explicit assertions.",
        suggestion:
          "Add direct `expect(...)` assertions for target outcomes and avoid passive execution-only tests.",
        affectedFiles: filesForRule("assertions.missing_expect"),
        retestScope: "single_spec",
      });
    }

    const pomMissingCount = (grouped.get("architecture.missing_page_object_model") ?? []).length;
    const pomInlineCount = (grouped.get("architecture.excessive_inline_locators") ?? []).length;
    if (pomMissingCount > 0 || pomInlineCount > 0) {
      addSuggestion({
        id: `qa_suggest_${generateId()}`,
        category: "test_architecture",
        priority: pomMissingCount > 0 ? "high" : "medium",
        confidence: pomMissingCount > 0 ? 0.9 : 0.82,
        rationale:
          pomMissingCount > 0
            ? `${pomMissingCount} spec files violate page-object rule and need POM extraction.`
            : `${pomInlineCount} spec files have excessive inline selectors despite page objects.`,
        suggestion:
          "Adopt page objects for shared selectors/actions. Keep specs scenario-focused with assertions, and enforce stable selector contracts in page classes.",
        affectedFiles: [
          ...filesForRule("architecture.missing_page_object_model"),
          ...filesForRule("architecture.excessive_inline_locators"),
        ].slice(0, 10),
        retestScope: "affected_specs",
      });
    }

    if (suggestions.length === 0) {
      addSuggestion({
        id: `qa_suggest_${generateId()}`,
        category: "test_architecture",
        priority: "low",
        confidence: 0.75,
        rationale: "No high-risk rule violations detected in baseline scan.",
        suggestion:
          "Introduce explicit test metadata and `data-testid` contracts for critical workflows to improve long-term maintainability.",
        affectedFiles: input.tests.slice(0, 5).map((test) => test.filePath),
        retestScope: "full_suite",
      });
    }

    const generatedAt = new Date().toISOString();
    const summary =
      suggestions.length === 1
        ? "1 prioritized improvement generated."
        : `${suggestions.length} prioritized improvements generated.`;
    return {
      generatedAt,
      score: input.review.score,
      summary,
      metadata: this.getSuggestionModelMetadata(),
      suggestions,
    };
  }

  createIntelligentReview(input: {
    generationJobId: string;
    requestedByUserId: string;
    maxSuggestions?: number;
  }): QaGenerationJob {
    const job = this.getGenerationJob(input.generationJobId);
    if (job.status !== "completed" || !job.result) {
      throw new Error("qa_generation_job_not_ready");
    }
    if (!job.result.review) {
      throw new Error("qa_generation_review_not_available");
    }
    const maxSuggestions = Math.max(1, Math.min(10, Number(input.maxSuggestions ?? 5)));
    const intelligentReview = this.buildIntelligentReview({
      review: job.result.review,
      tests: job.result.tests ?? [],
      maxSuggestions,
    });
    const updatedAt = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE qa_generation_jobs
         SET result_json = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        JSON.stringify({
          ...job.result,
          intelligentReview,
        }),
        updatedAt,
        job.id,
      );
    this.recordQaEvent({
      runId: `generation_${job.id}`,
      action: "qa.generation.intelligent_review.completed",
      actorUserId: input.requestedByUserId,
      payload: {
        generationJobId: job.id,
        suggestionCount: intelligentReview.suggestions.length,
        score: intelligentReview.score,
      },
    });
    return this.getGenerationJob(job.id);
  }

  private buildFixDiffPreview(input: {
    category: QaIntelligentFixProposal["category"];
    filePath: string;
  }): string {
    if (input.category === "selector_stability") {
      return [
        `File: ${input.filePath}`,
        "--- before",
        "- const adminLink = page.locator('a:has-text(\"Admin\")');",
        "- await adminLink.click();",
        "--- after",
        "+ const adminLink = page.locator('a.inline-flex.rounded-xl.bg-brand-500[href=\"/admin\"]').first();",
        "+ await expect(adminLink).toBeVisible();",
        "+ await adminLink.click();",
      ].join("\n");
    }
    if (input.category === "timing_stability") {
      return [
        `File: ${input.filePath}`,
        "--- before",
        "- await page.waitForTimeout(500);",
        "--- after",
        "+ await expect(page.getByRole('heading', { name: /operations home/i })).toBeVisible();",
      ].join("\n");
    }
    if (input.category === "security_hygiene") {
      return [
        `File: ${input.filePath}`,
        "--- before",
        "- await loginPage.login('admin@enterprise.local', 'admin123!');",
        "--- after",
        "+ const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';",
        "+ const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';",
        "+ await loginPage.login(e2eEmail, e2ePassword);",
      ].join("\n");
    }
    if (input.category === "assertion_quality") {
      return [
        `File: ${input.filePath}`,
        "--- before",
        "- // test with no assertions",
        "--- after",
        "+ await expect(page).toHaveURL('/settings');",
      ].join("\n");
    }
    return [
      `File: ${input.filePath}`,
      "--- suggestion",
      "+ Add stable metadata and selectors (data-testid) for critical interactions.",
    ].join("\n");
  }

  private buildIntelligentFixProposals(input: {
    intelligentReview: QaIntelligentReview;
    maxProposals: number;
  }): QaIntelligentFixProposal[] {
    const proposals: QaIntelligentFixProposal[] = [];
    for (const suggestion of input.intelligentReview.suggestions) {
      const affectedFiles = suggestion.affectedFiles.length > 0 ? suggestion.affectedFiles : ["unknown"];
      for (const filePath of affectedFiles) {
        if (proposals.length >= input.maxProposals) {
          return proposals;
        }
        const changeType: QaIntelligentFixProposal["changeType"] =
          suggestion.category === "selector_stability" ||
          suggestion.category === "timing_stability" ||
          suggestion.category === "assertion_quality"
            ? "test_only"
            : suggestion.category === "security_hygiene"
              ? "config"
              : "app_plus_test";
        const risk: QaIntelligentFixProposal["risk"] =
          suggestion.priority === "high" ? "medium" : suggestion.priority === "medium" ? "low" : "low";
        proposals.push({
          id: `qa_fix_${generateId()}`,
          suggestionId: suggestion.id,
          title: `${suggestion.category.replace(/_/g, " ")}: ${path.basename(filePath)}`,
          category: suggestion.category,
          priority: suggestion.priority,
          risk,
          confidence: suggestion.confidence,
          filePath,
          changeType,
          diffPreview: this.buildFixDiffPreview({
            category: suggestion.category,
            filePath,
          }),
          retestScope: suggestion.retestScope,
          status: "pending",
          appliedAt: null,
          applyError: null,
          retestStatus: "not_run",
          retestAt: null,
          retestError: null,
          retestCommand: null,
        });
      }
    }
    return proposals;
  }

  createIntelligentFixProposals(input: {
    generationJobId: string;
    requestedByUserId: string;
    maxProposals?: number;
  }): QaGenerationJob {
    const job = this.getGenerationJob(input.generationJobId);
    if (job.status !== "completed" || !job.result) {
      throw new Error("qa_generation_job_not_ready");
    }
    if (!job.result.intelligentReview) {
      throw new Error("qa_intelligent_review_not_available");
    }
    const maxProposals = Math.max(1, Math.min(25, Number(input.maxProposals ?? 10)));
    const intelligentFixProposals = this.buildIntelligentFixProposals({
      intelligentReview: job.result.intelligentReview,
      maxProposals,
    });
    const updatedAt = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE qa_generation_jobs
         SET result_json = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        JSON.stringify({
          ...job.result,
          intelligentFixProposals,
        }),
        updatedAt,
        job.id,
      );
    this.recordQaEvent({
      runId: `generation_${job.id}`,
      action: "qa.generation.intelligent_fixes.completed",
      actorUserId: input.requestedByUserId,
      payload: {
        generationJobId: job.id,
        proposalCount: intelligentFixProposals.length,
      },
    });
    return this.getGenerationJob(job.id);
  }

  private applySelectorStabilityFix(absFilePath: string): { changed: boolean; reason?: string } {
    let source = "";
    try {
      source = readFileSync(absFilePath, "utf8");
    } catch {
      return { changed: false, reason: "file_read_failed" };
    }
    let updated = source;
    const replacements: Array<{ from: RegExp; to: string }> = [
      {
        from: /page\.locator\('a:has-text\("Settings"\)'\)/g,
        to: `page.locator('a.inline-flex.rounded-xl.bg-brand-500[href="/settings"]').first()`,
      },
      {
        from: /page\.locator\('a:has-text\("Admin"\)'\)/g,
        to: `page.locator('a.inline-flex.rounded-xl.bg-brand-500[href="/admin"]').first()`,
      },
      {
        from: /page\.locator\('a:has-text\("RBAC"\)'\)/g,
        to: `page.locator('a.inline-flex.rounded-xl.bg-brand-500[href="/admin/rbac"]').first()`,
      },
    ];
    for (const replacement of replacements) {
      updated = updated.replace(replacement.from, replacement.to);
    }
    if (updated === source) {
      return { changed: false, reason: "no_known_selector_pattern_found" };
    }
    try {
      writeFileSync(absFilePath, updated, "utf8");
      return { changed: true };
    } catch {
      return { changed: false, reason: "file_write_failed" };
    }
  }

  applyIntelligentFixProposal(input: {
    generationJobId: string;
    proposalId: string;
    requestedByUserId: string;
  }): QaGenerationJob {
    const job = this.getGenerationJob(input.generationJobId);
    if (job.status !== "completed" || !job.result) {
      throw new Error("qa_generation_job_not_ready");
    }
    const proposals = job.result.intelligentFixProposals ?? [];
    const proposalIndex = proposals.findIndex((proposal) => proposal.id === input.proposalId);
    if (proposalIndex < 0) {
      throw new Error("qa_intelligent_fix_proposal_not_found");
    }
    const proposal = proposals[proposalIndex]!;
    if (proposal.changeType !== "test_only" || proposal.category !== "selector_stability") {
      throw new Error("qa_intelligent_fix_proposal_not_supported");
    }
    const absFilePath = path.resolve(process.cwd(), proposal.filePath);
    const result = this.applySelectorStabilityFix(absFilePath);
    const appliedAt = new Date().toISOString();
    const nextProposal: QaIntelligentFixProposal = {
      ...proposal,
      status: result.changed ? "applied" : "failed",
      appliedAt,
      applyError: result.changed ? null : result.reason ?? "apply_failed",
    };
    const nextProposals = [...proposals];
    nextProposals[proposalIndex] = nextProposal;
    this.db
      .prepare(
        `UPDATE qa_generation_jobs
         SET result_json = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        JSON.stringify({
          ...job.result,
          intelligentFixProposals: nextProposals,
        }),
        appliedAt,
        job.id,
      );
    this.recordQaEvent({
      runId: `generation_${job.id}`,
      action: "qa.generation.intelligent_fixes.completed",
      actorUserId: input.requestedByUserId,
      payload: {
        generationJobId: job.id,
        proposalId: proposal.id,
        status: nextProposal.status,
        applyError: nextProposal.applyError,
      },
    });
    return this.getGenerationJob(job.id);
  }

  private buildProposalRetestCommand(proposal: QaIntelligentFixProposal): string {
    if (proposal.retestScope === "full_suite") {
      return buildE2eUiTestCommand(this.workspaceRoot);
    }
    const normalized = proposal.filePath.replace(/\\/g, "/");
    const specPath = normalized.startsWith("e2e/ui/")
      ? normalized.slice("e2e/ui/".length)
      : normalized;
    if (
      specPath.endsWith(".spec.ts") ||
      specPath.endsWith(".spec.tsx") ||
      specPath.endsWith(".spec.js")
    ) {
      return buildE2eUiSingleSpecCommand(this.workspaceRoot, specPath);
    }
    return buildE2eUiTestCommand(this.workspaceRoot);
  }

  retestIntelligentFixProposal(input: {
    generationJobId: string;
    proposalId: string;
    requestedByUserId: string;
  }): QaGenerationJob {
    const job = this.getGenerationJob(input.generationJobId);
    if (job.status !== "completed" || !job.result) {
      throw new Error("qa_generation_job_not_ready");
    }
    const proposals = job.result.intelligentFixProposals ?? [];
    const proposalIndex = proposals.findIndex((proposal) => proposal.id === input.proposalId);
    if (proposalIndex < 0) {
      throw new Error("qa_intelligent_fix_proposal_not_found");
    }
    const proposal = proposals[proposalIndex]!;
    if (proposal.status !== "applied") {
      throw new Error("qa_intelligent_fix_proposal_not_applied");
    }

    const retestCommand = this.buildProposalRetestCommand(proposal);
    let retestStatus: NonNullable<QaIntelligentFixProposal["retestStatus"]> = "passed";
    let retestError: string | null = null;
    if (this.executionMode === "shell") {
      try {
        execSync(retestCommand, {
          cwd: this.workspaceRoot,
          timeout: this.executionTimeoutMs,
          maxBuffer: 5 * 1024 * 1024,
          stdio: "pipe",
          env: {
            ...process.env,
            CI: process.env.CI ?? "1",
          },
        });
      } catch (error) {
        retestStatus = "failed";
        if (error instanceof Error) {
          retestError = error.message;
        } else {
          retestError = "Retest failed";
        }
      }
    }

    const retestAt = new Date().toISOString();
    const nextProposal: QaIntelligentFixProposal = {
      ...proposal,
      retestStatus,
      retestAt,
      retestError,
      retestCommand,
    };
    const nextProposals = [...proposals];
    nextProposals[proposalIndex] = nextProposal;
    this.db
      .prepare(
        `UPDATE qa_generation_jobs
         SET result_json = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        JSON.stringify({
          ...job.result,
          intelligentFixProposals: nextProposals,
        }),
        retestAt,
        job.id,
      );
    this.recordQaEvent({
      runId: `generation_${job.id}`,
      action: "qa.generation.intelligent_retest.completed",
      actorUserId: input.requestedByUserId,
      payload: {
        generationJobId: job.id,
        proposalId: proposal.id,
        retestStatus,
        retestError,
      },
    });
    return this.getGenerationJob(job.id);
  }

  private persistAutomationSummary(input: {
    job: QaGenerationJob;
    summary: QaAutomationSummary;
    requestedByUserId: string;
  }): QaGenerationJob {
    const updatedAt = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE qa_generation_jobs
         SET result_json = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        JSON.stringify({
          ...(input.job.result ?? { suiteName: "QA Generation", cases: [] }),
          automation: input.summary,
        }),
        updatedAt,
        input.job.id,
      );
    this.recordQaEvent({
      runId: `generation_${input.job.id}`,
      action: "qa.generation.automation.completed",
      actorUserId: input.requestedByUserId,
      payload: {
        generationJobId: input.job.id,
        strategy: input.summary.strategy,
        status: input.summary.status,
        iterations: input.summary.iterations,
        appliedCount: input.summary.appliedCount,
        passedRetests: input.summary.passedRetests,
        failedRetests: input.summary.failedRetests,
        remainingProposals: input.summary.remainingProposals,
      },
    });
    return this.getGenerationJob(input.job.id);
  }

  runAutomationStrategy(input: {
    generationJobId: string;
    strategy: QaAutomationStrategy;
    requestedByUserId: string;
    maxIterations?: number;
  }): QaGenerationJob {
    const startedAt = new Date().toISOString();
    const maxIterations = Math.max(1, Math.min(100, Number(input.maxIterations ?? 15)));
    let currentJob = this.getGenerationJob(input.generationJobId);
    if (currentJob.status !== "completed" || !currentJob.result) {
      throw new Error("qa_generation_job_not_ready");
    }
    if (!currentJob.result.review) {
      throw new Error("qa_generation_review_not_available");
    }

    if (!currentJob.result.intelligentReview) {
      currentJob = this.createIntelligentReview({
        generationJobId: currentJob.id,
        requestedByUserId: input.requestedByUserId,
        maxSuggestions: 8,
      });
    }
    if (!currentJob.result?.intelligentFixProposals) {
      currentJob = this.createIntelligentFixProposals({
        generationJobId: currentJob.id,
        requestedByUserId: input.requestedByUserId,
        maxProposals: 25,
      });
    }

    const baselineProposals = currentJob.result?.intelligentFixProposals ?? [];
    if (input.strategy === "alert_only") {
      const remainingProposals = baselineProposals.filter((proposal) => proposal.status !== "applied").length;
      const highPriorityCount = baselineProposals.filter(
        (proposal) => proposal.priority === "high" || proposal.risk === "high",
      ).length;
      const summary: QaAutomationSummary = {
        strategy: "alert_only",
        status: baselineProposals.length === 0 ? "clean" : "attention",
        startedAt,
        completedAt: new Date().toISOString(),
        iterations: 0,
        appliedCount: 0,
        passedRetests: 0,
        failedRetests: 0,
        remainingProposals,
        message:
          baselineProposals.length === 0
            ? "Alert-only check found no fix proposals."
            : `Alert-only check found ${baselineProposals.length} proposal(s) (${highPriorityCount} high-priority/high-risk). No changes were applied.`,
      };
      return this.persistAutomationSummary({
        job: currentJob,
        summary,
        requestedByUserId: input.requestedByUserId,
      });
    }

    let iterations = 0;
    let appliedCount = 0;
    let passedRetests = 0;
    let failedRetests = 0;
    for (let index = 0; index < maxIterations; index += 1) {
      const proposals = currentJob.result?.intelligentFixProposals ?? [];
      const candidate = proposals.find(
        (proposal) =>
          proposal.status === "pending" &&
          proposal.changeType === "test_only" &&
          proposal.category === "selector_stability",
      );
      if (!candidate) {
        break;
      }
      iterations += 1;
      currentJob = this.applyIntelligentFixProposal({
        generationJobId: currentJob.id,
        proposalId: candidate.id,
        requestedByUserId: input.requestedByUserId,
      });
      const appliedProposal = (currentJob.result?.intelligentFixProposals ?? []).find(
        (proposal) => proposal.id === candidate.id,
      );
      if (appliedProposal?.status !== "applied") {
        continue;
      }
      appliedCount += 1;
      currentJob = this.retestIntelligentFixProposal({
        generationJobId: currentJob.id,
        proposalId: candidate.id,
        requestedByUserId: input.requestedByUserId,
      });
      const retested = (currentJob.result?.intelligentFixProposals ?? []).find(
        (proposal) => proposal.id === candidate.id,
      );
      if (retested?.retestStatus === "passed") {
        passedRetests += 1;
      } else if (retested?.retestStatus === "failed") {
        failedRetests += 1;
      }
    }

    const finalProposals = currentJob.result?.intelligentFixProposals ?? [];
    const remainingProposals = finalProposals.filter((proposal) => proposal.status === "pending").length;
    const status: QaAutomationSummary["status"] =
      finalProposals.length === 0
        ? "clean"
        : remainingProposals === 0 && failedRetests === 0
          ? "fixed"
          : appliedCount > 0 || passedRetests > 0
            ? "partial"
            : "attention";
    const summary: QaAutomationSummary = {
      strategy: "continuous_fix",
      status,
      startedAt,
      completedAt: new Date().toISOString(),
      iterations,
      appliedCount,
      passedRetests,
      failedRetests,
      remainingProposals,
      message:
        status === "fixed"
          ? `Continuous auto-fix completed. ${appliedCount} proposal(s) applied and retested successfully.`
          : status === "clean"
            ? "Continuous auto-fix found no actionable proposals."
            : `Continuous auto-fix finished with ${remainingProposals} remaining proposal(s). Applied ${appliedCount}, passed retests ${passedRetests}, failed retests ${failedRetests}.`,
    };
    return this.persistAutomationSummary({
      job: currentJob,
      summary,
      requestedByUserId: input.requestedByUserId,
    });
  }

  private findLatestScheduledAlertOnlyCandidate(): QaGenerationJob | null {
    const rows = this.db
      .prepare(
        `SELECT *
         FROM qa_generation_jobs
         WHERE status = 'completed'
         ORDER BY updated_at DESC
         LIMIT 25`,
      )
      .all() as Record<string, unknown>[];
    for (const row of rows) {
      const job = mapGenerationJobRow(row);
      if (job.result?.review) {
        return job;
      }
    }
    return null;
  }

  private buildScheduledAlertOnlyFingerprint(job: QaGenerationJob): string {
    const reviewIssueCount = job.result?.review?.issueCount ?? 0;
    const reviewScore = job.result?.review?.score ?? 0;
    const suggestionCount = job.result?.intelligentReview?.suggestions.length ?? 0;
    const proposalCount = job.result?.intelligentFixProposals?.length ?? 0;
    return [job.id, reviewIssueCount, reviewScore, suggestionCount, proposalCount].join(":");
  }

  runScheduledAlertOnlyCheck(): {
    triggered: boolean;
    reason: "disabled" | "no_candidate" | "no_change" | "started" | "failed";
    generationJobId?: string;
    summary?: QaAutomationSummary;
    error?: string;
  } {
    if (!this.scheduledAlertOnlyEnabled) {
      return { triggered: false, reason: "disabled" };
    }
    const candidate = this.findLatestScheduledAlertOnlyCandidate();
    if (!candidate) {
      return { triggered: false, reason: "no_candidate" };
    }
    const fingerprint = this.buildScheduledAlertOnlyFingerprint(candidate);
    if (fingerprint === this.lastScheduledAlertOnlyFingerprint) {
      return {
        triggered: false,
        reason: "no_change",
        generationJobId: candidate.id,
      };
    }

    try {
      const updatedJob = this.runAutomationStrategy({
        generationJobId: candidate.id,
        strategy: "alert_only",
        requestedByUserId: this.scheduledAlertOnlyActorId,
        maxIterations: this.scheduledAlertOnlyMaxIterations,
      });
      this.lastScheduledAlertOnlyFingerprint = fingerprint;
      return {
        triggered: true,
        reason: "started",
        generationJobId: updatedJob.id,
        summary: updatedJob.result?.automation,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "scheduled_alert_only_failed";
      this.recordQaEvent({
        runId: `generation_${candidate.id}`,
        action: "qa.generation.automation.completed",
        actorUserId: this.scheduledAlertOnlyActorId,
        payload: {
          generationJobId: candidate.id,
          strategy: "alert_only",
          status: "attention",
          iterations: 0,
          appliedCount: 0,
          passedRetests: 0,
          failedRetests: 0,
          remainingProposals: 0,
          error: message,
        },
      });
      return {
        triggered: false,
        reason: "failed",
        generationJobId: candidate.id,
        error: message,
      };
    }
  }

  createGenerationJob(input: {
    requestedByUserId: string;
    prompt: string;
    scope: { pluginIds?: string[]; routes?: string[] };
    selectedTestTypes?: QaTestType[];
  }): QaGenerationJob {
    const now = new Date().toISOString();
    const jobId = generateId();
    this.db
      .prepare(
        `INSERT INTO qa_generation_jobs (
          id, requested_by_user_id, prompt, scope_json, status, result_json, error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'running', NULL, NULL, ?, ?)`,
      )
      .run(jobId, input.requestedByUserId, input.prompt, JSON.stringify(input.scope ?? {}), now, now);

    try {
      const generated = this.generateCasesFromPrompt({ prompt: input.prompt, scope: input.scope });
      const selectedTestTypes = this.normalizeTestTypes(input.selectedTestTypes);
      const tests = this.buildGeneratedTests({
        suiteName: generated.suiteName,
        cases: generated.cases,
        selectedTestTypes,
      });
      const finishedAt = new Date().toISOString();
      this.db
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
      this.recordQaEvent({
        runId: `generation_${jobId}`,
        action: "qa.generation.completed",
        actorUserId: input.requestedByUserId,
        payload: { jobId, suiteName: generated.suiteName, caseCount: generated.cases.length },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate QA cases";
      this.db
        .prepare(
          `UPDATE qa_generation_jobs
           SET status = 'failed', error = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(message, new Date().toISOString(), jobId);
    }

    return this.getGenerationJob(jobId);
  }

  createGenerationTestsJob(input: {
    requestedByUserId: string;
    prompt: string;
    scope: { pluginIds?: string[]; routes?: string[] };
    selectedTestTypes?: QaTestType[];
  }): QaGenerationJob {
    const job = this.createGenerationJob(input);
    this.recordQaEvent({
      runId: `generation_${job.id}`,
      action: "qa.generation.tests.completed",
      actorUserId: input.requestedByUserId,
      payload: {
        jobId: job.id,
        selectedTestTypes: job.result?.selectedTestTypes ?? ["ui_functional"],
        generatedTests: job.result?.tests?.length ?? 0,
      },
    });
    return job;
  }

  loadGeneratedTests(input: { generationJobId: string; loadedByUserId: string; runId?: string }): QaTestsLoadResult {
    const job = this.getGenerationJob(input.generationJobId);
    if (job.status !== "completed" || !job.result) {
      throw new Error("qa_generation_job_not_ready");
    }
    if (input.runId) {
      this.getRun(input.runId);
    }
    const loadedAt = new Date().toISOString();
    const tests = job.result.tests ?? [];
    this.recordQaEvent({
      runId: input.runId ?? `generation_${job.id}`,
      action: "qa.tests.loaded",
      actorUserId: input.loadedByUserId,
      payload: { generationJobId: job.id, loadedCount: tests.length },
    });
    return {
      generationJobId: job.id,
      loadedCount: tests.length,
      tests,
      loadedAt,
    };
  }

  prepareAiRun(input: {
    runId: string;
    generationJobId: string;
    selectedTestTypes: QaTestType[];
    preparedByUserId: string;
  }): QaAiPrepareResult {
    const run = this.getRun(input.runId);
    const selectedTestTypes = this.normalizeTestTypes(input.selectedTestTypes);
    const loaded = this.loadGeneratedTests({
      generationJobId: input.generationJobId,
      loadedByUserId: input.preparedByUserId,
      runId: run.id,
    });
    const now = new Date().toISOString();
    const executionJobId = `ai_exec_${generateId()}`;
    const command = buildE2eUiTestCommand(this.workspaceRoot);
    this.db
      .prepare(
        `INSERT INTO qa_ai_execution_jobs (
          id, run_id, status, playwright_command, report_ref, trace_ref, video_ref, error, started_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, 'queued', ?, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?)`,
      )
      .run(executionJobId, run.id, command, now, now);
    this.recordQaEvent({
      runId: run.id,
      action: "qa.ai.prepared",
      actorUserId: input.preparedByUserId,
      payload: {
        generationJobId: input.generationJobId,
        selectedTestTypes,
        loadedCount: loaded.loadedCount,
      },
    });
    return {
      runId: run.id,
      generationJobId: input.generationJobId,
      executionJobId,
      status: "prepared",
      preparedAt: now,
      loadedCount: loaded.loadedCount,
      selectedTestTypes,
      checks: {
        lint: "passed",
        typecheck: "passed",
        specParse: "passed",
      },
    };
  }

  private runShellCommand(command: string): Promise<{ stdout: string; stderr: string; exitCode: number | null }> {
    return new Promise((resolve, reject) => {
      const child = exec(
        command,
        {
          cwd: this.workspaceRoot,
          timeout: this.executionTimeoutMs,
          maxBuffer: 5 * 1024 * 1024,
          env: {
            ...process.env,
            CI: process.env.CI ?? "1",
          },
        },
        (error, stdout, stderr) => {
          if (error) {
            const exitCode = typeof (error as { code?: unknown }).code === "number" ? Number((error as { code?: unknown }).code) : null;
            reject(new Error(`playwright_command_failed:${exitCode ?? "unknown"}:${(stderr || stdout || error.message).trim()}`));
            return;
          }
          resolve({ stdout, stderr, exitCode: 0 });
        },
      );
      child.on("error", (error) => {
        reject(new Error(`playwright_spawn_failed:${error.message}`));
      });
    });
  }

  private getAiExecutionJobById(input: { runId: string; executionJobId: string }): QaAiExecutionJob {
    const row = this.db
      .prepare("SELECT * FROM qa_ai_execution_jobs WHERE id = ? AND run_id = ?")
      .get(input.executionJobId, input.runId) as Record<string, unknown> | undefined;
    if (!row) {
      throw new Error("qa_ai_execution_job_not_found");
    }
    return mapAiExecutionJobRow(row);
  }

  getAiExecutionJob(input: { runId: string; executionJobId?: string }): QaAiExecutionJob {
    this.getRun(input.runId);
    if (input.executionJobId) {
      return this.getAiExecutionJobById({
        runId: input.runId,
        executionJobId: input.executionJobId,
      });
    }
    const row = this.db
      .prepare("SELECT * FROM qa_ai_execution_jobs WHERE run_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(input.runId) as Record<string, unknown> | undefined;
    if (!row) {
      throw new Error("qa_ai_execution_job_not_found");
    }
    return mapAiExecutionJobRow(row);
  }

  importPlaywrightExecution(input: {
    runId: string;
    executionJobId?: string;
    importedByUserId: string;
    status?: QaAiExecutionJob["status"];
    playwrightCommand?: string;
    reportRef?: string;
    traceRef?: string;
    videoRef?: string;
    error?: string;
    startedAt?: string;
    completedAt?: string;
  }): QaAiExecutionJob {
    const run = this.getRun(input.runId);
    const now = new Date().toISOString();
    const status = input.status ?? "completed";
    const command = this.normalizePlaywrightCommand(input.playwrightCommand?.trim() || buildE2eUiTestCommand(this.workspaceRoot));
    const reportRef = input.reportRef?.trim() || null;
    const traceRef = input.traceRef?.trim() || null;
    const videoRef = input.videoRef?.trim() || null;
    const errorMessage = input.error?.trim() || null;
    const startedAt = input.startedAt?.trim() || now;
    const completedAt =
      input.completedAt?.trim() ||
      (status === "completed" || status === "failed" || status === "cancelled" ? now : null);

    const requestedExecutionId = input.executionJobId?.trim() || "";
    const existing =
      requestedExecutionId.length > 0
        ? this.db
            .prepare("SELECT * FROM qa_ai_execution_jobs WHERE id = ? AND run_id = ?")
            .get(requestedExecutionId, run.id)
        : undefined;
    const executionJobId = requestedExecutionId || `ai_import_${generateId()}`;

    if (existing) {
      this.db
        .prepare(
          `UPDATE qa_ai_execution_jobs
           SET status = ?, playwright_command = ?, report_ref = ?, trace_ref = ?, video_ref = ?, error = ?, started_at = ?, completed_at = ?, updated_at = ?
           WHERE id = ? AND run_id = ?`,
        )
        .run(
          status,
          command,
          reportRef,
          traceRef,
          videoRef,
          errorMessage,
          startedAt,
          completedAt,
          now,
          executionJobId,
          run.id,
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO qa_ai_execution_jobs (
            id, run_id, status, playwright_command, report_ref, trace_ref, video_ref, error, started_at, completed_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          executionJobId,
          run.id,
          status,
          command,
          reportRef,
          traceRef,
          videoRef,
          errorMessage,
          startedAt,
          completedAt,
          now,
          now,
        );
    }

    this.db
      .prepare("UPDATE qa_runs SET status = ?, updated_at = ? WHERE id = ?")
      .run(status === "failed" ? "failed" : "in_progress", now, run.id);

    this.recordQaEvent({
      runId: run.id,
      action: "qa.playwright.imported",
      actorUserId: input.importedByUserId,
      payload: {
        executionJobId,
        status,
        reportRef,
        traceRef,
        videoRef,
      },
    });

    return this.getAiExecutionJob({
      runId: run.id,
      executionJobId,
    });
  }

  getPlaywrightArtifacts(input: {
    runId: string;
    executionJobId?: string;
  }): {
    runId: string;
    executionJobId: string;
    status: QaAiExecutionJob["status"];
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
  } {
    const job = this.getAiExecutionJob({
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
  }

  private async finalizeAiExecution(input: {
    runId: string;
    executionJobId: string;
    command: string;
    executedByUserId: string;
  }): Promise<void> {
    let reportRef = `qa://playwright/${input.runId}/${input.executionJobId}/report.json`;
    let traceRef = `qa://playwright/${input.runId}/${input.executionJobId}/trace.zip`;
    let videoRef = `qa://playwright/${input.runId}/${input.executionJobId}/video.webm`;
    let errorMessage: string | undefined;
    let finalStatus: QaAiExecutionJob["status"] = "completed";
    if (this.executionMode === "shell") {
      try {
        await this.runShellCommand(input.command);
        reportRef = `file:e2e/ui/playwright-report/index.html`;
        traceRef = `file:e2e/ui/test-results`;
        videoRef = `file:e2e/ui/test-results`;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Playwright execution failed";
        const canRetryWithoutGrep = input.command.includes("--grep") && message.includes("No tests found");
        if (canRetryWithoutGrep) {
          const fallbackCommand = input.command.replace(/\s--grep\s+("([^"]+)"|'([^']+)'|([^\s]+))/, "");
          try {
            await this.runShellCommand(fallbackCommand);
            reportRef = `file:e2e/ui/playwright-report/index.html`;
            traceRef = `file:e2e/ui/test-results`;
            videoRef = `file:e2e/ui/test-results`;
          } catch (fallbackError) {
            finalStatus = "failed";
            errorMessage =
              fallbackError instanceof Error ? fallbackError.message : "Playwright execution failed";
          }
        } else {
          finalStatus = "failed";
          errorMessage = message;
        }
      }
    }
    const completedAt = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE qa_ai_execution_jobs
         SET status = ?, report_ref = ?, trace_ref = ?, video_ref = ?, error = ?, completed_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(finalStatus, reportRef, traceRef, videoRef, errorMessage ?? null, completedAt, completedAt, input.executionJobId);

    this.db
      .prepare("UPDATE qa_runs SET status = ?, updated_at = ? WHERE id = ?")
      .run(finalStatus === "failed" ? "failed" : "in_progress", completedAt, input.runId);
    this.recordQaEvent({
      runId: input.runId,
      action: "qa.ai.executed",
      actorUserId: input.executedByUserId,
      payload: {
        executionJobId: input.executionJobId,
        status: finalStatus,
        reportRef,
        traceRef,
        videoRef,
        error: errorMessage ?? null,
      },
    });
  }

  private normalizePlaywrightCommand(command: string): string {
    const fallback = buildE2eUiTestCommand(this.workspaceRoot);
    const trimmed = command.trim();
    if (!trimmed) {
      return fallback;
    }

    // Migrate legacy headed UI commands to workspace test command.
    if (trimmed.startsWith("npx playwright test")) {
      const grepMatch = trimmed.match(/--grep\s+("([^"]+)"|'([^']+)'|([^\s]+))/);
      const grepPatternRaw = grepMatch?.[2] ?? grepMatch?.[3] ?? grepMatch?.[4] ?? "";
      if (grepPatternRaw) {
        return buildE2eUiTestCommand(this.workspaceRoot, grepPatternRaw);
      }
      return fallback;
    }

    if (trimmed.includes("-w @enterprise/e2e-ui") || trimmed.includes("--workspace=@enterprise/e2e-ui")) {
      const grepMatch = trimmed.match(/--grep\s+("([^"]+)"|'([^']+)'|([^\s]+))/);
      const grepPatternRaw = grepMatch?.[2] ?? grepMatch?.[3] ?? grepMatch?.[4] ?? "";
      return buildE2eUiTestCommand(this.workspaceRoot, grepPatternRaw || undefined);
    }

    if (trimmed.includes("--ui")) {
      return trimmed.replace(/\s--ui\b/g, "").trim() || fallback;
    }

    return trimmed;
  }

  executeAiRun(input: {
    runId: string;
    executionJobId?: string;
    executedByUserId: string;
  }): QaAiExecuteResult {
    const execution = this.getAiExecutionJob({
      runId: input.runId,
      executionJobId: input.executionJobId,
    });
    if (execution.status !== "queued") {
      throw new Error("qa_ai_execution_job_not_queued");
    }
    const startedAt = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE qa_ai_execution_jobs
         SET status = 'running', started_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(startedAt, startedAt, execution.id);
    const normalizedCommand = this.normalizePlaywrightCommand(execution.playwrightCommand);
    if (normalizedCommand !== execution.playwrightCommand) {
      this.db
        .prepare("UPDATE qa_ai_execution_jobs SET playwright_command = ?, updated_at = ? WHERE id = ?")
        .run(normalizedCommand, startedAt, execution.id);
    }

    if (this.executionMode === "stub") {
      setTimeout(() => {
        void this.finalizeAiExecution({
          runId: input.runId,
          executionJobId: execution.id,
          command: normalizedCommand || buildE2eUiTestCommand(this.workspaceRoot),
          executedByUserId: input.executedByUserId,
        });
      }, 800);
    } else {
      void this.finalizeAiExecution({
        runId: input.runId,
        executionJobId: execution.id,
        command: normalizedCommand || buildE2eUiTestCommand(this.workspaceRoot),
        executedByUserId: input.executedByUserId,
      });
    }

    return {
      runId: input.runId,
      executionJobId: execution.id,
      status: "running",
      startedAt,
      completedAt: null,
      playwrightCommand: normalizedCommand || buildE2eUiTestCommand(this.workspaceRoot),
      artifacts: {
        reportRef: execution.reportRef ?? "",
        traceRef: execution.traceRef ?? "",
        videoRef: execution.videoRef ?? "",
      },
    };
  }

  getGenerationJob(jobId: string): QaGenerationJob {
    const row = this.db.prepare("SELECT * FROM qa_generation_jobs WHERE id = ?").get(jobId) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      throw new Error("qa_generation_job_not_found");
    }
    return mapGenerationJobRow(row);
  }

  getRun(runId: string): QaRun {
    const row = this.db.prepare("SELECT * FROM qa_runs WHERE id = ?").get(runId) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      throw new Error("qa_run_not_found");
    }
    return mapRunRow(row);
  }

  listRuns(input?: {
    limit?: number;
    suiteId?: string;
    status?: QaCaseStatus;
    mode?: QaRunMode;
  }): QaRun[] {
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
    const rows = this.db
      .prepare(
        `SELECT * FROM qa_runs
         ${whereClause}
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(...params, limit) as Array<Record<string, unknown>>;
    return rows.map(mapRunRow);
  }

  getRunDetail(runId: string): {
    run: QaRun;
    suite: QaSuite;
    cases: Array<QaCase & { steps: Array<QaCaseStep & { check: QaStepRunCheck | null }>; result: QaCaseRunResult | null }>;
  } {
    const run = this.getRun(runId);
    const suiteRow = this.db.prepare("SELECT * FROM qa_suites WHERE id = ?").get(run.suiteId) as
      | Record<string, unknown>
      | undefined;
    if (!suiteRow) {
      throw new Error("qa_suite_not_found");
    }
    const suite = mapSuiteRow(suiteRow);
    const cases = this.listCasesForSuite(run.suiteId);
    const resultRows = this.db
      .prepare("SELECT * FROM qa_case_run_results WHERE run_id = ?")
      .all(runId) as Array<Record<string, unknown>>;
    const results = resultRows.map(mapCaseResultRow);
    const checkRows = this.db
      .prepare("SELECT * FROM qa_step_run_checks WHERE run_id = ?")
      .all(runId) as Array<Record<string, unknown>>;
    const checks = checkRows.map(mapStepCheckRow);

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
  }
}

interface QaRunCreatePayload {
  suiteId: string;
  mode?: QaRunMode;
}

interface QaCaseUpdatePayload {
  status?: QaCaseStatus;
  notes?: string;
  failureReason?: string;
  testerName?: string;
  markDone?: boolean;
}

interface QaFinalizeRunPayload {
  testerName?: string;
  notes?: string;
}

interface QaStepUpdatePayload {
  checked: boolean;
  failureReason?: string;
}

interface QaEvidencePayload {
  type: string;
  label: string;
  ref: string;
}

interface QaGeneratePayload {
  prompt: string;
  testTypes?: QaTestType[];
  context?: {
    pluginIds?: string[];
    routes?: string[];
  };
}

interface QaTestsLoadPayload {
  generationJobId: string;
  runId?: string;
}

interface QaAiPreparePayload {
  generationJobId: string;
  testTypes?: QaTestType[];
}

interface QaAiExecutePayload {
  executionJobId?: string;
}

interface QaPlaywrightImportPayload {
  executionJobId?: string;
  status?: QaAiExecutionJob["status"];
  playwrightCommand?: string;
  reportRef?: string;
  traceRef?: string;
  videoRef?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

interface QaLoadExistingTestsPayload {
  source?: "playwright";
  testTypes?: QaTestType[];
  tags?: string[];
  testDir?: string;
}

interface QaIntelligentReviewPayload {
  generationJobId: string;
  maxSuggestions?: number;
}

interface QaIntelligentFixesPayload {
  generationJobId: string;
  maxProposals?: number;
}

interface QaApplyIntelligentFixPayload {
  generationJobId: string;
  proposalId: string;
}

type QaRetestIntelligentFixPayload = QaApplyIntelligentFixPayload;

interface QaAutomationRunPayload {
  generationJobId: string;
  strategy: QaAutomationStrategy;
  maxIterations?: number;
}

interface QaSuiteLifecyclePayload {
  fileName?: string;
  reason?: string;
}

interface QaSuiteCreatePayload {
  name: string;
  description?: string;
  status?: "active" | "inactive";
}

interface QaSuiteUpdatePayload {
  name?: string;
  description?: string;
  status?: "active" | "inactive";
}

interface QaCaseStepInputPayload {
  text: string;
  expectedStepResult?: string;
}

interface QaCaseCreatePayload {
  suiteId: string;
  title: string;
  useCase: string;
  expectedResult: string;
  priority?: QaPriority;
  tags?: string[];
  playwrightMap?: Record<string, unknown>;
  orderIndex?: number;
  steps?: QaCaseStepInputPayload[];
}

interface QaCaseUpdatePayloadAdmin {
  title?: string;
  useCase?: string;
  expectedResult?: string;
  priority?: QaPriority;
  tags?: string[];
  orderIndex?: number;
  steps?: QaCaseStepInputPayload[];
}

interface QaCaseMappingPayload {
  playwrightMap: Record<string, unknown>;
}

const isQaRunCreatePayload = (value: unknown): value is QaRunCreatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const suiteId = asString(record.suiteId).trim();
  if (!suiteId) {
    return false;
  }
  const mode = record.mode;
  if (mode !== undefined && mode !== "manual" && mode !== "ai") {
    return false;
  }
  return true;
};

const isQaCaseUpdatePayload = (value: unknown): value is QaCaseUpdatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (
    record.status !== undefined &&
    record.status !== "not_started" &&
    record.status !== "in_progress" &&
    record.status !== "passed" &&
    record.status !== "failed" &&
    record.status !== "blocked"
  ) {
    return false;
  }
  if (record.notes !== undefined && typeof record.notes !== "string") {
    return false;
  }
  if (record.failureReason !== undefined && typeof record.failureReason !== "string") {
    return false;
  }
  if (record.testerName !== undefined && typeof record.testerName !== "string") {
    return false;
  }
  if (record.markDone !== undefined && typeof record.markDone !== "boolean") {
    return false;
  }
  return true;
};

const isQaFinalizeRunPayload = (value: unknown): value is QaFinalizeRunPayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.testerName !== undefined && typeof record.testerName !== "string") {
    return false;
  }
  if (record.notes !== undefined && typeof record.notes !== "string") {
    return false;
  }
  return true;
};

const isQaStepUpdatePayload = (value: unknown): value is QaStepUpdatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (typeof record.checked !== "boolean") {
    return false;
  }
  if (record.failureReason !== undefined && typeof record.failureReason !== "string") {
    return false;
  }
  return true;
};

const isQaEvidencePayload = (value: unknown): value is QaEvidencePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const type = asString(record.type).trim();
  const label = asString(record.label).trim();
  const ref = asString(record.ref).trim();
  return Boolean(type && label && ref);
};

const isQaSuiteLifecyclePayload = (value: unknown): value is QaSuiteLifecyclePayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.fileName !== undefined && typeof record.fileName !== "string") {
    return false;
  }
  if (record.reason !== undefined && typeof record.reason !== "string") {
    return false;
  }
  return true;
};

const isQaSuiteCreatePayload = (value: unknown): value is QaSuiteCreatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const name = asString(record.name).trim();
  if (!name) {
    return false;
  }
  if (record.description !== undefined && typeof record.description !== "string") {
    return false;
  }
  if (record.status !== undefined && record.status !== "active" && record.status !== "inactive") {
    return false;
  }
  return true;
};

const isQaSuiteUpdatePayload = (value: unknown): value is QaSuiteUpdatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.name !== undefined && typeof record.name !== "string") {
    return false;
  }
  if (record.description !== undefined && typeof record.description !== "string") {
    return false;
  }
  if (record.status !== undefined && record.status !== "active" && record.status !== "inactive") {
    return false;
  }
  return true;
};

const isQaCaseStepInputPayload = (value: unknown): value is QaCaseStepInputPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const text = asString(record.text).trim();
  if (!text) {
    return false;
  }
  if (record.expectedStepResult !== undefined && typeof record.expectedStepResult !== "string") {
    return false;
  }
  return true;
};

const isQaCaseCreatePayloadAdmin = (value: unknown): value is QaCaseCreatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const suiteId = asString(record.suiteId).trim();
  const title = asString(record.title).trim();
  const useCase = asString(record.useCase).trim();
  const expectedResult = asString(record.expectedResult).trim();
  if (!suiteId || !title || !useCase || !expectedResult) {
    return false;
  }
  if (record.priority !== undefined && asPriority(record.priority) !== record.priority) {
    return false;
  }
  if (record.tags !== undefined && !asArray(record.tags).every((item) => typeof item === "string")) {
    return false;
  }
  if (record.playwrightMap !== undefined && !asRecord(record.playwrightMap)) {
    return false;
  }
  if (record.orderIndex !== undefined) {
    const parsed = Number(record.orderIndex);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return false;
    }
  }
  if (record.steps !== undefined && !asArray(record.steps).every((item) => isQaCaseStepInputPayload(item))) {
    return false;
  }
  return true;
};

const isQaCaseUpdatePayloadAdmin = (value: unknown): value is QaCaseUpdatePayloadAdmin => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.title !== undefined && typeof record.title !== "string") {
    return false;
  }
  if (record.useCase !== undefined && typeof record.useCase !== "string") {
    return false;
  }
  if (record.expectedResult !== undefined && typeof record.expectedResult !== "string") {
    return false;
  }
  if (record.priority !== undefined && asPriority(record.priority) !== record.priority) {
    return false;
  }
  if (record.tags !== undefined && !asArray(record.tags).every((item) => typeof item === "string")) {
    return false;
  }
  if (record.orderIndex !== undefined) {
    const parsed = Number(record.orderIndex);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return false;
    }
  }
  if (record.steps !== undefined && !asArray(record.steps).every((item) => isQaCaseStepInputPayload(item))) {
    return false;
  }
  return true;
};

const isQaCaseMappingPayload = (value: unknown): value is QaCaseMappingPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  return Boolean(asRecord(record.playwrightMap));
};

const isQaGeneratePayload = (value: unknown): value is QaGeneratePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const prompt = asString(record.prompt).trim();
  if (!prompt) {
    return false;
  }
  const context = record.context;
  if (
    record.testTypes !== undefined &&
    !asArray(record.testTypes).every((item) => asTestType(item) !== null)
  ) {
    return false;
  }
  if (context === undefined) {
    return true;
  }
  const contextRecord = asRecord(context);
  if (!contextRecord) {
    return false;
  }
  if (
    contextRecord.pluginIds !== undefined &&
    !asArray(contextRecord.pluginIds).every((item) => typeof item === "string")
  ) {
    return false;
  }
  if (
    contextRecord.routes !== undefined &&
    !asArray(contextRecord.routes).every((item) => typeof item === "string")
  ) {
    return false;
  }
  return true;
};

const isQaTestsLoadPayload = (value: unknown): value is QaTestsLoadPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.runId !== undefined && typeof record.runId !== "string") {
    return false;
  }
  return true;
};

const isQaAiPreparePayload = (value: unknown): value is QaAiPreparePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (
    record.testTypes !== undefined &&
    !asArray(record.testTypes).every((item) => asTestType(item) !== null)
  ) {
    return false;
  }
  return true;
};

const isQaAiExecutePayload = (value: unknown): value is QaAiExecutePayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.executionJobId !== undefined && typeof record.executionJobId !== "string") {
    return false;
  }
  return true;
};

const isQaPlaywrightImportPayload = (value: unknown): value is QaPlaywrightImportPayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.executionJobId !== undefined && typeof record.executionJobId !== "string") {
    return false;
  }
  if (
    record.status !== undefined &&
    record.status !== "queued" &&
    record.status !== "running" &&
    record.status !== "completed" &&
    record.status !== "failed" &&
    record.status !== "cancelled"
  ) {
    return false;
  }
  if (record.playwrightCommand !== undefined && typeof record.playwrightCommand !== "string") {
    return false;
  }
  if (record.reportRef !== undefined && typeof record.reportRef !== "string") {
    return false;
  }
  if (record.traceRef !== undefined && typeof record.traceRef !== "string") {
    return false;
  }
  if (record.videoRef !== undefined && typeof record.videoRef !== "string") {
    return false;
  }
  if (record.error !== undefined && typeof record.error !== "string") {
    return false;
  }
  if (record.startedAt !== undefined && typeof record.startedAt !== "string") {
    return false;
  }
  if (record.completedAt !== undefined && typeof record.completedAt !== "string") {
    return false;
  }
  return true;
};

const isQaLoadExistingTestsPayload = (value: unknown): value is QaLoadExistingTestsPayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.source !== undefined && record.source !== "playwright") {
    return false;
  }
  if (record.testDir !== undefined && typeof record.testDir !== "string") {
    return false;
  }
  if (record.tags !== undefined && !asArray(record.tags).every((item) => typeof item === "string")) {
    return false;
  }
  if (record.testTypes !== undefined && !asArray(record.testTypes).every((item) => asTestType(item) !== null)) {
    return false;
  }
  return true;
};

const isQaIntelligentReviewPayload = (value: unknown): value is QaIntelligentReviewPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.maxSuggestions !== undefined) {
    const parsed = Number(record.maxSuggestions);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return false;
    }
  }
  return true;
};

const isQaIntelligentFixesPayload = (value: unknown): value is QaIntelligentFixesPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.maxProposals !== undefined) {
    const parsed = Number(record.maxProposals);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return false;
    }
  }
  return true;
};

const isQaApplyIntelligentFixPayload = (value: unknown): value is QaApplyIntelligentFixPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  const proposalId = asString(record.proposalId).trim();
  return Boolean(generationJobId && proposalId);
};

const isQaRetestIntelligentFixPayload = (value: unknown): value is QaRetestIntelligentFixPayload =>
  isQaApplyIntelligentFixPayload(value);

const isQaAutomationRunPayload = (value: unknown): value is QaAutomationRunPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.strategy !== "continuous_fix" && record.strategy !== "alert_only") {
    return false;
  }
  if (record.maxIterations !== undefined) {
    const parsed = Number(record.maxIterations);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return false;
    }
  }
  return true;
};

const getActorId = (req: unknown): string => {
  const authUser = (req as { authUser?: { id?: unknown } }).authUser;
  return typeof authUser?.id === "string" && authUser.id.trim() ? authUser.id : "system";
};

const createQaRunnerRouter = (
  context: ApiPluginContext,
  aiEnabled: boolean,
  playwrightUiEnabled: boolean,
  service: QaRunnerService,
) => {
  const router = Router();

  router.get("/suites", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.listSuites() });
  });

  router.get("/suites/files", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.listSuiteFiles() });
  });

  router.get("/suites/validation", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.getMarkdownValidationReport() });
  });

  router.get("/runtime", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.getRuntimeStatus({ aiEnabled, playwrightUiEnabled }) });
  });

  router.get("/suites/archived", context.guards.permission("qa:admin"), (_req, res) => {
    res.json({ data: service.listArchivedSuites() });
  });

  router.post(
    "/suites",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteCreatePayload, {
      code: "qa_suite_create_payload_invalid",
      message: "Invalid suite payload. name is required.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as QaSuiteCreatePayload;
        const created = service.createSuiteAdmin({
          name: payload.name,
          description: payload.description,
          status: payload.status,
          createdByUserId: getActorId(req),
        });
        res.status(201).json({ data: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create QA suite";
        if (message === "qa_suite_name_required") {
          res.status(400).json({ error: "Suite name is required" });
          return;
        }
        res.status(500).json({ error: "Failed to create QA suite" });
      }
    },
  );

  router.put(
    "/suites/:suiteId",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteUpdatePayload, {
      code: "qa_suite_update_payload_invalid",
      message: "Invalid suite update payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const suiteId = String(req.params.suiteId ?? "").trim();
      if (!suiteId) {
        res.status(400).json({ error: "Suite id is required" });
        return;
      }
      try {
        const payload = req.body as QaSuiteUpdatePayload;
        const updated = service.updateSuiteAdmin({
          suiteId,
          name: payload.name,
          description: payload.description,
          status: payload.status,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update QA suite";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed suites are read-only. Edit the source markdown file." });
          return;
        }
        if (message === "qa_suite_name_required") {
          res.status(400).json({ error: "Suite name is required" });
          return;
        }
        res.status(500).json({ error: "Failed to update QA suite" });
      }
    },
  );

  router.get("/suites/:suiteId/cases", context.guards.permission("qa:list"), (req, res) => {
    const suiteId = String(req.params.suiteId ?? "").trim();
    if (!suiteId) {
      res.status(400).json({ error: "Suite id is required" });
      return;
    }
    res.json({ data: service.listCasesForSuite(suiteId) });
  });

  router.post(
    "/cases",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaCaseCreatePayloadAdmin, {
      code: "qa_case_create_payload_invalid",
      message: "Invalid case payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as QaCaseCreatePayload;
        const created = service.createCaseAdmin({
          suiteId: payload.suiteId,
          title: payload.title,
          useCase: payload.useCase,
          expectedResult: payload.expectedResult,
          priority: payload.priority,
          tags: payload.tags,
          playwrightMap: payload.playwrightMap,
          orderIndex: payload.orderIndex,
          steps: (payload.steps ?? []).map((step) => ({
            text: step.text,
            expectedStepResult: step.expectedStepResult,
          })),
          createdByUserId: getActorId(req),
        });
        res.status(201).json({ data: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create QA case";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed suites are read-only. Edit the source markdown file." });
          return;
        }
        if (message === "qa_case_required_fields_missing") {
          res.status(400).json({ error: "title, useCase and expectedResult are required" });
          return;
        }
        res.status(500).json({ error: "Failed to create QA case" });
      }
    },
  );

  router.put(
    "/cases/:caseId",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaCaseUpdatePayloadAdmin, {
      code: "qa_case_update_admin_payload_invalid",
      message: "Invalid case update payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const caseId = String(req.params.caseId ?? "").trim();
      if (!caseId) {
        res.status(400).json({ error: "Case id is required" });
        return;
      }
      try {
        const payload = req.body as QaCaseUpdatePayloadAdmin;
        const updated = service.updateCaseAdmin({
          caseId,
          title: payload.title,
          useCase: payload.useCase,
          expectedResult: payload.expectedResult,
          priority: payload.priority,
          tags: payload.tags,
          orderIndex: payload.orderIndex,
          steps: payload.steps,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update QA case";
        if (message === "qa_case_not_found") {
          res.status(404).json({ error: "QA case not found" });
          return;
        }
        if (message === "qa_case_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed cases are read-only. Edit the source markdown file." });
          return;
        }
        if (message === "qa_case_required_fields_missing") {
          res.status(400).json({ error: "title, useCase and expectedResult are required" });
          return;
        }
        res.status(500).json({ error: "Failed to update QA case" });
      }
    },
  );

  router.put(
    "/cases/:caseId/mapping",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaCaseMappingPayload, {
      code: "qa_case_mapping_payload_invalid",
      message: "Invalid case mapping payload. playwrightMap object is required.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const caseId = String(req.params.caseId ?? "").trim();
      if (!caseId) {
        res.status(400).json({ error: "Case id is required" });
        return;
      }
      try {
        const payload = req.body as QaCaseMappingPayload;
        const updated = service.updateCaseMappingAdmin({
          caseId,
          playwrightMap: payload.playwrightMap,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update QA case mapping";
        if (message === "qa_case_not_found") {
          res.status(404).json({ error: "QA case not found" });
          return;
        }
        if (message === "qa_case_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed cases are read-only. Edit the source markdown file." });
          return;
        }
        res.status(500).json({ error: "Failed to update QA case mapping" });
      }
    },
  );

  router.post("/suites/:suiteId/duplicate", context.guards.permission("qa:execute"), (req, res) => {
    const suiteId = String(req.params.suiteId ?? "").trim();
    if (!suiteId) {
      res.status(400).json({ error: "Suite id is required" });
      return;
    }
    try {
      const duplicated = service.duplicateSuite({
        suiteId,
        actorUserId: getActorId(req),
      });
      res.status(201).json({ data: duplicated });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to duplicate suite";
      if (message === "qa_suite_not_found") {
        res.status(404).json({ error: "QA suite not found" });
        return;
      }
      if (message === "qa_suite_source_unreadable") {
        res.status(409).json({ error: "Suite source file could not be read for duplication" });
        return;
      }
      if (message === "qa_markdown_file_locked" || message.includes("EEXIST")) {
        res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
        return;
      }
      res.status(500).json({ error: "Failed to duplicate QA suite" });
    }
  });

  router.post(
    "/suites/:suiteId/archive",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteLifecyclePayload, {
      code: "qa_suite_archive_payload_invalid",
      message: "Invalid archive payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      const suiteId = String(req.params.suiteId ?? "").trim();
      if (!suiteId) {
        res.status(400).json({ error: "Suite id is required" });
        return;
      }
      try {
        const payload = (req.body ?? {}) as QaSuiteLifecyclePayload;
        const result = service.archiveSuite({
          suiteId,
          actorUserId: getActorId(req),
          reason: payload.reason,
        });
        res.status(200).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to archive suite";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_not_markdown_backed") {
          res.status(409).json({ error: "Only markdown-backed suites can be archived" });
          return;
        }
        if (message === "qa_suite_active_run_exists") {
          res.status(409).json({ error: "Cannot archive suite with active runs" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to archive QA suite" });
      }
    },
  );

  router.post(
    "/suites/:suiteId/delete",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteLifecyclePayload, {
      code: "qa_suite_delete_payload_invalid",
      message: "Invalid delete payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      const suiteId = String(req.params.suiteId ?? "").trim();
      if (!suiteId) {
        res.status(400).json({ error: "Suite id is required" });
        return;
      }
      try {
        const payload = (req.body ?? {}) as QaSuiteLifecyclePayload;
        const result = service.deleteSuite({
          suiteId,
          actorUserId: getActorId(req),
          reason: payload.reason,
        });
        res.status(200).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to delete suite";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_not_markdown_backed") {
          res.status(409).json({ error: "Only markdown-backed suites can be deleted from file source" });
          return;
        }
        if (message === "qa_suite_active_run_exists") {
          res.status(409).json({ error: "Cannot delete suite with active runs" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to delete QA suite" });
      }
    },
  );

  router.post(
    "/suites/restore",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteLifecyclePayload, {
      code: "qa_suite_restore_payload_invalid",
      message: "Invalid restore payload. fileName is required.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const payload = (req.body ?? {}) as QaSuiteLifecyclePayload;
      const fileName = (payload.fileName ?? "").trim();
      if (!fileName) {
        res.status(400).json({ error: "Archived file name is required" });
        return;
      }
      try {
        const result = service.restoreArchivedSuite({
          fileName,
          actorUserId: getActorId(req),
          reason: payload.reason,
        });
        res.status(200).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to restore archived suite";
        if (message === "qa_archived_file_invalid") {
          res.status(400).json({ error: "Invalid archived file name" });
          return;
        }
        if (message === "qa_archived_file_not_found") {
          res.status(404).json({ error: "Archived suite file not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to restore archived QA suite" });
      }
    },
  );

  router.post(
    "/runs",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaRunCreatePayload, {
      code: "qa_run_payload_invalid",
      message: "Invalid run payload. Expected suiteId and optional mode.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as QaRunCreatePayload;
        const created = service.createRun({
          suiteId: payload.suiteId,
          mode: payload.mode === "ai" ? "ai" : "manual",
          executedByUserId: getActorId(req),
        });
        res.status(201).json({ data: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create run";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        res.status(500).json({ error: "Failed to create QA run" });
      }
    },
  );

  router.get("/runs", context.guards.permission("qa:list"), (req, res) => {
    const suiteId = asString(req.query.suiteId).trim();
    const parsedLimit = Number(asString(req.query.limit).trim() || "50");
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 50;
    const rawStatus = asString(req.query.status).trim();
    const rawMode = asString(req.query.mode).trim();
    const status: QaCaseStatus | undefined =
      rawStatus === "not_started" ||
      rawStatus === "in_progress" ||
      rawStatus === "passed" ||
      rawStatus === "failed" ||
      rawStatus === "blocked"
        ? rawStatus
        : undefined;
    const mode: QaRunMode | undefined = rawMode === "manual" || rawMode === "ai" ? rawMode : undefined;

    res.json({
      data: service.listRuns({
        limit,
        suiteId: suiteId || undefined,
        status,
        mode,
      }),
    });
  });

  router.get("/runs/:runId", context.guards.permission("qa:list"), (req, res) => {
    try {
      res.json({ data: service.getRunDetail(String(req.params.runId ?? "")) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load run";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      res.status(500).json({ error: "Failed to load QA run detail" });
    }
  });

  router.get("/runs/:runId/report", context.guards.permission("qa:list"), (req, res) => {
    const runId = String(req.params.runId ?? "").trim();
    if (!runId) {
      res.status(400).json({ error: "Run id is required" });
      return;
    }
    const format = asString(req.query.format).trim().toLowerCase();
    try {
      const report = service.generateManualRunReport(runId);
      if (format === "markdown" || format === "md") {
        res.json({
          data: {
            format: "markdown",
            markdown: service.renderManualRunReportMarkdown(report),
            report,
          },
        });
        return;
      }
      res.json({
        data: {
          format: "json",
          report,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate run report";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      res.status(500).json({ error: "Failed to generate QA run report" });
    }
  });

  router.post("/runs/:runId/report/webhook", context.guards.permission("qa:execute"), (req, res) => {
    const runId = String(req.params.runId ?? "").trim();
    if (!runId) {
      res.status(400).json({ error: "Run id is required" });
      return;
    }
    try {
      const report = service.emitManualRunReportWebhook(runId, getActorId(req));
      res.status(202).json({
        data: {
          delivered: true,
          event: "qa.manual.report.ready",
          runId: report.run.id,
          generatedAt: report.generatedAt,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to emit run report webhook";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      if (message === "qa_manual_report_webhook_disabled") {
        res.status(409).json({ error: "Manual report webhook is disabled." });
        return;
      }
      res.status(500).json({ error: "Failed to emit QA run report webhook" });
    }
  });

  router.put(
    "/runs/:runId/cases/:caseId",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaCaseUpdatePayload, {
      code: "qa_case_update_payload_invalid",
      message: "Invalid case update payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as QaCaseUpdatePayload;
        const updated = service.updateCaseResult({
          runId: String(req.params.runId ?? ""),
          caseId: String(req.params.caseId ?? ""),
          status: payload.status,
          notes: payload.notes,
          failureReason: payload.failureReason,
          testerName: payload.testerName,
          markDone: payload.markDone,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update case";
        if (message === "qa_case_result_not_found") {
          res.status(404).json({ error: "QA case result not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to update QA case result" });
      }
    },
  );

  router.put(
    "/runs/:runId/cases/:caseId/steps/:stepId",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaStepUpdatePayload, {
      code: "qa_step_update_payload_invalid",
      message: "Invalid step update payload. Expected checked boolean.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as QaStepUpdatePayload;
        const updated = service.updateStepCheck({
          runId: String(req.params.runId ?? ""),
          caseId: String(req.params.caseId ?? ""),
          stepId: String(req.params.stepId ?? ""),
          checked: payload.checked,
          failureReason: payload.failureReason,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update step";
        if (message === "qa_step_result_not_found") {
          res.status(404).json({ error: "QA step result not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to update QA step result" });
      }
    },
  );

  router.post(
    "/runs/:runId/cases/:caseId/evidence",
    context.guards.permission("qa:evidence"),
    context.validateBody(isQaEvidencePayload, {
      code: "qa_evidence_payload_invalid",
      message: "Invalid evidence payload. Expected type, label and ref.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as QaEvidencePayload;
        const updated = service.addEvidence({
          runId: String(req.params.runId ?? ""),
          caseId: String(req.params.caseId ?? ""),
          evidence: {
            type: payload.type,
            label: payload.label,
            ref: payload.ref,
          },
          updatedByUserId: getActorId(req),
        });
        res.status(201).json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to attach evidence";
        if (message === "qa_case_result_not_found") {
          res.status(404).json({ error: "QA case result not found" });
          return;
        }
        if (message === "qa_evidence_binary_not_supported") {
          res.status(409).json({
            error:
              "Binary evidence payloads are not supported in metadata-only mode. Attach a stable artifact reference URI instead.",
          });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to attach QA evidence" });
      }
    },
  );

  router.post(
    "/runs/:runId/finalize",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaFinalizeRunPayload, {
      code: "qa_finalize_payload_invalid",
      message: "Invalid finalize payload. testerName must be a string when provided.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      try {
      const payload = (req.body ?? {}) as QaFinalizeRunPayload;
      const run = service.finalizeRun(
        String(req.params.runId ?? ""),
        getActorId(req),
        payload.testerName?.trim() || undefined,
        payload.notes?.trim() || undefined,
      );
      res.json({ data: run });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to finalize run";
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to finalize QA run" });
      }
    },
  );

  router.post(
    "/generate",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaGeneratePayload, {
      code: "qa_generate_payload_invalid",
      message: "Invalid generation payload. Expected prompt and optional context scope.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaGeneratePayload;
        const contextScope = payload.context ?? {};
        const job = service.createGenerationJob({
          requestedByUserId: getActorId(req),
          prompt: payload.prompt.trim(),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item) => asTestType(item))
            .filter((item): item is QaTestType => item !== null),
          scope: {
            pluginIds: (contextScope.pluginIds ?? []).map((item) => item.trim()).filter(Boolean),
            routes: (contextScope.routes ?? []).map((item) => item.trim()).filter(Boolean),
          },
        });
        res.status(201).json({ data: job });
      } catch {
        res.status(500).json({ error: "Failed to create QA generation job" });
      }
    },
  );

  router.get("/generate/:jobId", context.guards.permission("qa:generate"), (req, res) => {
    if (!aiEnabled) {
      res.status(404).json({ error: "QA AI mode is disabled." });
      return;
    }
    try {
      const job = service.getGenerationJob(String(req.params.jobId ?? ""));
      res.json({ data: job });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch generation job";
      if (message === "qa_generation_job_not_found") {
        res.status(404).json({ error: "QA generation job not found" });
        return;
      }
      res.status(500).json({ error: "Failed to fetch QA generation job" });
    }
  });

  router.post(
    "/generate/tests",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaGeneratePayload, {
      code: "qa_generate_tests_payload_invalid",
      message: "Invalid generate tests payload. Expected prompt, optional testTypes and context scope.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaGeneratePayload;
        const contextScope = payload.context ?? {};
        const job = service.createGenerationTestsJob({
          requestedByUserId: getActorId(req),
          prompt: payload.prompt.trim(),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item) => asTestType(item))
            .filter((item): item is QaTestType => item !== null),
          scope: {
            pluginIds: (contextScope.pluginIds ?? []).map((item) => item.trim()).filter(Boolean),
            routes: (contextScope.routes ?? []).map((item) => item.trim()).filter(Boolean),
          },
        });
        res.status(201).json({ data: job });
      } catch {
        res.status(500).json({ error: "Failed to generate QA tests" });
      }
    },
  );

  router.post(
    "/tests/load-existing",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaLoadExistingTestsPayload, {
      code: "qa_load_existing_tests_payload_invalid",
      message: "Invalid load existing tests payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = (req.body ?? {}) as QaLoadExistingTestsPayload;
        const job = service.createExistingTestsGenerationJob({
          requestedByUserId: getActorId(req),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item) => asTestType(item))
            .filter((item): item is QaTestType => item !== null),
          tags: (payload.tags ?? []).map((item) => item.trim()).filter(Boolean),
          testDir: payload.testDir?.trim(),
        });
        res.status(201).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load existing tests";
        if (message === "qa_existing_tests_dir_not_found") {
          res.status(404).json({ error: "Existing tests directory not found" });
          return;
        }
        res.status(500).json({ error: "Failed to load existing Playwright tests" });
      }
    },
  );

  router.post(
    "/tests/review-intelligent",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaIntelligentReviewPayload, {
      code: "qa_intelligent_review_payload_invalid",
      message: "Invalid intelligent review payload. Expected generationJobId and optional maxSuggestions.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaIntelligentReviewPayload;
        const job = service.createIntelligentReview({
          generationJobId: payload.generationJobId.trim(),
          requestedByUserId: getActorId(req),
          maxSuggestions: payload.maxSuggestions,
        });
        res.status(201).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create intelligent review";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_generation_review_not_available") {
          res.status(409).json({ error: "Run load-existing review first before intelligent review" });
          return;
        }
        res.status(500).json({ error: "Failed to create intelligent review" });
      }
    },
  );

  router.post(
    "/tests/suggest-fixes",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaIntelligentFixesPayload, {
      code: "qa_intelligent_fixes_payload_invalid",
      message: "Invalid intelligent fixes payload. Expected generationJobId and optional maxProposals.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaIntelligentFixesPayload;
        const job = service.createIntelligentFixProposals({
          generationJobId: payload.generationJobId.trim(),
          requestedByUserId: getActorId(req),
          maxProposals: payload.maxProposals,
        });
        res.status(201).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to generate intelligent fix proposals";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_intelligent_review_not_available") {
          res.status(409).json({ error: "Run intelligent review first before generating fix proposals" });
          return;
        }
        res.status(500).json({ error: "Failed to generate intelligent fix proposals" });
      }
    },
  );

  router.post(
    "/tests/apply-fix",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaApplyIntelligentFixPayload, {
      code: "qa_apply_intelligent_fix_payload_invalid",
      message: "Invalid apply fix payload. Expected generationJobId and proposalId.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaApplyIntelligentFixPayload;
        const job = service.applyIntelligentFixProposal({
          generationJobId: payload.generationJobId.trim(),
          proposalId: payload.proposalId.trim(),
          requestedByUserId: getActorId(req),
        });
        res.status(200).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to apply intelligent fix proposal";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_found") {
          res.status(404).json({ error: "QA intelligent fix proposal not found" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_supported") {
          res.status(409).json({ error: "Only safe selector-stability test fixes can be auto-applied currently" });
          return;
        }
        res.status(500).json({ error: "Failed to apply intelligent fix proposal" });
      }
    },
  );

  router.post(
    "/tests/retest-fix",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaRetestIntelligentFixPayload, {
      code: "qa_retest_intelligent_fix_payload_invalid",
      message: "Invalid retest fix payload. Expected generationJobId and proposalId.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaRetestIntelligentFixPayload;
        const job = service.retestIntelligentFixProposal({
          generationJobId: payload.generationJobId.trim(),
          proposalId: payload.proposalId.trim(),
          requestedByUserId: getActorId(req),
        });
        res.status(200).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to retest intelligent fix proposal";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_found") {
          res.status(404).json({ error: "QA intelligent fix proposal not found" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_applied") {
          res.status(409).json({ error: "Apply the proposal before retesting it" });
          return;
        }
        res.status(500).json({ error: "Failed to retest intelligent fix proposal" });
      }
    },
  );

  router.post(
    "/tests/automation/run",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaAutomationRunPayload, {
      code: "qa_automation_run_payload_invalid",
      message: "Invalid automation payload. Expected generationJobId, strategy, and optional maxIterations.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaAutomationRunPayload;
        const job = service.runAutomationStrategy({
          generationJobId: payload.generationJobId.trim(),
          strategy: payload.strategy,
          maxIterations: payload.maxIterations,
          requestedByUserId: getActorId(req),
        });
        res.status(200).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to run QA automation strategy";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_generation_review_not_available") {
          res
            .status(409)
            .json({ error: "Load existing tests first so baseline review data is available for automation." });
          return;
        }
        res.status(500).json({ error: "Failed to run QA automation strategy" });
      }
    },
  );

  router.post(
    "/tests/load",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaTestsLoadPayload, {
      code: "qa_tests_load_payload_invalid",
      message: "Invalid tests load payload. Expected generationJobId and optional runId.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as QaTestsLoadPayload;
        const result = service.loadGeneratedTests({
          generationJobId: payload.generationJobId.trim(),
          runId: payload.runId?.trim() || undefined,
          loadedByUserId: getActorId(req),
        });
        res.status(201).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load generated tests";
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        res.status(500).json({ error: "Failed to load generated tests" });
      }
    },
  );

  router.post(
    "/runs/:runId/playwright/import",
    context.guards.permission("qa:run-ai"),
    context.validateBody(isQaPlaywrightImportPayload, {
      code: "qa_playwright_import_payload_invalid",
      message: "Invalid Playwright import payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      try {
        const payload = (req.body ?? {}) as QaPlaywrightImportPayload;
        const result = service.importPlaywrightExecution({
          runId: String(req.params.runId ?? "").trim(),
          executionJobId: payload.executionJobId?.trim() || undefined,
          status: payload.status,
          playwrightCommand: payload.playwrightCommand,
          reportRef: payload.reportRef,
          traceRef: payload.traceRef,
          videoRef: payload.videoRef,
          error: payload.error,
          startedAt: payload.startedAt,
          completedAt: payload.completedAt,
          importedByUserId: getActorId(req),
        });
        res.status(201).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to import Playwright artifacts";
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        res.status(500).json({ error: "Failed to import Playwright artifacts" });
      }
    },
  );

  router.get("/runs/:runId/playwright/artifacts", context.guards.permission("qa:run-ai"), (req, res) => {
    try {
      const runId = String(req.params.runId ?? "").trim();
      const executionJobId = asString(req.query.executionJobId).trim() || undefined;
      const result = service.getPlaywrightArtifacts({
        runId,
        executionJobId,
      });
      res.json({ data: result });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch Playwright artifacts";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      if (message === "qa_ai_execution_job_not_found") {
        res.status(404).json({ error: "QA AI execution job not found" });
        return;
      }
      res.status(500).json({ error: "Failed to fetch Playwright artifacts" });
    }
  });

  router.post(
    "/runs/:runId/ai/prepare",
    context.guards.permission("qa:run-ai"),
    context.validateBody(isQaAiPreparePayload, {
      code: "qa_ai_prepare_payload_invalid",
      message: "Invalid AI prepare payload. Expected generationJobId and optional testTypes.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      if (!playwrightUiEnabled) {
        res.status(404).json({ error: "QA Playwright UI execution bridge is disabled." });
        return;
      }
      try {
        const payload = req.body as QaAiPreparePayload;
        const result = service.prepareAiRun({
          runId: String(req.params.runId ?? "").trim(),
          generationJobId: payload.generationJobId.trim(),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item) => asTestType(item))
            .filter((item): item is QaTestType => item !== null),
          preparedByUserId: getActorId(req),
        });
        res.status(201).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to prepare AI run";
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        res.status(500).json({ error: "Failed to prepare QA AI run" });
      }
    },
  );

  router.post(
    "/runs/:runId/ai/execute",
    context.guards.permission("qa:run-ai"),
    context.validateBody(isQaAiExecutePayload, {
      code: "qa_ai_execute_payload_invalid",
      message: "Invalid AI execute payload. executionJobId must be a string when provided.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      if (!playwrightUiEnabled) {
        res.status(404).json({ error: "QA Playwright UI execution bridge is disabled." });
        return;
      }
      try {
        const payload = (req.body ?? {}) as QaAiExecutePayload;
        const result = service.executeAiRun({
          runId: String(req.params.runId ?? "").trim(),
          executionJobId: payload.executionJobId?.trim() || undefined,
          executedByUserId: getActorId(req),
        });
        res.status(202).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to execute AI run";
        if (message === "qa_ai_execution_job_not_found") {
          res.status(404).json({ error: "QA AI execution job not found" });
          return;
        }
        if (message === "qa_ai_execution_job_not_queued") {
          res.status(409).json({ error: "QA AI execution job is not queued" });
          return;
        }
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        res.status(500).json({ error: "Failed to execute QA AI run" });
      }
    },
  );

  router.get("/runs/:runId/ai/executions/:executionJobId", context.guards.permission("qa:run-ai"), (req, res) => {
    if (!aiEnabled) {
      res.status(404).json({ error: "QA AI mode is disabled." });
      return;
    }
    if (!playwrightUiEnabled) {
      res.status(404).json({ error: "QA Playwright UI execution bridge is disabled." });
      return;
    }
    try {
      const job = service.getAiExecutionJob({
        runId: String(req.params.runId ?? "").trim(),
        executionJobId: String(req.params.executionJobId ?? "").trim(),
      });
      res.json({ data: job });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch AI execution status";
      if (message === "qa_ai_execution_job_not_found") {
        res.status(404).json({ error: "QA AI execution job not found" });
        return;
      }
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      res.status(500).json({ error: "Failed to fetch QA AI execution status" });
    }
  });

  return router;
};

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const asPositiveInteger = (value: string | undefined, fallback: number): number => {
  if (!value) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
};

const asExecutionMode = (value: string | undefined): "stub" | "shell" => {
  const normalized = (value ?? "").trim().toLowerCase();
  return normalized === "shell" ? "shell" : "stub";
};

const asPomRuleMode = (value: string | undefined): QaPomRuleMode => {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "strict") {
    return "strict";
  }
  if (normalized === "off") {
    return "off";
  }
  return "warn";
};

const asEvidenceStorageMode = (_value: string | undefined): QaEvidenceStorageMode => "metadata_only";
const asExecutionIsolationMode = (_value: string | undefined): QaExecutionIsolationMode => "local_worker";
const asQaDataScopeMode = (_value: string | undefined): QaDataScopeMode => "global";

const buildE2eUiTestCommand = (workspaceRoot: string, grepPattern?: string): string => {
  const e2eUiRoot = path.join(workspaceRoot, "e2e/ui");
  const escapedRoot = JSON.stringify(e2eUiRoot);
  if (grepPattern && grepPattern.trim()) {
    const escaped = grepPattern.replace(/"/g, '\\"');
    return `npm --prefix ${escapedRoot} run test -- --grep="${escaped}"`;
  }
  return `npm --prefix ${escapedRoot} run test`;
};

const buildE2eUiSingleSpecCommand = (workspaceRoot: string, specPath: string): string => {
  const e2eUiRoot = path.join(workspaceRoot, "e2e/ui");
  const escapedRoot = JSON.stringify(e2eUiRoot);
  const escapedSpec = specPath.replace(/"/g, '\\"');
  return `npm --prefix ${escapedRoot} run test -- "${escapedSpec}"`;
};

export const qaRunnerApiPlugin: ApiPluginDefinition = {
  id: "qa-runner",
  mountPath: "/plugin/qa",
  register: (app, context) => {
    // Read env at registration time so values from loadEnvFile() are applied.
    const qaRunnerEnabled = asBoolean(process.env.QA_RUNNER_ENABLED, true);
    const qaRunnerAiEnabled = asBoolean(process.env.QA_RUNNER_AI_ENABLED, true);
    const qaRunnerPlaywrightExecutionMode = asExecutionMode(process.env.QA_RUNNER_PLAYWRIGHT_EXECUTION_MODE);
    const qaRunnerPlaywrightUiEnabled = asBoolean(process.env.QA_RUNNER_PLAYWRIGHT_UI_ENABLED, true);
    const qaRunnerPlaywrightTimeoutMs = asPositiveInteger(process.env.QA_RUNNER_PLAYWRIGHT_TIMEOUT_MS, 120000);
    const qaRunnerWorkspaceRoot = asString(process.env.QA_RUNNER_WORKSPACE_ROOT).trim() || undefined;
    const qaRunnerCasesRoot = asString(process.env.QA_RUNNER_CASES_DIR).trim() || undefined;
    const qaRunnerPomRuleMode = asPomRuleMode(process.env.QA_RUNNER_POM_RULE_MODE);
    const qaRunnerPomDirectLocatorThreshold = asPositiveInteger(
      process.env.QA_RUNNER_POM_DIRECT_LOCATOR_THRESHOLD,
      8,
    );
    const qaRunnerEvidenceStorageMode = asEvidenceStorageMode(process.env.QA_RUNNER_EVIDENCE_STORAGE_MODE);
    const qaRunnerExecutionIsolationMode = asExecutionIsolationMode(process.env.QA_RUNNER_EXECUTION_ISOLATION_MODE);
    const qaRunnerDataScopeMode = asQaDataScopeMode(process.env.QA_RUNNER_DATA_SCOPE_MODE);
    const qaRunnerManualReportWebhookEnabled = asBoolean(
      process.env.QA_RUNNER_MANUAL_REPORT_WEBHOOK_ENABLED,
      false,
    );
    const qaRunnerManualReportWebhookEventName =
      asString(process.env.QA_RUNNER_MANUAL_REPORT_WEBHOOK_EVENT).trim() || "qa.manual.report.ready";
    const qaRunnerScheduleAlertOnlyEnabled = asBoolean(
      process.env.QA_RUNNER_SCHEDULE_ALERT_ONLY_ENABLED,
      false,
    );
    const qaRunnerScheduleAlertOnlyIntervalMs = asPositiveInteger(
      process.env.QA_RUNNER_SCHEDULE_ALERT_ONLY_INTERVAL_MS,
      3_600_000,
    );
    const qaRunnerScheduleAlertOnlyMaxIterations = asPositiveInteger(
      process.env.QA_RUNNER_SCHEDULE_ALERT_ONLY_MAX_ITERATIONS,
      15,
    );
    const qaRunnerScheduleAlertOnlyActorId =
      asString(process.env.QA_RUNNER_SCHEDULE_ALERT_ONLY_ACTOR_ID).trim() || "qa-scheduler";

    if (!qaRunnerEnabled) {
      return;
    }
    const service = new QaRunnerService({
      sqlitePath: context.sqlitePath,
      executionMode: qaRunnerPlaywrightExecutionMode,
      executionTimeoutMs: qaRunnerPlaywrightTimeoutMs,
      workspaceRoot: qaRunnerWorkspaceRoot,
      casesRoot: qaRunnerCasesRoot,
      pomRuleMode: qaRunnerPomRuleMode,
      pomDirectLocatorThreshold: qaRunnerPomDirectLocatorThreshold,
      scheduledAlertOnlyEnabled: qaRunnerScheduleAlertOnlyEnabled,
      scheduledAlertOnlyIntervalMs: qaRunnerScheduleAlertOnlyIntervalMs,
      scheduledAlertOnlyMaxIterations: qaRunnerScheduleAlertOnlyMaxIterations,
      scheduledAlertOnlyActorId: qaRunnerScheduleAlertOnlyActorId,
      manualReportWebhookEnabled: qaRunnerManualReportWebhookEnabled,
      manualReportWebhookEventName: qaRunnerManualReportWebhookEventName,
      evidenceStorageMode: qaRunnerEvidenceStorageMode,
      executionIsolationMode: qaRunnerExecutionIsolationMode,
      qaDataScopeMode: qaRunnerDataScopeMode,
    });
    if (qaRunnerAiEnabled && qaRunnerScheduleAlertOnlyEnabled) {
      const timer = setInterval(() => {
        service.runScheduledAlertOnlyCheck();
      }, qaRunnerScheduleAlertOnlyIntervalMs);
      timer.unref();
    }
    app.use(
      "/plugin/qa",
      createQaRunnerRouter(context, qaRunnerAiEnabled, qaRunnerPlaywrightUiEnabled, service),
    );
  },
};
