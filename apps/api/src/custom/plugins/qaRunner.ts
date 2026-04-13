import { DatabaseSync } from "node:sqlite";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ApiPluginDefinition } from "../../plugins/types";
import { emitWebhookEvent } from "./webhooks";
import {
  asArray,
  asPriority,
  asRecord,
  asRiskLevel,
  asString,
  asTestType,
  generateQaId,
  parseJsonEvidence,
  parseJsonRecord,
  parseJsonStringArray,
} from "../services/qaRunnerPrimitives";
import {
  mapQaCaseResultRow as mapCaseResultRow,
  mapQaCaseRow as mapCaseRow,
  mapQaRunRow as mapRunRow,
  mapQaStepCheckRow as mapStepCheckRow,
  mapQaStepRow as mapStepRow,
  mapQaSuiteRow as mapSuiteRow,
} from "../services/qaRunnerRowMappers";
import {
  mapQaAiExecutionJobRow as mapAiExecutionJobRow,
  mapQaGenerationJobRow as mapGenerationJobRow,
} from "../services/qaRunnerGenerationMappers";
import {
  buildE2eUiSingleSpecCommand,
  buildE2eUiTestCommand,
  readQaRunnerRuntimeConfig,
} from "../services/qaRunnerRuntimeConfig";
import {
  getQaSelectorRegistry,
  resolveQaButtonSelectors,
  resolveQaFieldSelectors,
} from "../services/qaRunnerSelectorRegistry";
import { createQaRunnerRouter } from "../services/qaRunnerRouter";
import {
  buildManualRunReport,
  renderManualRunReportMarkdown,
} from "../services/qaRunnerManualReports";
import {
  finalizeQaAiExecution,
  normalizeQaPlaywrightCommand,
} from "../services/qaRunnerAiExecution";
import {
  buildQaAiExecuteResult,
  markQaAiExecutionRunning,
} from "../services/qaRunnerAiExecute";
import {
  getQaAiExecutionJob,
  getQaAiExecutionJobById,
  getQaPlaywrightArtifacts,
} from "../services/qaRunnerAiJobs";
import { runQaShellCommand } from "../services/qaRunnerExecutionShell";
import {
  getQaRun,
  getQaRunDetail,
  listQaRuns,
} from "../services/qaRunnerRunQueries";
import { persistQaPlaywrightImport } from "../services/qaRunnerPlaywrightImport";
import {
  buildQaAiPrepareResult,
  persistQaAiPrepareExecutionJob,
} from "../services/qaRunnerAiPrepare";
import { getQaGenerationJob } from "../services/qaRunnerGenerationQueries";
import { loadQaGeneratedTests } from "../services/qaRunnerGeneratedTests";
import { createQaGenerationTestsJob } from "../services/qaRunnerGenerationTestsJob";
import { createQaGenerationJob } from "../services/qaRunnerGenerationJobCreate";
import {
  buildQaGeneratedTests,
  generateQaCasesFromPrompt,
  normalizeQaSelectedTestTypes,
} from "../services/qaRunnerGeneratedArtifacts";
import { createQaExistingTestsGenerationJob } from "../services/qaRunnerExistingTestsGeneration";
import {
  buildQaIntelligentReview,
  getQaSuggestionModelMetadata,
} from "../services/qaRunnerIntelligentReview";
import { buildQaIntelligentFixProposals } from "../services/qaRunnerIntelligentFixProposals";
import { applyQaIntelligentFixProposal } from "../services/qaRunnerIntelligentFixApply";
import { retestQaIntelligentFixProposal } from "../services/qaRunnerIntelligentFixRetest";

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

const generateId = generateQaId;

class QaRunnerService {
  private readonly db: DatabaseSync;
  private readonly executionMode: "stub" | "shell";
  private readonly executionTimeoutMs: number;
  private readonly workspaceRoot: string;
  private readonly casesRoot: string;
  private readonly playwrightUiUrl: string;
  private readonly e2eBaseUrl: string;
  private readonly e2eApiUrl: string;
  private readonly credentialsSource: string;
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
    playwrightUiUrl?: string;
    e2eBaseUrl?: string;
    e2eApiUrl?: string;
    credentialsSource?: string;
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
    this.playwrightUiUrl = asString(input.playwrightUiUrl).trim() || "http://127.0.0.1:9323";
    this.e2eBaseUrl = asString(input.e2eBaseUrl).trim() || "http://localhost:4173";
    this.e2eApiUrl = asString(input.e2eApiUrl).trim() || "http://localhost:4301";
    this.credentialsSource = asString(input.credentialsSource).trim() || "env:E2E_EMAIL/E2E_PASSWORD";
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
    playwrightUiUrl: string;
    e2eBaseUrl: string;
    e2eApiUrl: string;
    credentialsSource: string;
    usesXvfbWhenHeadless: boolean;
    selectorRegistry: {
      fields: Record<string, string[]>;
      buttons: Record<string, string[]>;
    };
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
      playwrightUiUrl: this.playwrightUiUrl,
      e2eBaseUrl: this.e2eBaseUrl,
      e2eApiUrl: this.e2eApiUrl,
      credentialsSource: this.credentialsSource,
      usesXvfbWhenHeadless: true,
      selectorRegistry: getQaSelectorRegistry(),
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
      playwrightMap?: Record<string, unknown>;
    }> = [
      {
        id: "qa-case-login",
        title: "Direct Login",
        useCase: "User signs in with valid credentials.",
        expectedResult: "User is redirected to Operations Home and session is active.",
        priority: "high",
        steps: ["Open /login", "Submit valid credentials", "Verify redirect off /login"],
        playwrightMap: {
          selectorRegistryVersion: "v1",
          selectors: {
            fields: {
              Email: resolveQaFieldSelectors("Email"),
              Password: resolveQaFieldSelectors("Password"),
            },
            buttons: {
              Login: resolveQaButtonSelectors("Login"),
            },
          },
        },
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
            ) VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?)`,
        )
        .run(
          testCase.id,
          suiteId,
          testCase.title,
          testCase.useCase,
          testCase.expectedResult,
          testCase.priority,
          JSON.stringify(testCase.playwrightMap ?? {}),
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
    return buildManualRunReport(detail, new Date().toISOString()) as QaManualRunReport;
  }

  renderManualRunReportMarkdown(report: QaManualRunReport): string {
    return renderManualRunReportMarkdown(report);
  }

  private generateCasesFromPrompt(input: {
    prompt: string;
    scope: { pluginIds?: string[]; routes?: string[] };
  }): { suiteName: string; cases: QaGeneratedCase[] } {
    return generateQaCasesFromPrompt(input) as { suiteName: string; cases: QaGeneratedCase[] };
  }

  private normalizeTestTypes(types: QaTestType[] | undefined): QaTestType[] {
    return normalizeQaSelectedTestTypes({
      types,
      defaultType: "ui_functional",
    });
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
    const baseTagByType: Record<QaTestType, string> = {
      ui_functional: "@ui",
      visual_regression: "@visual",
      accessibility: "@a11y",
      integration_e2e: "@e2e",
      security: "@security",
    };
    return buildQaGeneratedTests({
      suiteName: input.suiteName,
      cases: input.cases,
      selectedTestTypes: input.selectedTestTypes,
      defaultTestType: "ui_functional",
      baseTagByType,
      slugify: (value) => this.slugify(value),
      createId: () => generateId(),
    }) as QaGeneratedTestArtifact[];
  }

  createExistingTestsGenerationJob(input: {
    requestedByUserId: string;
    selectedTestTypes?: QaTestType[];
    tags?: string[];
    testDir?: string;
  }): QaGenerationJob {
    return createQaExistingTestsGenerationJob<QaGenerationJob>({
      db: this.db,
      payload: input,
      normalizeTestTypes: (types) => this.normalizeTestTypes(types),
      slugify: (value) => this.slugify(value),
      createId: () => generateId(),
      createReviewIssueId: () => `qa_review_${generateId()}`,
      pomRuleMode: this.pomRuleMode,
      pomDirectLocatorThreshold: this.pomDirectLocatorThreshold,
      getGenerationJob: (jobId) => this.getGenerationJob(jobId),
      recordQaEvent: (event) => this.recordQaEvent(event as any),
      cwd: process.cwd(),
    });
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
    const intelligentReview = buildQaIntelligentReview({
      review: job.result.review,
      tests: job.result.tests ?? [],
      maxSuggestions,
      createSuggestionId: () => `qa_suggest_${generateId()}`,
      metadata: getQaSuggestionModelMetadata(process.env),
    }) as QaIntelligentReview;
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
    const intelligentFixProposals = buildQaIntelligentFixProposals<QaIntelligentFixProposal>({
      intelligentReview: job.result.intelligentReview,
      maxProposals,
      createFixId: () => `qa_fix_${generateId()}`,
      mapProposal: (proposal) => proposal as QaIntelligentFixProposal,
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

  applyIntelligentFixProposal(input: {
    generationJobId: string;
    proposalId: string;
    requestedByUserId: string;
  }): QaGenerationJob {
    return applyQaIntelligentFixProposal<QaIntelligentFixProposal, QaGenerationJob>({
      db: this.db,
      payload: input,
      getGenerationJob: (jobId) => this.getGenerationJob(jobId),
      mapUpdatedProposal: (proposal, update) =>
        ({
          ...proposal,
          status: update.status as QaIntelligentFixProposal["status"],
          appliedAt: update.appliedAt,
          applyError: update.applyError,
        }) as QaIntelligentFixProposal,
      recordQaEvent: (event) => this.recordQaEvent(event as any),
      cwd: process.cwd(),
    });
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
    return retestQaIntelligentFixProposal<QaIntelligentFixProposal, QaGenerationJob>({
      db: this.db,
      payload: input,
      getGenerationJob: (jobId) => this.getGenerationJob(jobId),
      buildRetestCommand: (proposal) => this.buildProposalRetestCommand(proposal),
      executionMode: this.executionMode,
      workspaceRoot: this.workspaceRoot,
      executionTimeoutMs: this.executionTimeoutMs,
      mapRetestedProposal: (proposal, update) =>
        ({
          ...proposal,
          retestStatus: update.retestStatus as QaIntelligentFixProposal["retestStatus"],
          retestAt: update.retestAt,
          retestError: update.retestError,
          retestCommand: update.retestCommand,
        }) as QaIntelligentFixProposal,
      recordQaEvent: (event) => this.recordQaEvent(event as any),
    });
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
    return createQaGenerationJob<QaTestType, QaGeneratedCase, QaGeneratedTestArtifact, QaGenerationJob>({
      db: this.db,
      payload: input,
      createJobId: () => generateId(),
      generateCasesFromPrompt: (payload) => this.generateCasesFromPrompt(payload),
      normalizeTestTypes: (types) => this.normalizeTestTypes(types),
      buildGeneratedTests: (payload) => this.buildGeneratedTests(payload),
      getGenerationJob: (jobId) => this.getGenerationJob(jobId),
      recordQaEvent: (event) => this.recordQaEvent(event as any),
    });
  }

  createGenerationTestsJob(input: {
    requestedByUserId: string;
    prompt: string;
    scope: { pluginIds?: string[]; routes?: string[] };
    selectedTestTypes?: QaTestType[];
  }): QaGenerationJob {
    return createQaGenerationTestsJob({
      payload: input,
      createGenerationJob: (payload) => this.createGenerationJob(payload),
      recordQaEvent: (event) => this.recordQaEvent(event as any),
    });
  }

  loadGeneratedTests(input: { generationJobId: string; loadedByUserId: string; runId?: string }): QaTestsLoadResult {
    return loadQaGeneratedTests<QaGeneratedTestArtifact>({
      generationJobId: input.generationJobId,
      loadedByUserId: input.loadedByUserId,
      runId: input.runId,
      getGenerationJob: (generationJobId) => this.getGenerationJob(generationJobId),
      ensureRunExists: (runId) => {
        this.getRun(runId);
      },
      recordQaEvent: (event) => this.recordQaEvent(event as any),
    });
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
    persistQaAiPrepareExecutionJob({
      db: this.db,
      runId: run.id,
      executionJobId,
      command,
      now,
    });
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
    return buildQaAiPrepareResult({
      runId: run.id,
      generationJobId: input.generationJobId,
      executionJobId,
      preparedAt: now,
      loadedCount: loaded.loadedCount,
      selectedTestTypes,
    }) as QaAiPrepareResult;
  }

  private getAiExecutionJobById(input: { runId: string; executionJobId: string }): QaAiExecutionJob {
    return getQaAiExecutionJobById(this.db, input, mapAiExecutionJobRow);
  }

  getAiExecutionJob(input: { runId: string; executionJobId?: string }): QaAiExecutionJob {
    return getQaAiExecutionJob(
      this.db,
      input,
      (runId) => {
        this.getRun(runId);
      },
      mapAiExecutionJobRow,
    );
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
    const command = normalizeQaPlaywrightCommand(
      this.workspaceRoot,
      input.playwrightCommand?.trim() || buildE2eUiTestCommand(this.workspaceRoot),
    );
    const reportRef = input.reportRef?.trim() || null;
    const traceRef = input.traceRef?.trim() || null;
    const videoRef = input.videoRef?.trim() || null;
    const errorMessage = input.error?.trim() || null;
    const startedAt = input.startedAt?.trim() || now;
    const completedAt =
      input.completedAt?.trim() ||
      (status === "completed" || status === "failed" || status === "cancelled" ? now : null);

    const { executionJobId } = persistQaPlaywrightImport({
      db: this.db,
      runId: run.id,
      requestedExecutionId: input.executionJobId?.trim() || "",
      now,
      status,
      command,
      reportRef,
      traceRef,
      videoRef,
      errorMessage,
      startedAt,
      completedAt,
      generateId,
    });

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
    return getQaPlaywrightArtifacts({
      runId: input.runId,
      executionJobId: input.executionJobId,
      getAiExecutionJob: (args) => this.getAiExecutionJob(args),
    });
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
    const normalizedCommand = normalizeQaPlaywrightCommand(this.workspaceRoot, execution.playwrightCommand);
    markQaAiExecutionRunning({
      db: this.db,
      executionId: execution.id,
      startedAt,
      originalCommand: execution.playwrightCommand,
      normalizedCommand,
    });

    if (this.executionMode === "stub") {
      setTimeout(() => {
        void finalizeQaAiExecution({
          db: this.db,
          runId: input.runId,
          executionJobId: execution.id,
          command: normalizedCommand || buildE2eUiTestCommand(this.workspaceRoot),
          executedByUserId: input.executedByUserId,
          executionMode: this.executionMode,
          runShellCommand: (command) =>
            runQaShellCommand(command, {
              cwd: this.workspaceRoot,
              timeoutMs: this.executionTimeoutMs,
            }),
          recordQaEvent: (event) => this.recordQaEvent(event),
        });
      }, 800);
    } else {
      void finalizeQaAiExecution({
        db: this.db,
        runId: input.runId,
        executionJobId: execution.id,
        command: normalizedCommand || buildE2eUiTestCommand(this.workspaceRoot),
        executedByUserId: input.executedByUserId,
        executionMode: this.executionMode,
        runShellCommand: (command) =>
          runQaShellCommand(command, {
            cwd: this.workspaceRoot,
            timeoutMs: this.executionTimeoutMs,
          }),
        recordQaEvent: (event) => this.recordQaEvent(event),
      });
    }

    return buildQaAiExecuteResult({
      runId: input.runId,
      startedAt,
      execution,
      command: normalizedCommand || buildE2eUiTestCommand(this.workspaceRoot),
    }) as QaAiExecuteResult;
  }

  getGenerationJob(jobId: string): QaGenerationJob {
    return getQaGenerationJob(this.db, jobId, mapGenerationJobRow);
  }

  getRun(runId: string): QaRun {
    return getQaRun(this.db, runId, mapRunRow);
  }

  listRuns(input?: {
    limit?: number;
    suiteId?: string;
    status?: QaCaseStatus;
    mode?: QaRunMode;
  }): QaRun[] {
    return listQaRuns(this.db, input, mapRunRow);
  }

  getRunDetail(runId: string): {
    run: QaRun;
    suite: QaSuite;
    cases: Array<QaCase & { steps: Array<QaCaseStep & { check: QaStepRunCheck | null }>; result: QaCaseRunResult | null }>;
  } {
    return getQaRunDetail({
      db: this.db,
      runId,
      getRun: (id) => this.getRun(id),
      listCasesForSuite: (suiteId) => this.listCasesForSuite(suiteId),
      mapSuiteRow,
      mapCaseResultRow,
      mapStepCheckRow,
    });
  }
}

export const qaRunnerApiPlugin: ApiPluginDefinition = {
  id: "qa-runner",
  mountPath: "/plugin/qa",
  register: (app, context) => {
    // Read env at registration time so values from loadEnvFile() are applied.
    const runtime = readQaRunnerRuntimeConfig(process.env);

    if (!runtime.enabled) {
      return;
    }
    const service = new QaRunnerService({
      sqlitePath: context.sqlitePath,
      executionMode: runtime.playwrightExecutionMode,
      executionTimeoutMs: runtime.playwrightTimeoutMs,
      workspaceRoot: runtime.workspaceRoot,
      casesRoot: runtime.casesRoot,
      playwrightUiUrl: runtime.playwrightUiUrl,
      e2eBaseUrl: runtime.e2eBaseUrl,
      e2eApiUrl: runtime.e2eApiUrl,
      credentialsSource: runtime.credentialsSource,
      pomRuleMode: runtime.pomRuleMode,
      pomDirectLocatorThreshold: runtime.pomDirectLocatorThreshold,
      scheduledAlertOnlyEnabled: runtime.scheduleAlertOnlyEnabled,
      scheduledAlertOnlyIntervalMs: runtime.scheduleAlertOnlyIntervalMs,
      scheduledAlertOnlyMaxIterations: runtime.scheduleAlertOnlyMaxIterations,
      scheduledAlertOnlyActorId: runtime.scheduleAlertOnlyActorId,
      manualReportWebhookEnabled: runtime.manualReportWebhookEnabled,
      manualReportWebhookEventName: runtime.manualReportWebhookEventName,
      evidenceStorageMode: runtime.evidenceStorageMode,
      executionIsolationMode: runtime.executionIsolationMode,
      qaDataScopeMode: runtime.qaDataScopeMode,
    });
    if (runtime.aiEnabled && runtime.scheduleAlertOnlyEnabled) {
      const timer = setInterval(() => {
        service.runScheduledAlertOnlyCheck();
      }, runtime.scheduleAlertOnlyIntervalMs);
      timer.unref();
    }
    app.use(
      "/plugin/qa",
      createQaRunnerRouter(context, runtime.aiEnabled, runtime.playwrightUiEnabled, service),
    );
  },
};
