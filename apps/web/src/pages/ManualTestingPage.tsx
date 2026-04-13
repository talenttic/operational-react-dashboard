import { useEffect, useMemo, useRef, useState } from "react";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import {
  addQaCaseEvidence,
  archiveQaSuite,
  applyQaFixProposal,
  createQaGeneratedTestsJob,
  createQaGenerationJob,
  createQaRun,
  deleteQaSuite,
  duplicateQaSuite,
  executeQaAiRun,
  fetchQaArchivedSuites,
  fetchQaAiExecutionStatus,
  fetchQaGenerationJob,
  fetchQaMarkdownValidation,
  fetchQaRuntimeStatus,
  fetchQaRunReport,
  fetchQaRuns,
  fetchQaRunDetail,
  fetchQaSuites,
  finalizeQaRun,
  generateQaFixProposals,
  loadQaExistingTests,
  loadQaGeneratedTests,
  prepareQaAiRun,
  retestQaFixProposal,
  restoreQaArchivedSuite,
  runQaAutomation,
  triggerQaRunReportWebhook,
  runQaIntelligentReview,
  updateQaCaseResult,
  updateQaStepCheck,
} from "../qa/api";
import type {
  QaAiExecuteResult,
  QaAiPrepareResult,
  QaCase,
  QaCaseStatus,
  QaGenerationJob,
  QaMarkdownValidationReport,
  QaRunDetail,
  QaRuntimeStatus,
  QaSuite,
  QaTestType,
  QaTestsLoadResult,
} from "../qa/types";

const QA_ACTIVE_EXECUTION_STORAGE_KEY = "qa_runner_active_execution_v1";

const statusPillClass = (status: QaCaseStatus): string => {
  if (status === "passed") return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
  if (status === "failed") return "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300";
  if (status === "blocked") return "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
  if (status === "in_progress") return "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300";
  return "bg-surface-200 text-ink-700 dark:bg-slate-800 dark:text-slate-300";
};

const isEnabled = (value: unknown, fallback: boolean): boolean => {
  if (typeof value !== "string") {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return fallback;
  }
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const formatDurationMinutes = (durationMs?: number): string => {
  const parsed = Number(durationMs ?? 0);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return "n/a";
  }
  const minutes = Math.max(1, Math.round(parsed / 60000));
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remainderMinutes = minutes % 60;
  if (remainderMinutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${remainderMinutes}m`;
};

type QaExecutionFailureCategory =
  | "infrastructure"
  | "selector"
  | "timing"
  | "assertion"
  | "permission"
  | "unknown";

interface QaExecutionFailureDiagnostics {
  category: QaExecutionFailureCategory;
  summary: string;
  suggestedActions: string[];
  autoFixSupported: boolean;
}

const classifyQaExecutionFailure = (rawError?: string | null): QaExecutionFailureDiagnostics | null => {
  const normalized = (rawError ?? "").trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (
    normalized.includes("econnrefused") ||
    normalized.includes("enotfound") ||
    normalized.includes("eaddrinuse") ||
    normalized.includes("process from config.webserver was not able to start") ||
    normalized.includes("operation not permitted") ||
    normalized.includes("xvfb") ||
    normalized.includes("database is locked") ||
    normalized.includes("playwright_spawn_failed")
  ) {
    return {
      category: "infrastructure",
      summary: "Infrastructure/runtime failure detected. Self-healing does not auto-edit infra.",
      suggestedActions: [
        "Verify web/api servers and required ports are available.",
        "Check CI/container permissions (IPC sockets, xvfb/headless dependencies).",
        "Validate env configuration (BASE_URL, E2E_API_URL, credentials, workspace paths).",
      ],
      autoFixSupported: false,
    };
  }
  if (normalized.includes("unauthorized") || normalized.includes("forbidden") || normalized.includes("permission")) {
    return {
      category: "permission",
      summary: "Auth or permission failure detected.",
      suggestedActions: [
        "Confirm test account credentials and role grants.",
        "Re-authenticate and retry execution after session refresh.",
      ],
      autoFixSupported: false,
    };
  }
  if (normalized.includes("timeout")) {
    return {
      category: "timing",
      summary: "Timing/ready-state failure detected.",
      suggestedActions: [
        "Add deterministic wait conditions before interaction/assertion.",
        "Confirm prerequisite UI states complete before advancing workflow steps.",
      ],
      autoFixSupported: true,
    };
  }
  if (normalized.includes("element(s) not found") || normalized.includes("locator") || normalized.includes("not found")) {
    return {
      category: "selector",
      summary: "Selector/locator drift detected.",
      suggestedActions: [
        "Prefer data-testid or resilient role/name fallbacks in page objects.",
        "Update stale labels/assertions to match current UI copy.",
      ],
      autoFixSupported: true,
    };
  }
  if (normalized.includes("expect(") || normalized.includes("assert")) {
    return {
      category: "assertion",
      summary: "Assertion mismatch detected.",
      suggestedActions: [
        "Review expected content/state against current product behavior.",
        "Adjust assertion target to stable contract fields.",
      ],
      autoFixSupported: true,
    };
  }
  return {
    category: "unknown",
    summary: "Execution failed with an unclassified error signature.",
    suggestedActions: [
      "Open trace/video and inspect first failing action in detail.",
      "Use Refresh Status to capture final failure details before retrying.",
    ],
    autoFixSupported: false,
  };
};

const buildAiExecutionConfirmationMessage = (runtimeStatus: QaRuntimeStatus | null): string => {
  const baseUrl = runtimeStatus?.e2eBaseUrl ?? "http://localhost:4173";
  const apiUrl = runtimeStatus?.e2eApiUrl ?? "http://localhost:4301";
  const credentialsSource = runtimeStatus?.credentialsSource ?? "env:E2E_EMAIL/E2E_PASSWORD";
  return [
    "Start AI checklist execution?",
    "",
    `Web Base URL: ${baseUrl}`,
    `API Base URL: ${apiUrl}`,
    `Credentials Source: ${credentialsSource}`,
    "",
    "This launches a real Playwright run and may change session/auth state.",
  ].join("\n");
};

const resolveExecutionArtifactHref = (artifactRef: string): string | null => {
  const trimmed = artifactRef.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/")) {
    return trimmed;
  }
  if (trimmed.startsWith("file:")) {
    const relative = trimmed.slice("file:".length).replace(/^\/+/, "");
    return `/${relative}`;
  }
  return null;
};

const quickFixForValidationCode = (code: string): string => {
  if (code === "filename.invalid_pattern") {
    return "Rename file to: YYYY-MM-DD__feature-name.md";
  }
  if (code === "suite.missing_title") {
    return "Add first line: # <Suite Name>";
  }
  if (code === "suite.missing_feature") {
    return "Add metadata line: feature: <feature-slug>";
  }
  if (code === "suite.missing_date") {
    return "Add metadata line: date: YYYY-MM-DD";
  }
  if (code === "suite.missing_cases") {
    return "Add at least one case section: ## [case-key] Case Title";
  }
  if (code === "case.missing_use_case") {
    return "Add: - Use Case: <scenario description>";
  }
  if (code === "case.missing_expected") {
    return "Add: - Expected: <expected outcome>";
  }
  if (code === "case.missing_steps_header") {
    return "Add section header: ### Steps";
  }
  if (code === "case.missing_steps") {
    return "Add checklist steps: - [ ] <step>";
  }
  if (code === "case.missing_functional_flow_instruction") {
    return "Add a step with functional action: navigate/open/click/submit/fill.";
  }
  if (code === "case.missing_console_check_instruction") {
    return "Add a step: verify browser console has no errors.";
  }
  if (code === "case.missing_network_check_instruction") {
    return "Add a step: verify network/API requests and failed calls.";
  }
  if (code === "case.missing_expected_verification_instruction") {
    return "Add a verification step: verify/assert expected result.";
  }
  return "Update markdown content to satisfy the required case template fields.";
};

const testProfileOptions: Array<{ id: QaTestType; label: string; description: string; details: string }> = [
  {
    id: "ui_functional",
    label: "UI Functional",
    description: "Core interaction and state behavior.",
    details: "Checks form actions, button flows, navigation outcomes, and success/error UI states.",
  },
  {
    id: "visual_regression",
    label: "Visual Regression",
    description: "Screenshot baseline checks.",
    details: "Captures and compares screenshots to detect layout, spacing, and style regressions.",
  },
  {
    id: "accessibility",
    label: "Accessibility",
    description: "A11y and semantic validation checks.",
    details: "Validates roles, labels, keyboard flow, and common WCAG accessibility assertions.",
  },
  {
    id: "integration_e2e",
    label: "Integration / E2E",
    description: "Cross-page and dependency flows.",
    details: "Verifies multi-step workflows across pages and integrations with backend dependencies.",
  },
  {
    id: "security",
    label: "Security Testing",
    description: "Auth, access, and security controls.",
    details: "Checks auth/session boundaries, permission enforcement, sensitive route protection, and secure failure behavior.",
  },
];

export const ManualTestingPage = () => {
  const aiModeEnabled = isEnabled(import.meta.env.VITE_QA_RUNNER_AI_ENABLED, true);
  const [mode, setMode] = useState<"manual" | "ai">("manual");
  const hideModeSwitch = false;
  return <ManualTestingPageContent aiModeEnabled={aiModeEnabled} mode={mode} setMode={setMode} hideModeSwitch={hideModeSwitch} />;
};

export const ManualOnlyTestingPage = () => {
  const aiModeEnabled = isEnabled(import.meta.env.VITE_QA_RUNNER_AI_ENABLED, true);
  return (
    <ManualTestingPageContent
      aiModeEnabled={aiModeEnabled}
      mode="manual"
      setMode={undefined}
      hideModeSwitch
    />
  );
};

export const AiOnlyTestingPage = () => {
  const aiModeEnabled = isEnabled(import.meta.env.VITE_QA_RUNNER_AI_ENABLED, true);
  return (
    <ManualTestingPageContent
      aiModeEnabled={aiModeEnabled}
      mode="ai"
      setMode={undefined}
      hideModeSwitch
    />
  );
};

type ManualTestingPageContentProps = {
  aiModeEnabled: boolean;
  mode: "manual" | "ai";
  setMode?: (mode: "manual" | "ai") => void;
  hideModeSwitch: boolean;
};

type CaseFilterMode = "incomplete" | "all" | "completed";
type QaDestructiveAction = "archive" | "delete";
type AiViewTab = "execute" | "generate" | "history";

const ManualTestingPageContent = ({
  aiModeEnabled,
  mode,
  setMode,
  hideModeSwitch,
}: ManualTestingPageContentProps) => {

  const [suites, setSuites] = useState<QaSuite[]>([]);
  const [selectedSuiteId, setSelectedSuiteId] = useState("");
  const [runDetail, setRunDetail] = useState<QaRunDetail | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [runNotes, setRunNotes] = useState("");
  const [testerName, setTesterName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [caseFilterMode, setCaseFilterMode] = useState<CaseFilterMode>("incomplete");
  const [autoLoadedSuiteId, setAutoLoadedSuiteId] = useState<string>("");
  const [archivedSuites, setArchivedSuites] = useState<
    Array<{ fileName: string; relativePath: string; suiteName: string; feature: string; date: string }>
  >([]);
  const [selectedArchivedFileName, setSelectedArchivedFileName] = useState<string>("");
  const [validationReport, setValidationReport] = useState<QaMarkdownValidationReport | null>(null);
  const [runHistory, setRunHistory] = useState<Array<{ id: string; status: QaCaseStatus; mode: "manual" | "ai"; createdAt: string; completedAt: string | null }>>([]);
  const [runHistoryLoading, setRunHistoryLoading] = useState(false);
  const [evidenceType, setEvidenceType] = useState("link");
  const [evidenceLabel, setEvidenceLabel] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");

  const [generatePrompt, setGeneratePrompt] = useState("");
  const [generatePlugins, setGeneratePlugins] = useState("");
  const [generateRoutes, setGenerateRoutes] = useState("");
  const [existingTestDir, setExistingTestDir] = useState("e2e/ui/tests");
  const [existingTags, setExistingTags] = useState("");
  const [generationJob, setGenerationJob] = useState<QaGenerationJob | null>(null);
  const [selectedTestTypes, setSelectedTestTypes] = useState<QaTestType[]>(["ui_functional"]);
  const [infoProfileId, setInfoProfileId] = useState<QaTestType | null>(null);
  const [loadResult, setLoadResult] = useState<QaTestsLoadResult | null>(null);
  const [prepareResult, setPrepareResult] = useState<QaAiPrepareResult | null>(null);
  const [executeResult, setExecuteResult] = useState<QaAiExecuteResult | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<QaRuntimeStatus | null>(null);
  const [runtimeLoading, setRuntimeLoading] = useState(false);
  const [runtimeAutoRefresh, setRuntimeAutoRefresh] = useState(false);
  const [showRuntimeDetails, setShowRuntimeDetails] = useState(false);
  const [showAdvancedActions, setShowAdvancedActions] = useState(false);
  const [aiViewTab, setAiViewTab] = useState<AiViewTab>("execute");
  const [destructiveModalAction, setDestructiveModalAction] = useState<QaDestructiveAction | null>(null);
  const [destructiveReason, setDestructiveReason] = useState("");
  const destructiveModalRef = useRef<HTMLDivElement | null>(null);
  const destructiveReasonRef = useRef<HTMLTextAreaElement | null>(null);
  const [aiPolling, setAiPolling] = useState(false);
  const [aiPollError, setAiPollError] = useState("");
  const [clockMs, setClockMs] = useState(() => Date.now());

  const selectedCase = useMemo<QaCase | null>(() => {
    if (!runDetail || !selectedCaseId) {
      return null;
    }
    return runDetail.cases.find((item) => item.id === selectedCaseId) ?? null;
  }, [runDetail, selectedCaseId]);

  const executionDiagnostics = useMemo(() => {
    const message = executeResult?.error || aiPollError;
    return classifyQaExecutionFailure(message);
  }, [executeResult?.error, aiPollError]);

  const healingActivitySummary = useMemo(() => {
    const proposals = generationJob?.result?.intelligentFixProposals ?? [];
    if (proposals.length === 0) {
      return null;
    }
    const applied = proposals.filter((item) => item.status === "applied");
    const failed = proposals.filter((item) => item.status === "failed");
    const retestPassed = proposals.filter((item) => item.retestStatus === "passed");
    const retestFailed = proposals.filter((item) => item.retestStatus === "failed");
    const affectedFiles = Array.from(new Set(applied.map((item) => item.filePath))).sort();
    return {
      total: proposals.length,
      appliedCount: applied.length,
      failedCount: failed.length,
      retestPassedCount: retestPassed.length,
      retestFailedCount: retestFailed.length,
      affectedFiles,
      latestAppliedAt: applied
        .map((item) => item.appliedAt || "")
        .filter(Boolean)
        .sort((a, b) => (a < b ? 1 : -1))[0] ?? null,
      recentApplied: applied.slice(0, 5),
    };
  }, [generationJob?.result?.intelligentFixProposals]);

  const filteredCases = useMemo<QaCase[]>(() => {
    if (!runDetail) {
      return [];
    }
    if (caseFilterMode === "all") {
      return runDetail.cases;
    }
    if (caseFilterMode === "completed") {
      return runDetail.cases.filter((item) => {
        const status = item.result?.status ?? "not_started";
        return status === "passed" || status === "failed" || status === "blocked";
      });
    }
    return runDetail.cases.filter((item) => {
      const status = item.result?.status ?? "not_started";
      return status === "not_started" || status === "in_progress";
    });
  }, [runDetail, caseFilterMode]);

  const playwrightUiBridgeEnabled = runtimeStatus?.playwrightUiEnabled ?? true;
  const selectedSuite = useMemo(
    () => suites.find((suite) => suite.id === selectedSuiteId) ?? null,
    [suites, selectedSuiteId],
  );

  const groupedValidationIssues = useMemo(() => {
    if (!validationReport?.issues?.length) {
      return [] as Array<{
        filePath: string;
        errorCount: number;
        warningCount: number;
        issues: QaMarkdownValidationReport["issues"];
      }>;
    }
    const groups = new Map<string, QaMarkdownValidationReport["issues"]>();
    for (const issue of validationReport.issues) {
      const existing = groups.get(issue.filePath) ?? [];
      existing.push(issue);
      groups.set(issue.filePath, existing);
    }
    return Array.from(groups.entries())
      .map(([filePath, issues]) => ({
        filePath,
        errorCount: issues.filter((issue) => issue.level === "error").length,
        warningCount: issues.filter((issue) => issue.level === "warning").length,
        issues: [...issues].sort((a, b) => a.line - b.line),
      }))
      .sort((a, b) => a.filePath.localeCompare(b.filePath));
  }, [validationReport]);

  const aiRunHistory = useMemo(
    () => runHistory.filter((run) => run.mode === "ai"),
    [runHistory],
  );

  const aiFlakinessDashboard = useMemo(() => {
    const chronological = [...aiRunHistory].reverse();
    if (chronological.length < 4) {
      return {
        hasData: false,
        reason: `Need at least 4 AI runs to calculate stability trends (currently ${chronological.length}).`,
      };
    }

    const transitions = chronological.slice(1).map((run, index) => ({
      previous: chronological[index]!,
      current: run,
    }));
    const unstableTransitions = transitions.filter(({ previous, current }) => previous.status !== current.status);
    const passAfterFailure = transitions.filter(
      ({ previous, current }) =>
        (previous.status === "failed" || previous.status === "blocked") && current.status === "passed",
    );
    const failAfterPass = transitions.filter(
      ({ previous, current }) =>
        previous.status === "passed" && (current.status === "failed" || current.status === "blocked"),
    );
    const completedRuns = chronological.filter(
      (run) => run.status === "passed" || run.status === "failed" || run.status === "blocked",
    );
    const failedOrBlockedRuns = completedRuns.filter((run) => run.status === "failed" || run.status === "blocked");
    const score = Math.max(
      0,
      Math.round(
        100 -
          (unstableTransitions.length / Math.max(1, transitions.length)) * 50 -
          (failAfterPass.length / Math.max(1, transitions.length)) * 50,
      ),
    );

    return {
      hasData: true,
      runCount: chronological.length,
      score,
      unstableTransitions: unstableTransitions.length,
      passAfterFailure: passAfterFailure.length,
      failAfterPass: failAfterPass.length,
      failureRatePercent: Math.round((failedOrBlockedRuns.length / Math.max(1, completedRuns.length)) * 100),
    };
  }, [aiRunHistory]);

  const loadSuites = async (): Promise<void> => {
    setLoading(true);
    setError("");
    try {
      const loadedSuites = await fetchQaSuites();
      setSuites(loadedSuites);
      if (loadedSuites.length > 0) {
        setSelectedSuiteId((prev) => prev || loadedSuites[0]!.id);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load QA suites");
    } finally {
      setLoading(false);
    }
  };

  const loadArchivedSuites = async (): Promise<void> => {
    try {
      const items = await fetchQaArchivedSuites();
      setArchivedSuites(items);
      setSelectedArchivedFileName((prev) =>
        prev && items.some((item) => item.fileName === prev) ? prev : (items[0]?.fileName ?? ""),
      );
    } catch {
      setArchivedSuites([]);
      setSelectedArchivedFileName("");
    }
  };

  const loadMarkdownValidation = async (): Promise<void> => {
    try {
      const report = await fetchQaMarkdownValidation();
      setValidationReport(report);
    } catch {
      setValidationReport(null);
    }
  };

  const loadRuntimeStatus = async (): Promise<void> => {
    setRuntimeLoading(true);
    try {
      const runtime = await fetchQaRuntimeStatus();
      setRuntimeStatus(runtime);
    } catch {
      setRuntimeStatus(null);
    } finally {
      setRuntimeLoading(false);
    }
  };

  const loadRunHistory = async (suiteIdOverride?: string): Promise<void> => {
    const suiteId = (suiteIdOverride ?? selectedSuiteId).trim();
    if (!suiteId) {
      setRunHistory([]);
      return;
    }
    setRunHistoryLoading(true);
    try {
      const runs = await fetchQaRuns({
        suiteId,
        limit: 20,
      });
      setRunHistory(
        runs.map((run) => ({
          id: run.id,
          status: run.status,
          mode: run.mode,
          createdAt: run.createdAt,
          completedAt: run.completedAt,
        })),
      );
    } catch {
      setRunHistory([]);
    } finally {
      setRunHistoryLoading(false);
    }
  };

  const reloadRunDetail = async (
    runId: string,
    options?: { preserveSelectedCase?: boolean },
  ): Promise<void> => {
    const detail = await fetchQaRunDetail(runId);
    setRunDetail(detail);
    const preserveSelectedCase = options?.preserveSelectedCase !== false;
    if (detail.cases.length > 0) {
      setSelectedCaseId((prev) => {
        if (!preserveSelectedCase) {
          return detail.cases[0]!.id;
        }
        return prev && detail.cases.some((item) => item.id === prev) ? prev : detail.cases[0]!.id;
      });
    } else {
      setSelectedCaseId("");
    }
  };

  const openRunFromHistory = async (runId: string, status: QaCaseStatus): Promise<void> => {
    setBusy(true);
    setError("");
    try {
      if (status === "passed" || status === "failed" || status === "blocked") {
        setCaseFilterMode("all");
      }
      await reloadRunDetail(runId, { preserveSelectedCase: false });
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : "Failed to open run from history");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void loadSuites();
    void loadRuntimeStatus();
    void loadArchivedSuites();
    void loadMarkdownValidation();
    try {
      const raw = localStorage.getItem(QA_ACTIVE_EXECUTION_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as { executeResult?: QaAiExecuteResult };
      if (!parsed.executeResult) {
        return;
      }
      setExecuteResult(parsed.executeResult);
      if (
        parsed.executeResult.status === "queued" ||
        parsed.executeResult.status === "running"
      ) {
        setAiPolling(true);
      }
    } catch {
      // Ignore invalid persisted payload.
    }
  }, []);

  useEffect(() => {
    if (mode !== "ai" || !runtimeAutoRefresh) {
      return;
    }
    const timer = setInterval(() => {
      void loadRuntimeStatus();
    }, 30000);
    return () => clearInterval(timer);
  }, [mode, runtimeAutoRefresh]);

  useEffect(() => {
    if (!executeResult) {
      localStorage.removeItem(QA_ACTIVE_EXECUTION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(
      QA_ACTIVE_EXECUTION_STORAGE_KEY,
      JSON.stringify({
        executeResult,
        persistedAt: new Date().toISOString(),
      }),
    );
    if (
      executeResult.status === "completed" ||
      executeResult.status === "failed" ||
      executeResult.status === "cancelled"
    ) {
      localStorage.removeItem(QA_ACTIVE_EXECUTION_STORAGE_KEY);
    }
  }, [executeResult]);

  useEffect(() => {
    setCaseNotes(selectedCase?.result?.notes ?? "");
    setTesterName(selectedCase?.result?.testedBy ?? "");
  }, [selectedCase?.id, selectedCase?.result?.notes, selectedCase?.result?.testedBy]);

  useEffect(() => {
    if (!selectedSuiteId) {
      setRunHistory([]);
      return;
    }
    void loadRunHistory(selectedSuiteId);
  }, [selectedSuiteId]);

  useEffect(() => {
    setRunNotes(runDetail?.run.notes ?? "");
  }, [runDetail?.run.id, runDetail?.run.notes]);

  useEffect(() => {
    if (!runDetail) {
      return;
    }
    if (filteredCases.length === 0) {
      setSelectedCaseId("");
      return;
    }
    if (!selectedCaseId || !filteredCases.some((item) => item.id === selectedCaseId)) {
      setSelectedCaseId(filteredCases[0]!.id);
    }
  }, [runDetail, filteredCases, selectedCaseId]);

  useEffect(() => {
    if (mode !== "manual") {
      return;
    }
    if (loading || busy) {
      return;
    }
    if (!selectedSuiteId) {
      return;
    }
    if (runDetail && runDetail.run.suiteId === selectedSuiteId) {
      return;
    }
    if (autoLoadedSuiteId === selectedSuiteId) {
      return;
    }
    setAutoLoadedSuiteId(selectedSuiteId);
    void startRun();
  }, [mode, loading, busy, selectedSuiteId, runDetail, autoLoadedSuiteId]);

  useEffect(() => {
    if (!aiPolling) {
      return;
    }
    const timer = setInterval(() => {
      setClockMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [aiPolling]);

  useEffect(() => {
    if (!aiPolling || !executeResult) {
      return;
    }
    if (
      executeResult.status === "completed" ||
      executeResult.status === "failed" ||
      executeResult.status === "cancelled"
    ) {
      setAiPolling(false);
      return;
    }

    let cancelled = false;
    let inFlight = false;
    const poll = async (): Promise<void> => {
      if (cancelled || inFlight) {
        return;
      }
      inFlight = true;
      try {
        const status = await fetchQaAiExecutionStatus({
          runId: executeResult.runId,
          executionJobId: executeResult.executionJobId,
        });
        if (cancelled) {
          return;
        }
        const next: QaAiExecuteResult = {
          runId: status.runId,
          executionJobId: status.id,
          status: status.status,
          startedAt: status.startedAt,
          completedAt: status.completedAt,
          playwrightCommand: status.playwrightCommand,
          artifacts: {
            reportRef: status.reportRef ?? "",
            traceRef: status.traceRef ?? "",
            videoRef: status.videoRef ?? "",
          },
          error: status.error ?? undefined,
        };
        setExecuteResult(next);
        setAiPollError("");
        if (next.status === "completed" || next.status === "failed" || next.status === "cancelled") {
          setAiPolling(false);
          await reloadRunDetail(next.runId);
        }
      } catch (pollError) {
        if (!cancelled) {
          const message = pollError instanceof Error ? pollError.message : "Failed to refresh AI run status";
          setAiPollError(
            message.toLowerCase().includes("unauthorized")
              ? "Session expired while polling AI run status. Please sign in again, then reopen this run from history."
              : message,
          );
        }
      } finally {
        inFlight = false;
      }
    };

    void poll();
    const interval = setInterval(() => {
      void poll();
    }, 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [aiPolling, executeResult]);

  const startRun = async (forceNew: boolean = false): Promise<void> => {
    if (!selectedSuiteId) {
      setError("Select a suite before starting a run.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (!forceNew) {
        const existingRuns = await fetchQaRuns({
          suiteId: selectedSuiteId,
          mode: "manual",
          limit: 1,
        });
        const latestRun = existingRuns[0];
        if (latestRun?.id) {
          await reloadRunDetail(latestRun.id);
          await loadRunHistory(selectedSuiteId);
          return;
        }
      }
      const run = await createQaRun(selectedSuiteId, "manual");
      await reloadRunDetail(run.id);
      await loadRunHistory(selectedSuiteId);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Failed to start QA run");
    } finally {
      setBusy(false);
    }
  };

  const duplicateSuiteAction = async (): Promise<void> => {
    if (!selectedSuiteId) {
      setError("Select a suite before duplicating.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const duplicated = await duplicateQaSuite(selectedSuiteId);
      const loadedSuites = await fetchQaSuites();
      setSuites(loadedSuites);
      setSelectedSuiteId(duplicated.id);
      setRunDetail(null);
      setSelectedCaseId("");
      setAutoLoadedSuiteId("");
      await loadRunHistory(duplicated.id);
    } catch (duplicateError) {
      setError(duplicateError instanceof Error ? duplicateError.message : "Failed to duplicate suite");
    } finally {
      setBusy(false);
    }
  };

  const archiveSuiteAction = async (reason?: string): Promise<void> => {
    if (!selectedSuiteId) {
      setError("Select a suite before archiving.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await archiveQaSuite(selectedSuiteId, reason?.trim() || undefined);
      const loadedSuites = await fetchQaSuites();
      setSuites(loadedSuites);
      await loadArchivedSuites();
      await loadMarkdownValidation();
      const nextSuiteId = loadedSuites[0]?.id ?? "";
      setSelectedSuiteId(nextSuiteId);
      setRunDetail(null);
      setSelectedCaseId("");
      setAutoLoadedSuiteId("");
      await loadRunHistory(nextSuiteId);
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : "Failed to archive suite");
    } finally {
      setBusy(false);
    }
  };

  const deleteSuiteAction = async (reason?: string): Promise<void> => {
    if (!selectedSuiteId) {
      setError("Select a suite before deleting.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await deleteQaSuite(selectedSuiteId, reason?.trim() || undefined);
      const loadedSuites = await fetchQaSuites();
      setSuites(loadedSuites);
      await loadArchivedSuites();
      await loadMarkdownValidation();
      const nextSuiteId = loadedSuites[0]?.id ?? "";
      setSelectedSuiteId(nextSuiteId);
      setRunDetail(null);
      setSelectedCaseId("");
      setAutoLoadedSuiteId("");
      await loadRunHistory(nextSuiteId);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete suite");
    } finally {
      setBusy(false);
    }
  };

  const restoreArchivedSuiteAction = async (): Promise<void> => {
    if (!selectedArchivedFileName) {
      setError("Select an archived suite file to restore.");
      return;
    }
    const selected = archivedSuites.find((item) => item.fileName === selectedArchivedFileName);
    const confirmed = window.confirm(
      `Restore archived suite "${selected?.suiteName ?? selectedArchivedFileName}" back to active cases?`,
    );
    if (!confirmed) {
      return;
    }
    const reason = window.prompt("Restore reason (optional):", "") ?? "";
    setBusy(true);
    setError("");
    try {
      const restored = await restoreQaArchivedSuite({
        fileName: selectedArchivedFileName,
        reason: reason.trim() || undefined,
      });
      const loadedSuites = await fetchQaSuites();
      setSuites(loadedSuites);
      await loadArchivedSuites();
      await loadMarkdownValidation();
      if (restored.suiteId) {
        setSelectedSuiteId(restored.suiteId);
        await loadRunHistory(restored.suiteId);
      } else {
        setSelectedSuiteId(loadedSuites[0]?.id ?? "");
        await loadRunHistory(loadedSuites[0]?.id ?? "");
      }
      setRunDetail(null);
      setSelectedCaseId("");
      setAutoLoadedSuiteId("");
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : "Failed to restore archived suite");
    } finally {
      setBusy(false);
    }
  };

  const runGeneration = async (): Promise<void> => {
    const prompt = generatePrompt.trim();
    if (!prompt) {
      setError("Generation prompt is required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await createQaGenerationJob({
        prompt,
        testTypes: selectedTestTypes,
        context: {
          pluginIds: generatePlugins
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          routes: generateRoutes
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        },
      });
      const fresh = await fetchQaGenerationJob(created.id);
      setGenerationJob(fresh);
      setLoadResult(null);
      setPrepareResult(null);
      setExecuteResult(null);
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : "Failed to generate QA cases");
    } finally {
      setBusy(false);
    }
  };

  const runGenerateTests = async (): Promise<void> => {
    const prompt = generatePrompt.trim();
    if (!prompt) {
      setError("Generation prompt is required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await createQaGeneratedTestsJob({
        prompt,
        testTypes: selectedTestTypes,
        context: {
          pluginIds: generatePlugins
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          routes: generateRoutes
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        },
      });
      setGenerationJob(created);
      setLoadResult(null);
      setPrepareResult(null);
      setExecuteResult(null);
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : "Failed to generate QA tests");
    } finally {
      setBusy(false);
    }
  };

  const loadExistingSuiteAction = async (): Promise<void> => {
    setBusy(true);
    setError("");
    try {
      const job = await loadQaExistingTests({
        testTypes: selectedTestTypes,
        testDir: existingTestDir.trim() || undefined,
        tags: existingTags
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      });
      setGenerationJob(job);
      setLoadResult(null);
      setPrepareResult(null);
      setExecuteResult(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load existing test suite");
    } finally {
      setBusy(false);
    }
  };

  const runIntelligentReviewAction = async (): Promise<void> => {
    if (!generationJob) {
      setError("Load existing tests before running intelligent review.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const reviewed = await runQaIntelligentReview({
        generationJobId: generationJob.id,
        maxSuggestions: 5,
      });
      setGenerationJob(reviewed);
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : "Failed to run intelligent review");
    } finally {
      setBusy(false);
    }
  };

  const generateFixProposalsAction = async (): Promise<void> => {
    if (!generationJob) {
      setError("Run intelligent review before generating fix proposals.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await generateQaFixProposals({
        generationJobId: generationJob.id,
        maxProposals: 12,
      });
      setGenerationJob(updated);
    } catch (proposalError) {
      setError(proposalError instanceof Error ? proposalError.message : "Failed to generate fix proposals");
    } finally {
      setBusy(false);
    }
  };

  const applyFixProposalAction = async (proposalId: string): Promise<void> => {
    if (!generationJob) {
      setError("Generate fix proposals first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await applyQaFixProposal({
        generationJobId: generationJob.id,
        proposalId,
      });
      setGenerationJob(updated);
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : "Failed to apply fix proposal");
    } finally {
      setBusy(false);
    }
  };

  const retestFixProposalAction = async (proposalId: string): Promise<void> => {
    if (!generationJob) {
      setError("Apply proposal first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await retestQaFixProposal({
        generationJobId: generationJob.id,
        proposalId,
      });
      setGenerationJob(updated);
    } catch (retestError) {
      setError(retestError instanceof Error ? retestError.message : "Failed to retest fix proposal");
    } finally {
      setBusy(false);
    }
  };

  const runAutomationAction = async (strategy: "continuous_fix" | "alert_only"): Promise<void> => {
    if (!generationJob) {
      setError("Load existing tests before running automation.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await runQaAutomation({
        generationJobId: generationJob.id,
        strategy,
        maxIterations: strategy === "continuous_fix" ? 25 : undefined,
      });
      setGenerationJob(updated);
    } catch (automationError) {
      setError(automationError instanceof Error ? automationError.message : "Failed to run automation strategy");
    } finally {
      setBusy(false);
    }
  };

  const toggleTestType = (testType: QaTestType): void => {
    setSelectedTestTypes((prev) => {
      if (prev.includes(testType)) {
        const next = prev.filter((item) => item !== testType);
        return next.length > 0 ? next : ["ui_functional"];
      }
      return [...prev, testType];
    });
  };

  const loadGeneratedTestsAction = async (): Promise<void> => {
    if (!generationJob) {
      setError("Generate tests before loading.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await loadQaGeneratedTests({
        generationJobId: generationJob.id,
        runId: runDetail?.run.id,
      });
      setLoadResult(result);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load generated tests");
    } finally {
      setBusy(false);
    }
  };

  const prepareAiRunAction = async (): Promise<void> => {
    if (!generationJob) {
      setError("Generate tests before preparing AI run.");
      return;
    }
    if (!selectedSuiteId) {
      setError("Select a suite for AI execution.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let runId = runDetail?.run.id ?? "";
      if (!runId) {
        const run = await createQaRun(selectedSuiteId, "ai");
        runId = run.id;
        await reloadRunDetail(runId);
      }
      const prepared = await prepareQaAiRun({
        runId,
        generationJobId: generationJob.id,
        testTypes: selectedTestTypes,
      });
      setPrepareResult(prepared);
      setExecuteResult(null);
    } catch (prepareError) {
      setError(prepareError instanceof Error ? prepareError.message : "Failed to prepare AI run");
    } finally {
      setBusy(false);
    }
  };

  const executeAiRunAction = async (): Promise<void> => {
    if (!generationJob) {
      setError("Load or generate tests before executing.");
      return;
    }
    if (!window.confirm(buildAiExecutionConfirmationMessage(runtimeStatus))) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      let effectivePrepare = prepareResult;
      if (!effectivePrepare) {
        if (!selectedSuiteId) {
          setError("Select a suite for AI execution.");
          return;
        }
        let runId = runDetail?.run.id ?? "";
        if (!runId) {
          const run = await createQaRun(selectedSuiteId, "ai");
          runId = run.id;
          await reloadRunDetail(runId);
        }
        effectivePrepare = await prepareQaAiRun({
          runId,
          generationJobId: generationJob.id,
          testTypes: selectedTestTypes,
        });
        setPrepareResult(effectivePrepare);
      }

      const started = await executeQaAiRun({
        runId: effectivePrepare.runId,
        executionJobId: effectivePrepare.executionJobId,
      });
      setExecuteResult(started);
      setAiPollError("");
      setAiPolling(true);
    } catch (executeError) {
      setError(executeError instanceof Error ? executeError.message : "Failed to execute AI run");
      setAiPolling(false);
    } finally {
      setBusy(false);
    }
  };

  const setCaseStatus = async (status: QaCaseStatus): Promise<void> => {
    if (!runDetail || !selectedCase) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updateQaCaseResult(runDetail.run.id, selectedCase.id, {
        status,
        notes: caseNotes,
        failureReason: status === "failed" ? "Manual status set to failed." : "",
        testerName: testerName.trim() || undefined,
      });
      await reloadRunDetail(runDetail.run.id);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Failed to update case status");
    } finally {
      setBusy(false);
    }
  };

  const saveNotes = async (): Promise<void> => {
    if (!runDetail || !selectedCase) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updateQaCaseResult(runDetail.run.id, selectedCase.id, {
        notes: caseNotes,
        testerName: testerName.trim() || undefined,
      });
      await reloadRunDetail(runDetail.run.id);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to save notes");
    } finally {
      setBusy(false);
    }
  };

  const markCaseDone = async (): Promise<void> => {
    if (!runDetail || !selectedCase) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updateQaCaseResult(runDetail.run.id, selectedCase.id, {
        markDone: true,
        status: "passed",
        notes: caseNotes,
        testerName: testerName.trim() || undefined,
      });
      await reloadRunDetail(runDetail.run.id);
    } catch (doneError) {
      setError(doneError instanceof Error ? doneError.message : "Failed to mark case as done");
    } finally {
      setBusy(false);
    }
  };

  const toggleStep = async (stepId: string, checked: boolean): Promise<void> => {
    if (!runDetail || !selectedCase) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updateQaStepCheck(runDetail.run.id, selectedCase.id, stepId, checked);
      await reloadRunDetail(runDetail.run.id);
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Failed to update step check");
    } finally {
      setBusy(false);
    }
  };

  const addEvidence = async (): Promise<void> => {
    if (!runDetail || !selectedCase) {
      return;
    }
    const label = evidenceLabel.trim();
    const ref = evidenceRef.trim();
    if (!label || !ref) {
      setError("Evidence label and reference are required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await addQaCaseEvidence(runDetail.run.id, selectedCase.id, {
        type: evidenceType,
        label,
        ref,
      });
      setEvidenceLabel("");
      setEvidenceRef("");
      await reloadRunDetail(runDetail.run.id);
    } catch (evidenceError) {
      setError(evidenceError instanceof Error ? evidenceError.message : "Failed to add evidence");
    } finally {
      setBusy(false);
    }
  };

  const finalizeRun = async (): Promise<void> => {
    if (!runDetail) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await finalizeQaRun(runDetail.run.id, {
        testerName: testerName.trim() || undefined,
        notes: runNotes.trim() || undefined,
      });
      await reloadRunDetail(runDetail.run.id);
      await loadRunHistory(runDetail.run.suiteId);
    } catch (finalizeError) {
      setError(finalizeError instanceof Error ? finalizeError.message : "Failed to finalize run");
    } finally {
      setBusy(false);
    }
  };

  const downloadReportFile = (fileName: string, content: string, mimeType: string): void => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const downloadRunReportJson = async (): Promise<void> => {
    if (!runDetail) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const report = await fetchQaRunReport(runDetail.run.id, "json");
      const fileName = `${runDetail.run.id}-manual-report.json`;
      downloadReportFile(fileName, JSON.stringify(report.report, null, 2), "application/json");
    } catch (reportError) {
      setError(reportError instanceof Error ? reportError.message : "Failed to download JSON report");
    } finally {
      setBusy(false);
    }
  };

  const downloadRunReportMarkdown = async (): Promise<void> => {
    if (!runDetail) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const report = await fetchQaRunReport(runDetail.run.id, "markdown");
      const fileName = `${runDetail.run.id}-manual-report.md`;
      const markdown = report.markdown ?? "# QA Manual Run Report\n\n_No markdown report payload returned._\n";
      downloadReportFile(fileName, markdown, "text/markdown");
    } catch (reportError) {
      setError(reportError instanceof Error ? reportError.message : "Failed to download markdown report");
    } finally {
      setBusy(false);
    }
  };

  const sendRunReportWebhook = async (): Promise<void> => {
    if (!runDetail) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await triggerQaRunReportWebhook(runDetail.run.id);
    } catch (webhookError) {
      setError(webhookError instanceof Error ? webhookError.message : "Failed to send report webhook");
    } finally {
      setBusy(false);
    }
  };

  const openDestructiveModal = (action: QaDestructiveAction): void => {
    setDestructiveModalAction(action);
    setDestructiveReason("");
  };

  const closeDestructiveModal = (): void => {
    if (busy) {
      return;
    }
    setDestructiveModalAction(null);
    setDestructiveReason("");
  };

  const confirmDestructiveModal = async (): Promise<void> => {
    if (!destructiveModalAction) {
      return;
    }
    if (destructiveModalAction === "archive") {
      await archiveSuiteAction(destructiveReason);
    } else {
      await deleteSuiteAction(destructiveReason);
    }
    setDestructiveModalAction(null);
    setDestructiveReason("");
  };

  useEffect(() => {
    if (!destructiveModalAction) {
      return;
    }
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    destructiveReasonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!destructiveModalAction) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        closeDestructiveModal();
        return;
      }
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        void confirmDestructiveModal();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const modal = destructiveModalRef.current;
      if (!modal) {
        return;
      }
      const focusableElements = Array.from(
        modal.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("disabled") && element.tabIndex >= 0);
      if (focusableElements.length === 0) {
        return;
      }
      const first = focusableElements[0]!;
      const last = focusableElements[focusableElements.length - 1]!;
      const current = document.activeElement as HTMLElement | null;
      if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
        return;
      }
      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousActive?.focus();
    };
  }, [destructiveModalAction, busy]);

  return (
    <div className="space-y-8">
      <SectionHeader
        title="QA Runner"
        subtitle="Manual execution and AI-driven checklist generation."
        badges={["QA Runner", mode === "manual" ? "Manual Mode" : "AI Mode", "Phase 2"]}
      />

      {!hideModeSwitch || error ? (
        <SurfaceCard className="space-y-4 p-6">
          {!hideModeSwitch ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMode?.("manual")}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  mode === "manual"
                    ? "bg-brand-500 text-white"
                    : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"
                }`}
              >
                Manual Mode
              </button>
              <button
                type="button"
                onClick={() => setMode?.("ai")}
                disabled={!aiModeEnabled}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  mode === "ai"
                    ? "bg-brand-500 text-white"
                    : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"
                } disabled:opacity-60`}
              >
                AI Mode
              </button>
            </div>
          ) : null}

          {error ? (
            <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </p>
          ) : null}
        </SurfaceCard>
      ) : null}

      {mode === "ai" ? (
        <SurfaceCard className="space-y-4 p-6">
          {!aiModeEnabled ? (
            <p className="text-sm text-ink-600 dark:text-slate-300">
              AI mode is disabled (`VITE_QA_RUNNER_AI_ENABLED=false`).
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {([
                  { id: "execute", label: "Execute" },
                  { id: "generate", label: "Generate" },
                  { id: "history", label: "History & Insights" },
                ] as Array<{ id: AiViewTab; label: string }>).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAiViewTab(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                      aiViewTab === tab.id
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {aiViewTab === "execute" ? (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <p className="font-semibold">Self-Healing Status</p>
                  <p className="mt-1">
                    {executionDiagnostics
                      ? `Latest failure category: ${executionDiagnostics.category} · auto-fix ${
                          executionDiagnostics.autoFixSupported ? "supported" : "not supported"
                        }.`
                      : "No active failure diagnostics. Run tests to populate healing insights."}
                  </p>
                  {healingActivitySummary ? (
                    <>
                      <p className="mt-1">
                        Proposals {healingActivitySummary.total} · Applied {healingActivitySummary.appliedCount} · Retest
                        passed {healingActivitySummary.retestPassedCount} · Retest failed{" "}
                        {healingActivitySummary.retestFailedCount}
                      </p>
                      {healingActivitySummary.affectedFiles.length > 0 ? (
                        <p className="mt-1">
                          Files healed: <code>{healingActivitySummary.affectedFiles.join(", ")}</code>
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p className="mt-1">No healing proposals captured for the current AI job yet.</p>
                  )}
                </div>
              ) : null}

              {aiViewTab === "execute" ? (
                <div className="rounded-lg border border-surface-300 bg-surface-50 p-3 text-sm text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">Runtime Status</p>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 text-xs text-ink-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={runtimeAutoRefresh}
                        onChange={(event) => setRuntimeAutoRefresh(event.target.checked)}
                        className="h-3.5 w-3.5 rounded border-surface-300 text-brand-500 focus:ring-brand-500 dark:border-slate-700"
                      />
                      Auto-refresh (30s)
                    </label>
                    <button
                      type="button"
                      onClick={() => void loadRuntimeStatus()}
                      disabled={runtimeLoading}
                      className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                    >
                      {runtimeLoading ? "Refreshing..." : "Refresh Runtime"}
                    </button>
                  </div>
                </div>
                <p className="mt-1">
                  Runs execute in the background. Click <span className="font-semibold">Run Tests</span> to start one
                  execution cycle and stream status here.
                </p>
                <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                  Web target <code>{runtimeStatus?.e2eBaseUrl ?? "http://localhost:4173"}</code> · API target{" "}
                  <code>{runtimeStatus?.e2eApiUrl ?? "http://localhost:4301"}</code>.
                </p>
                <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                  Mode <span className="font-semibold">{runtimeStatus?.executionMode ?? "unknown"}</span> · Credentials{" "}
                  <code>{runtimeStatus?.credentialsSource ?? "env:E2E_EMAIL/E2E_PASSWORD"}</code> · UI bridge{" "}
                  <span className="font-semibold">{playwrightUiBridgeEnabled ? "enabled" : "disabled"}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => setShowRuntimeDetails((prev) => !prev)}
                  title="Shows full runtime/env configuration and advanced execution settings."
                  aria-label="Toggle technical runtime details"
                  className="mt-2 rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                >
                  {showRuntimeDetails ? "Hide Technical Runtime Details" : "Show Technical Runtime Details"}
                </button>
                {showRuntimeDetails ? (
                  <>
                    <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">
                      Current backend mode:{" "}
                      <span className="font-semibold">{runtimeStatus?.executionMode ?? "unknown"}</span>
                      {runtimeStatus?.executionMode === "shell"
                        ? " (real Playwright command execution)"
                        : " (simulated completion/stub mode)"}.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      To run real UI tests, set <code>QA_RUNNER_PLAYWRIGHT_EXECUTION_MODE=shell</code> and restart API.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Playwright UI bridge:{" "}
                      <span className="font-semibold">{playwrightUiBridgeEnabled ? "enabled" : "disabled"}</span>. Control
                      with <code>QA_RUNNER_PLAYWRIGHT_UI_ENABLED</code>.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Playwright UI URL: <code>{runtimeStatus?.playwrightUiUrl ?? "http://127.0.0.1:9323"}</code>.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Optional timeout: <code>QA_RUNNER_PLAYWRIGHT_TIMEOUT_MS</code> (current{" "}
                      {runtimeStatus?.executionTimeoutMs ?? "n/a"} ms).
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Runtime targets: Web <code>{runtimeStatus?.e2eBaseUrl ?? "http://localhost:4173"}</code> · API{" "}
                      <code>{runtimeStatus?.e2eApiUrl ?? "http://localhost:4301"}</code>.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Credentials source: <code>{runtimeStatus?.credentialsSource ?? "env:E2E_EMAIL/E2E_PASSWORD"}</code>.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Headless Linux support:{" "}
                      <span className="font-semibold">
                        {runtimeStatus?.usesXvfbWhenHeadless ? "xvfb-run auto-wrap enabled" : "disabled"}
                      </span>{" "}
                      when <code>DISPLAY</code> is missing.
                    </p>
                    {runtimeStatus?.selectorRegistry ? (
                      <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                        Selector registry: <code>{Object.keys(runtimeStatus.selectorRegistry.fields).join(", ")}</code>{" "}
                        fields · <code>{Object.keys(runtimeStatus.selectorRegistry.buttons).join(", ")}</code> buttons.
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Runner workspace root: <code>{runtimeStatus?.workspaceRoot ?? "auto-detected"}</code>. Set{" "}
                      <code>QA_RUNNER_WORKSPACE_ROOT</code> if your API process is started from a nested directory.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Manual case folder: <code>{runtimeStatus?.casesRoot ?? "docs/qa-cases"}</code>. Configure with{" "}
                      <code>QA_RUNNER_CASES_DIR</code> (relative to workspace root).
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Evidence storage: <code>{runtimeStatus?.evidenceStorageMode ?? "metadata_only"}</code>. Store only
                      artifact references (for example <code>qa://...</code> or <code>file:...</code>), not raw binary payloads.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Execution isolation: <code>{runtimeStatus?.executionIsolationMode ?? "local_worker"}</code> · QA data
                      scope: <code>{runtimeStatus?.qaDataScopeMode ?? "global"}</code>.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Extraction timing: <code>{runtimeStatus?.extractionTiming ?? "in_repo_until_v1"}</code> (QA runner
                      stays plugin-scoped in this repo through v1 template release).
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      POM rules: mode <code>{runtimeStatus?.pomRuleMode ?? "warn"}</code> with direct-locator threshold{" "}
                      <code>{runtimeStatus?.pomDirectLocatorThreshold ?? 8}</code>. Configure with{" "}
                      <code>QA_RUNNER_POM_RULE_MODE</code> and <code>QA_RUNNER_POM_DIRECT_LOCATOR_THRESHOLD</code>.
                    </p>
                    <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                      Scheduled alert-only checks:{" "}
                      <span className="font-semibold">
                        {runtimeStatus?.scheduledAlertOnlyEnabled ? "enabled" : "disabled"}
                      </span>
                      {runtimeStatus?.scheduledAlertOnlyEnabled ? (
                        <>
                          {" "}
                          every <code>{formatDurationMinutes(runtimeStatus?.scheduledAlertOnlyIntervalMs)}</code> (
                          <code>{runtimeStatus?.scheduledAlertOnlyIntervalMs ?? 3600000}ms</code>) as actor{" "}
                          <code>{runtimeStatus?.scheduledAlertOnlyActorId ?? "qa-scheduler"}</code>, max iterations{" "}
                          <code>{runtimeStatus?.scheduledAlertOnlyMaxIterations ?? 15}</code>.
                        </>
                      ) : (
                        <>
                          {" "}
                          Enable with <code>QA_RUNNER_SCHEDULE_ALERT_ONLY_ENABLED=true</code>.
                        </>
                      )}
                    </p>
                  </>
                ) : null}
                </div>
              ) : null}

              {aiViewTab === "generate" ? (
                <div>
                <label className="block text-sm font-semibold text-ink-800 dark:text-slate-200">Feature Use Case Prompt</label>
                <textarea
                  value={generatePrompt}
                  onChange={(event) => setGeneratePrompt(event.target.value)}
                  rows={4}
                  placeholder="Example: Trello -> AI/RAG -> InDesign -> Canto pipeline runs."
                  className="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <select
                  value={selectedSuiteId}
                  onChange={(event) => setSelectedSuiteId(event.target.value)}
                  className="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {suites.map((suite) => (
                    <option key={suite.id} value={suite.id}>
                      {suite.name}
                    </option>
                  ))}
                </select>
                {aiViewTab === "generate" ? (
                  <input
                    value={generatePlugins}
                    onChange={(event) => setGeneratePlugins(event.target.value)}
                    placeholder="plugin scope (comma separated)"
                    className="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                ) : null}
                {aiViewTab === "generate" ? (
                  <input
                    value={generateRoutes}
                    onChange={(event) => setGenerateRoutes(event.target.value)}
                    placeholder="route scope (comma separated)"
                    className="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                ) : null}
                <input
                  value={existingTestDir}
                  onChange={(event) => setExistingTestDir(event.target.value)}
                  placeholder="existing tests dir (e.g. e2e/ui/tests)"
                  className="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  value={existingTags}
                  onChange={(event) => setExistingTags(event.target.value)}
                  placeholder="existing suite tag filter (comma separated)"
                  className="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              {aiViewTab !== "history" ? (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {testProfileOptions.map((profile) => (
                  <label
                    key={profile.id}
                    className="flex items-start gap-2 rounded-lg border border-surface-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTestTypes.includes(profile.id)}
                      onChange={() => toggleTestType(profile.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span>
                      <span className="flex items-center gap-2">
                        <span className="block font-semibold text-ink-900 dark:text-white">{profile.label}</span>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            setInfoProfileId((prev) => (prev === profile.id ? null : profile.id));
                          }}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-surface-300 text-xs font-bold text-ink-700 dark:border-slate-600 dark:text-slate-200"
                          aria-label={`What is tested in ${profile.label}`}
                          title={`What is tested in ${profile.label}`}
                        >
                          i
                        </button>
                      </span>
                      <span className="block text-xs text-ink-600 dark:text-slate-300">{profile.description}</span>
                      {infoProfileId === profile.id ? (
                        <span className="mt-1 block rounded border border-surface-300 bg-surface-50 px-2 py-1 text-xs text-ink-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                          {profile.details}
                        </span>
                      ) : null}
                    </span>
                  </label>
                ))}
                </div>
              ) : null}

              {aiViewTab === "execute" ? (
                <div className="rounded-lg border border-surface-300 bg-surface-50 p-3 text-sm text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <p className="font-semibold">Beginner Workflow (Recommended)</p>
                <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                  Step 1 loads existing Playwright specs into QA context. Step 2 runs one AI execution job. Step 3 runs
                  one auto-fix/retest cycle and stops.
                </p>
                </div>
              ) : null}

              {aiViewTab === "execute" ? (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                <button
                  type="button"
                  onClick={() => void loadExistingSuiteAction()}
                  disabled={busy}
                  title="Loads existing Playwright specs from the configured test directory into the QA job context."
                  aria-label="Step 1: Load existing Playwright suite"
                  className="rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-60 dark:border-indigo-800 dark:text-indigo-300"
                >
                  1) Load Existing Suite
                </button>
                <button
                  type="button"
                  onClick={() => void executeAiRunAction()}
                  disabled={busy || !generationJob || !playwrightUiBridgeEnabled}
                  title="Prepares and starts one AI test execution job, then streams status and artifacts here."
                  aria-label="Step 2: Run tests with AI"
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  2) Run Tests (Prepare + Execute)
                </button>
                <button
                  type="button"
                  onClick={() => void runAutomationAction("continuous_fix")}
                  disabled={busy || !generationJob}
                  title="Runs one continuous auto-fix cycle: apply proposals, retest, then stop."
                  aria-label="Step 3: Run one-time auto-fix and retest"
                  className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300"
                >
                  3) Auto-Fix + Retest (One-Time)
                </button>
                </div>
              ) : null}

              {aiViewTab === "generate" ? (
                <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdvancedActions((prev) => !prev)}
                  title="Shows expert controls for manual phase-by-phase QA operations."
                  aria-label="Toggle advanced QA workflow actions"
                  className="rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                >
                  {showAdvancedActions ? "Hide Advanced Actions" : "Show Advanced Actions"}
                </button>
                <p className="text-xs text-ink-600 dark:text-slate-300">
                  Use advanced only if you need manual control of each phase.
                </p>
                </div>
              ) : null}

              {aiViewTab === "generate" && showAdvancedActions ? (
                <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void runGeneration()}
                  disabled={busy}
                  className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Generate Checklist
                </button>
                <button
                  type="button"
                  onClick={() => void runGenerateTests()}
                  disabled={busy}
                  className="rounded-lg border border-brand-300 px-3 py-2 text-sm font-semibold text-brand-700 disabled:opacity-60 dark:border-brand-700 dark:text-brand-300"
                >
                  Generate Tests (AI Draft)
                </button>
                <button
                  type="button"
                  onClick={() => void runIntelligentReviewAction()}
                  disabled={busy || !generationJob?.result?.review}
                  className="rounded-lg border border-violet-300 px-3 py-2 text-sm font-semibold text-violet-700 disabled:opacity-60 dark:border-violet-800 dark:text-violet-300"
                >
                  Intelligent Review
                </button>
                <button
                  type="button"
                  onClick={() => void generateFixProposalsAction()}
                  disabled={busy || !generationJob?.result?.intelligentReview}
                  className="rounded-lg border border-fuchsia-300 px-3 py-2 text-sm font-semibold text-fuchsia-700 disabled:opacity-60 dark:border-fuchsia-800 dark:text-fuchsia-300"
                >
                  Generate Fix Proposals
                </button>
                <button
                  type="button"
                  onClick={() => void loadGeneratedTestsAction()}
                  disabled={busy || !generationJob}
                  className="rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                >
                  Load Tests
                </button>
                <button
                  type="button"
                  onClick={() => void prepareAiRunAction()}
                  disabled={busy || !generationJob || !playwrightUiBridgeEnabled}
                  className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300"
                >
                  Prepare AI Run
                </button>
                <button
                  type="button"
                  onClick={() => void executeAiRunAction()}
                  disabled={busy || !generationJob || !playwrightUiBridgeEnabled}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Execute AI Run
                </button>
                <button
                  type="button"
                  onClick={() => void runAutomationAction("alert_only")}
                  disabled={busy || !generationJob}
                  className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300"
                >
                  Alert-Only Check
                </button>
                {generationJob ? (
                  <button
                    type="button"
                    onClick={() => void fetchQaGenerationJob(generationJob.id).then(setGenerationJob).catch(() => undefined)}
                    disabled={busy}
                    className="rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    Refresh Job
                  </button>
                ) : null}
                </div>
              ) : null}

              {generationJob && aiViewTab !== "execute" ? (
                <div className="space-y-3 rounded-lg border border-surface-300 p-4 dark:border-slate-700">
                  <p className="text-sm text-ink-700 dark:text-slate-200">
                    Job <code>{generationJob.id}</code> · status <span className="font-semibold">{generationJob.status}</span>
                  </p>
                  {generationJob.result?.tests ? (
                    <p className="text-xs text-ink-600 dark:text-slate-300">
                      Loaded tests: <span className="font-semibold">{generationJob.result.tests.length}</span>
                    </p>
                  ) : null}
                  {generationJob.result?.review ? (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                      <p className="font-semibold">
                        Existing Suite Review · Score {generationJob.result.review.score}/100
                      </p>
                      <p className="mt-1">
                        Reviewed files: {generationJob.result.review.reviewedFiles} · Discovered tests:{" "}
                        {generationJob.result.review.discoveredTests} · Loaded tests:{" "}
                        {generationJob.result.review.loadedTests}
                      </p>
                      <p className="mt-1">
                        Issues found: <span className="font-semibold">{generationJob.result.review.issueCount}</span>
                      </p>
                      {generationJob.result.review.issues.length > 0 ? (
                        <ul className="mt-2 list-disc pl-5">
                          {generationJob.result.review.issues.slice(0, 10).map((issue) => (
                            <li key={issue.id}>
                              <span className="font-semibold">[{issue.severity}]</span> {issue.message} ·{" "}
                              <code>
                                {issue.filePath}
                                {issue.line ? `:${issue.line}` : ""}
                              </code>{" "}
                              · Suggestion: {issue.suggestion}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                  {generationJob.result?.intelligentReview ? (
                    <div className="rounded-lg border border-violet-300 bg-violet-50 p-3 text-xs text-violet-900 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-violet-200">
                      <p className="font-semibold">
                        Intelligent Review · Score {generationJob.result.intelligentReview.score}/100
                      </p>
                      <p className="mt-1">{generationJob.result.intelligentReview.summary}</p>
                      <p className="mt-1">
                        Generated at <code>{generationJob.result.intelligentReview.generatedAt}</code>
                      </p>
                      <p className="mt-1">
                        Provider <code>{generationJob.result.intelligentReview.metadata.provider}</code> · Model{" "}
                        <code>{generationJob.result.intelligentReview.metadata.model}</code> · Mode{" "}
                        <code>{generationJob.result.intelligentReview.metadata.mode}</code>
                      </p>
                      <ul className="mt-2 list-disc pl-5">
                        {generationJob.result.intelligentReview.suggestions.map((item) => (
                          <li key={item.id}>
                            <span className="font-semibold">[{item.priority}]</span> {item.suggestion}{" "}
                            <span className="font-semibold">
                              (confidence {(item.confidence * 100).toFixed(0)}%)
                            </span>
                            {item.affectedFiles.length > 0 ? (
                              <>
                                {" "}
                                · Files: <code>{item.affectedFiles.slice(0, 3).join(", ")}</code>
                              </>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {generationJob.result?.intelligentFixProposals ? (
                    <div className="rounded-lg border border-fuchsia-300 bg-fuchsia-50 p-3 text-xs text-fuchsia-900 dark:border-fuchsia-900/50 dark:bg-fuchsia-950/30 dark:text-fuchsia-200">
                      <p className="font-semibold">
                        Fix Proposals · {generationJob.result.intelligentFixProposals.length} generated
                      </p>
                      {generationJob.result.intelligentFixProposals.length > 0 ? (
                        <ul className="mt-2 list-disc pl-5">
                          {generationJob.result.intelligentFixProposals.map((proposal) => (
                            <li key={proposal.id}>
                              <span className="font-semibold">[{proposal.priority}]</span> {proposal.title} ·{" "}
                              <code>{proposal.filePath}</code> · risk {proposal.risk} ·{" "}
                              {(proposal.confidence * 100).toFixed(0)}% · status{" "}
                              <span className="font-semibold">{proposal.status ?? "pending"}</span>
                              {proposal.appliedAt ? (
                                <>
                                  {" "}
                                  · applied <code>{proposal.appliedAt}</code>
                                </>
                              ) : null}
                              {proposal.applyError ? <> · error: {proposal.applyError}</> : null}
                              {proposal.retestStatus ? (
                                <>
                                  {" "}
                                  · retest <span className="font-semibold">{proposal.retestStatus}</span>
                                </>
                              ) : null}
                              {proposal.retestAt ? (
                                <>
                                  {" "}
                                  @ <code>{proposal.retestAt}</code>
                                </>
                              ) : null}
                              {proposal.retestError ? <> · retest error: {proposal.retestError}</> : null}
                              <pre className="mt-1 overflow-auto rounded border border-fuchsia-300 bg-white p-2 text-[11px] text-fuchsia-900 dark:border-fuchsia-800 dark:bg-slate-950 dark:text-fuchsia-200">
                                {proposal.diffPreview}
                              </pre>
                              <button
                                type="button"
                                onClick={() => void applyFixProposalAction(proposal.id)}
                                disabled={busy || proposal.status === "applied"}
                                className="mt-1 rounded border border-fuchsia-400 bg-white px-2 py-1 text-[11px] font-semibold text-fuchsia-800 disabled:opacity-60 dark:border-fuchsia-700 dark:bg-slate-900 dark:text-fuchsia-200"
                              >
                                Apply Proposal
                              </button>
                              <button
                                type="button"
                                onClick={() => void retestFixProposalAction(proposal.id)}
                                disabled={busy || proposal.status !== "applied"}
                                className="ml-2 mt-1 rounded border border-blue-400 bg-white px-2 py-1 text-[11px] font-semibold text-blue-800 disabled:opacity-60 dark:border-blue-700 dark:bg-slate-900 dark:text-blue-200"
                              >
                                Retest Proposal
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1">No proposal candidates were generated for this run.</p>
                      )}
                    </div>
                  ) : null}
                  {generationJob.result?.automation ? (
                    <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <p className="font-semibold">
                        Automation Summary · {generationJob.result.automation.strategy} · status{" "}
                        {generationJob.result.automation.status}
                      </p>
                      <p className="mt-1">{generationJob.result.automation.message}</p>
                      <p className="mt-1">
                        Iterations: {generationJob.result.automation.iterations} · Applied:{" "}
                        {generationJob.result.automation.appliedCount} · Retest passed:{" "}
                        {generationJob.result.automation.passedRetests} · Retest failed:{" "}
                        {generationJob.result.automation.failedRetests} · Remaining proposals:{" "}
                        {generationJob.result.automation.remainingProposals}
                      </p>
                      <p className="mt-1">
                        Started <code>{generationJob.result.automation.startedAt}</code> · Completed{" "}
                        <code>{generationJob.result.automation.completedAt}</code>
                      </p>
                    </div>
                  ) : null}

                  {generationJob.result ? (
                    <>
                      <p className="text-sm font-semibold text-ink-900 dark:text-white">{generationJob.result.suiteName}</p>
                      <div className="space-y-2">
                        {generationJob.result.cases.map((item, index) => (
                          <div key={`${item.title}-${index}`} className="rounded-lg border border-surface-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                            <p className="text-sm font-semibold text-ink-900 dark:text-white">{item.title}</p>
                            <p className="text-sm text-ink-600 dark:text-slate-300">{item.useCase}</p>
                            <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">Expected: {item.expectedResult}</p>
                            <div className="mt-2 space-y-1 text-xs text-ink-700 dark:text-slate-200">
                              {item.steps.map((step, stepIndex) => (
                                <label key={`${item.title}-step-${stepIndex}`} className="flex items-start gap-2">
                                  <input
                                    type="checkbox"
                                    disabled
                                    aria-hidden="true"
                                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-brand-600 opacity-60"
                                  />
                                  <span>{step}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : null}

                  {generationJob.error ? (
                    <p className="text-sm text-rose-700 dark:text-rose-300">{generationJob.error}</p>
                  ) : null}
                </div>
              ) : null}

              {aiViewTab === "execute" && loadResult ? (
                <div className="rounded-lg border border-surface-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900">
                  Loaded <span className="font-semibold">{loadResult.loadedCount}</span> generated tests at{" "}
                  <code>{loadResult.loadedAt}</code>.
                </div>
              ) : null}

              {aiViewTab === "execute" && prepareResult ? (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                  AI run prepared for <code>{prepareResult.runId}</code> with{" "}
                  <span className="font-semibold">{prepareResult.selectedTestTypes.join(", ")}</span>.
                </div>
              ) : null}

              {aiViewTab === "execute" && executeResult ? (
                <div
                  className={
                    executeResult.status === "failed"
                      ? "rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200"
                      : "rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200"
                  }
                >
                  <p>
                    AI run <span className="font-semibold">{executeResult.status}</span> for{" "}
                    <code>{executeResult.runId}</code>.
                    {aiPolling ? " Live updates enabled." : ""}
                  </p>
                  <p className="mt-1 text-xs">
                    Execution job: <code>{executeResult.executionJobId}</code>
                  </p>
                  <p className="mt-1 text-xs">
                    Started: <code>{executeResult.startedAt ?? "pending"}</code>
                    {executeResult.startedAt ? (
                      <>
                        {" "}
                        · Elapsed:{" "}
                        <code>
                          {Math.max(0, Math.floor((clockMs - new Date(executeResult.startedAt).getTime()) / 1000))}s
                        </code>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs">
                    Command: <code>{executeResult.playwrightCommand || "pending"}</code>
                  </p>
                  <p className="mt-2">
                    Artifacts: <code>{executeResult.artifacts.reportRef || "pending"}</code>,{" "}
                    <code>{executeResult.artifacts.traceRef || "pending"}</code>,{" "}
                    <code>{executeResult.artifacts.videoRef || "pending"}</code>
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {resolveExecutionArtifactHref(executeResult.artifacts.reportRef ?? "") ? (
                      <a
                        href={resolveExecutionArtifactHref(executeResult.artifacts.reportRef ?? "") ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-surface-300 px-2 py-1 font-semibold text-ink-700 hover:bg-surface-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Open Report
                      </a>
                    ) : null}
                    {resolveExecutionArtifactHref(executeResult.artifacts.traceRef ?? "") ? (
                      <a
                        href={resolveExecutionArtifactHref(executeResult.artifacts.traceRef ?? "") ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-surface-300 px-2 py-1 font-semibold text-ink-700 hover:bg-surface-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Open Trace
                      </a>
                    ) : null}
                    {resolveExecutionArtifactHref(executeResult.artifacts.videoRef ?? "") ? (
                      <a
                        href={resolveExecutionArtifactHref(executeResult.artifacts.videoRef ?? "") ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-surface-300 px-2 py-1 font-semibold text-ink-700 hover:bg-surface-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Open Video
                      </a>
                    ) : null}
                    {runtimeStatus?.playwrightUiUrl ? (
                      <a
                        href={runtimeStatus.playwrightUiUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-emerald-300 px-2 py-1 font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-900/50 dark:text-emerald-300 dark:hover:bg-emerald-950/20"
                      >
                        Open Playwright UI
                      </a>
                    ) : null}
                  </div>
                  {aiPollError ? <p className="mt-1 text-xs">Status warning: {aiPollError}</p> : null}
                  {executeResult.error ? <> · Error: {executeResult.error}</> : null}
                  {executionDiagnostics ? (
                    <div className="mt-3 rounded-lg border border-surface-300 bg-white p-3 text-xs text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <p className="font-semibold">
                        Execution Diagnostics · <span className="uppercase">{executionDiagnostics.category}</span>
                      </p>
                      <p className="mt-1">{executionDiagnostics.summary}</p>
                      <p className="mt-1">
                        Auto-fix support:{" "}
                        <span className="font-semibold">{executionDiagnostics.autoFixSupported ? "yes" : "no"}</span>
                      </p>
                      <ul className="mt-2 list-disc pl-5">
                        {executionDiagnostics.suggestedActions.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {healingActivitySummary ? (
                    <div className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <p className="font-semibold">Healing Activity</p>
                      <p className="mt-1">
                        Proposals: {healingActivitySummary.total} · Applied:{" "}
                        <span className="font-semibold">{healingActivitySummary.appliedCount}</span> · Failed:{" "}
                        <span className="font-semibold">{healingActivitySummary.failedCount}</span> · Retest passed:{" "}
                        <span className="font-semibold">{healingActivitySummary.retestPassedCount}</span> · Retest failed:{" "}
                        <span className="font-semibold">{healingActivitySummary.retestFailedCount}</span>
                      </p>
                      {healingActivitySummary.latestAppliedAt ? (
                        <p className="mt-1">
                          Last applied at <code>{healingActivitySummary.latestAppliedAt}</code>
                        </p>
                      ) : null}
                      {healingActivitySummary.affectedFiles.length > 0 ? (
                        <p className="mt-1">
                          Files healed: <code>{healingActivitySummary.affectedFiles.join(", ")}</code>
                        </p>
                      ) : null}
                      {healingActivitySummary.recentApplied.length > 0 ? (
                        <ul className="mt-2 list-disc pl-5">
                          {healingActivitySummary.recentApplied.map((proposal) => (
                            <li key={proposal.id}>
                              <code>{proposal.filePath}</code> · {proposal.title}
                              {proposal.retestStatus ? (
                                <>
                                  {" "}
                                  · retest <span className="font-semibold">{proposal.retestStatus}</span>
                                </>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAiPollError("");
                        setAiPolling(true);
                      }}
                      disabled={aiPolling || (executeResult.status !== "queued" && executeResult.status !== "running")}
                      className="mr-2 rounded-lg border border-emerald-300 px-2 py-1 text-xs font-semibold text-emerald-700 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300"
                    >
                      Resume Live Updates
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void fetchQaAiExecutionStatus({
                          runId: executeResult.runId,
                          executionJobId: executeResult.executionJobId,
                        })
                          .then((status) =>
                            setExecuteResult({
                              runId: status.runId,
                              executionJobId: status.id,
                              status: status.status,
                              startedAt: status.startedAt,
                              completedAt: status.completedAt,
                              playwrightCommand: status.playwrightCommand,
                              artifacts: {
                                reportRef: status.reportRef ?? "",
                                traceRef: status.traceRef ?? "",
                                videoRef: status.videoRef ?? "",
                              },
                              error: status.error ?? undefined,
                            }),
                          )
                          .catch((refreshError) =>
                            setAiPollError(refreshError instanceof Error ? refreshError.message : "Failed to refresh status"),
                          )
                      }
                      className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      Refresh Status
                    </button>
                  </div>
                </div>
              ) : null}

              {aiViewTab === "history" ? (
                <>
                  <div className="rounded-lg border border-surface-300 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
                    <p className="text-sm font-semibold text-ink-900 dark:text-white">Flakiness Dashboard</p>
                    {!aiFlakinessDashboard.hasData ? (
                      <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">{aiFlakinessDashboard.reason}</p>
                    ) : (
                      <>
                        <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                          AI run stability score <span className="font-semibold">{aiFlakinessDashboard.score}/100</span>{" "}
                          across <span className="font-semibold">{aiFlakinessDashboard.runCount}</span> runs.
                        </p>
                        <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
                          Unstable transitions {aiFlakinessDashboard.unstableTransitions} · Pass-after-failure{" "}
                          {aiFlakinessDashboard.passAfterFailure} · Fail-after-pass{" "}
                          {aiFlakinessDashboard.failAfterPass} · Failure rate{" "}
                          {aiFlakinessDashboard.failureRatePercent}%
                        </p>
                      </>
                    )}
                  </div>

                  <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <p className="font-semibold">Self-Healing Timeline</p>
                    {healingActivitySummary ? (
                      <>
                        <p className="mt-1 text-xs">
                          Proposals {healingActivitySummary.total} · Applied {healingActivitySummary.appliedCount} · Failed{" "}
                          {healingActivitySummary.failedCount} · Retest passed{" "}
                          {healingActivitySummary.retestPassedCount} · Retest failed{" "}
                          {healingActivitySummary.retestFailedCount}
                        </p>
                        {healingActivitySummary.latestAppliedAt ? (
                          <p className="mt-1 text-xs">
                            Last applied at <code>{healingActivitySummary.latestAppliedAt}</code>
                          </p>
                        ) : null}
                        {healingActivitySummary.affectedFiles.length > 0 ? (
                          <p className="mt-1 text-xs">
                            Files healed: <code>{healingActivitySummary.affectedFiles.join(", ")}</code>
                          </p>
                        ) : null}
                        {healingActivitySummary.recentApplied.length > 0 ? (
                          <ul className="mt-2 list-disc pl-5 text-xs">
                            {healingActivitySummary.recentApplied.map((proposal) => (
                              <li key={proposal.id}>
                                <code>{proposal.filePath}</code> · {proposal.title}
                                {proposal.retestStatus ? (
                                  <>
                                    {" "}
                                    · retest <span className="font-semibold">{proposal.retestStatus}</span>
                                  </>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </>
                    ) : (
                      <p className="mt-1 text-xs">No healing activity captured for current selection.</p>
                    )}
                  </div>

                  <div className="rounded-lg border border-surface-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                        AI Run History
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadRunHistory()}
                        disabled={busy || runHistoryLoading || !selectedSuiteId}
                        className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                      >
                        Refresh Runs
                      </button>
                    </div>
                    {runHistoryLoading ? (
                      <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">Loading runs...</p>
                    ) : aiRunHistory.length === 0 ? (
                      <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">No AI runs found for selected suite.</p>
                    ) : (
                      <div className="mt-2 max-h-64 space-y-2 overflow-auto">
                        {aiRunHistory.map((run) => (
                          <div
                            key={run.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            <div>
                              <p className="font-semibold text-ink-900 dark:text-white">
                                <code>{run.id}</code>
                              </p>
                              <p className="text-ink-600 dark:text-slate-300">
                                {run.status} · {new Date(run.createdAt).toLocaleString()}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void openRunFromHistory(run.id, run.status)}
                              disabled={busy}
                              className="rounded-lg border border-brand-300 px-2 py-1 text-xs font-semibold text-brand-700 disabled:opacity-60 dark:border-brand-700 dark:text-brand-300"
                            >
                              Open
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </>
          )}
        </SurfaceCard>
      ) : null}

      {mode === "manual" ? (
        <>
          <SurfaceCard className="space-y-3 p-6">
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">Suite Source</h3>
            <p className="text-sm text-ink-700 dark:text-slate-200">
              Suites are auto-loaded from markdown files in{" "}
              <code>{runtimeStatus?.casesRoot ?? "docs/qa-cases"}</code>.
            </p>
            <p className="text-xs text-ink-600 dark:text-slate-300">
              File naming rule: <code>YYYY-MM-DD__feature-name.md</code>. Files in <code>archive/</code> are ignored.
            </p>
            <p className="text-xs text-ink-600 dark:text-slate-300">
              Add a new file in that folder, click <span className="font-semibold">Reload Suites</span>, and it will appear in the suite list.
            </p>
            <p className="text-xs text-ink-600 dark:text-slate-300">
              Use <span className="font-semibold">Duplicate Suite (Today)</span> to clone the selected suite into a new dated file with reset completion state.
            </p>
            <div className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Archived suites</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select
                  value={selectedArchivedFileName}
                  onChange={(event) => setSelectedArchivedFileName(event.target.value)}
                  className="min-w-[260px] rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  disabled={busy || archivedSuites.length === 0}
                >
                  {archivedSuites.length === 0 ? (
                    <option value="">No archived suites</option>
                  ) : (
                    archivedSuites.map((item) => (
                      <option key={item.fileName} value={item.fileName}>
                        {item.suiteName} ({item.fileName})
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => void restoreArchivedSuiteAction()}
                  disabled={busy || !selectedArchivedFileName}
                  className="rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300"
                >
                  Restore Archived Suite
                </button>
                <button
                  type="button"
                  onClick={() => void loadArchivedSuites()}
                  disabled={busy}
                  className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                >
                  Refresh Archive List
                </button>
              </div>
            </div>
            <div className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                  Markdown validation
                </p>
                <button
                  type="button"
                  onClick={() => void loadMarkdownValidation()}
                  disabled={busy}
                  className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                >
                  Refresh Validation
                </button>
              </div>
              {validationReport ? (
                <>
                  <p className="mt-2 text-xs text-ink-700 dark:text-slate-200">
                    Scanned <span className="font-semibold">{validationReport.scannedFiles}</span> files ·
                    errors <span className="font-semibold text-rose-700 dark:text-rose-300">{validationReport.errorCount}</span> ·
                    warnings <span className="font-semibold text-amber-700 dark:text-amber-300">{validationReport.warningCount}</span>
                  </p>
                  {validationReport.issues.length > 0 ? (
                    <div className="mt-2 max-h-60 space-y-2 overflow-auto">
                      {groupedValidationIssues.map((group) => (
                        <div
                          key={group.filePath}
                          className="rounded border border-surface-300 bg-surface-50 p-2 dark:border-slate-700 dark:bg-slate-950/40"
                        >
                          <p className="text-[11px] font-semibold text-ink-800 dark:text-slate-200">
                            <code>{group.filePath}</code> · errors{" "}
                            <span className="text-rose-700 dark:text-rose-300">{group.errorCount}</span> · warnings{" "}
                            <span className="text-amber-700 dark:text-amber-300">{group.warningCount}</span>
                          </p>
                          <ul className="mt-1 space-y-1 text-[11px] text-ink-700 dark:text-slate-200">
                            {group.issues.slice(0, 12).map((issue, index) => (
                              <li key={`${issue.filePath}:${issue.line}:${issue.code}:${index}`}>
                                <span
                                  className={
                                    issue.level === "error"
                                      ? "font-semibold text-rose-700 dark:text-rose-300"
                                      : "font-semibold text-amber-700 dark:text-amber-300"
                                  }
                                >
                                  [{issue.level.toUpperCase()}]
                                </span>{" "}
                                line <code>{issue.line}</code> · {issue.message}{" "}
                                <span className="text-ink-500 dark:text-slate-400">({issue.code})</span>
                                <div className="text-ink-600 dark:text-slate-300">
                                  Quick fix: {quickFixForValidationCode(issue.code)}
                                </div>
                              </li>
                            ))}
                            {group.issues.length > 12 ? (
                              <li className="text-ink-500 dark:text-slate-400">
                                +{group.issues.length - 12} more issue(s) in this file.
                              </li>
                            ) : null}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">No markdown validation issues found.</p>
                  )}
                </>
              ) : (
                <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">Validation report unavailable.</p>
              )}
            </div>
            <details className="rounded-lg border border-surface-300 bg-surface-50 p-3 text-xs text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <summary className="cursor-pointer font-semibold">Markdown template</summary>
              <pre className="mt-2 overflow-auto whitespace-pre-wrap text-[11px] leading-5">
{`# Signup Flow Manual QA
feature: signup
date: 2026-03-28

## [signup-happy-path] Successful signup
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Visitor can create a new account.
- Expected: Account is created and user is redirected to dashboard.
- Notes:
- FailureReason:
### Steps
- [ ] Open /signup
- [ ] Fill valid email/password
- [ ] Submit form
- [ ] Verify redirect and success state`}
              </pre>
            </details>
          </SurfaceCard>

          <SurfaceCard className="space-y-4 p-6">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(280px,1fr)_auto]">
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Suite
                <select
                  value={selectedSuiteId}
                  onChange={(event) => {
                    const nextSuiteId = event.target.value;
                    setSelectedSuiteId(nextSuiteId);
                    setRunDetail(null);
                    setSelectedCaseId("");
                    setAutoLoadedSuiteId("");
                  }}
                  className="mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  disabled={loading || busy || suites.length === 0}
                >
                  {suites.map((suite) => (
                    <option key={suite.id} value={suite.id}>
                      {suite.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap items-end gap-2">
                <button
                  type="button"
                  onClick={() => void startRun(true)}
                  disabled={loading || busy || !selectedSuiteId}
                  data-testid="qa-start-run"
                  className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Start Run
                </button>
                <button
                  type="button"
                  onClick={() => void loadSuites()}
                  disabled={loading || busy}
                  className="rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Reload Suites
                </button>
                <button
                  type="button"
                  onClick={() => void duplicateSuiteAction()}
                  disabled={loading || busy || !selectedSuiteId}
                  className="rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-60 dark:border-indigo-800 dark:text-indigo-300"
                >
                  Duplicate Suite (Today)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-200 bg-surface-50 p-3 dark:border-slate-700 dark:bg-slate-900">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Danger Zone</span>
              <button
                type="button"
                onClick={() => openDestructiveModal("archive")}
                disabled={loading || busy || !selectedSuiteId}
                className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300"
              >
                Archive Suite
              </button>
              <button
                type="button"
                onClick={() => openDestructiveModal("delete")}
                disabled={loading || busy || !selectedSuiteId}
                className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-900/50 dark:text-rose-300"
              >
                Delete Suite Permanently
              </button>
            </div>

            {runDetail ? (
              <div className="space-y-3 rounded-lg border border-surface-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
                  <label className="text-sm text-ink-700 dark:text-slate-200">
                    Cases
                    <select
                      value={caseFilterMode}
                      onChange={(event) => setCaseFilterMode(event.target.value as CaseFilterMode)}
                      className="mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      disabled={busy}
                    >
                      <option value="incomplete">Incomplete (default)</option>
                      <option value="all">All</option>
                      <option value="completed">Completed</option>
                    </select>
                  </label>
                  <label className="text-sm text-ink-700 dark:text-slate-200">
                    Run Summary Notes
                    <textarea
                      value={runNotes}
                      onChange={(event) => setRunNotes(event.target.value)}
                      rows={2}
                      className="mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      placeholder="Overall run summary (optional)"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void finalizeRun()}
                    disabled={busy}
                    data-testid="qa-finalize-run"
                    className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-900/50 dark:text-emerald-300"
                  >
                    Finalize Run
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadRunReportJson()}
                    disabled={busy}
                    className="rounded-lg border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-800 dark:border-blue-900/50 dark:text-blue-300"
                  >
                    Download Report JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadRunReportMarkdown()}
                    disabled={busy}
                    className="rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-800 dark:border-indigo-900/50 dark:text-indigo-300"
                  >
                    Download Report Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => void sendRunReportWebhook()}
                    disabled={busy}
                    className="rounded-lg border border-fuchsia-300 px-3 py-2 text-sm font-semibold text-fuchsia-800 dark:border-fuchsia-900/50 dark:text-fuchsia-300"
                  >
                    Send Report Webhook
                  </button>
                </div>
              </div>
            ) : null}
            {runDetail ? (
              <div className="text-xs text-ink-600 dark:text-slate-300">
                Run <code>{runDetail.run.id}</code> · status{" "}
                <span className={`rounded px-2 py-0.5 font-semibold ${statusPillClass(runDetail.run.status)}`}>
                  {runDetail.run.status}
                </span>
                {runDetail.run.testedBy ? (
                  <>
                    {" "}
                    · tester <span className="font-semibold">{runDetail.run.testedBy}</span>
                  </>
                ) : null}
              </div>
            ) : null}
          </SurfaceCard>

          {destructiveModalAction ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 px-4">
              <div
                ref={destructiveModalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="qa-destructive-modal-title"
                aria-describedby="qa-destructive-modal-description"
                className="w-full max-w-lg rounded-xl border border-surface-300 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              >
                <h3 id="qa-destructive-modal-title" className="text-base font-semibold text-ink-900 dark:text-white">
                  {destructiveModalAction === "archive" ? "Archive Suite" : "Delete Suite Permanently"}
                </h3>
                <p id="qa-destructive-modal-description" className="mt-2 text-sm text-ink-700 dark:text-slate-200">
                  {destructiveModalAction === "archive"
                    ? `Archive "${selectedSuite?.name ?? selectedSuiteId}"? This moves the markdown suite file to archive and removes it from active list.`
                    : `Permanently delete "${selectedSuite?.name ?? selectedSuiteId}"? This removes the markdown source file and cannot be undone.`}
                </p>
                <label className="mt-3 block text-sm text-ink-700 dark:text-slate-200">
                  Reason (optional)
                  <textarea
                    ref={destructiveReasonRef}
                    value={destructiveReason}
                    onChange={(event) => setDestructiveReason(event.target.value)}
                    rows={3}
                    className="mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    placeholder="Reason for this destructive action"
                  />
                </label>
                <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
                  Keyboard: <code>Esc</code> to cancel, <code>Ctrl+Enter</code> to confirm.
                </p>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => closeDestructiveModal()}
                    disabled={busy}
                    className="rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmDestructiveModal()}
                    disabled={busy}
                    className={
                      destructiveModalAction === "archive"
                        ? "rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300"
                        : "rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-900/50 dark:text-rose-300"
                    }
                  >
                    {destructiveModalAction === "archive" ? "Confirm Archive" : "Confirm Delete"}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <SurfaceCard className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Run History</h3>
              <button
                type="button"
                onClick={() => void loadRunHistory()}
                disabled={busy || runHistoryLoading || !selectedSuiteId}
                className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
              >
                Refresh Runs
              </button>
            </div>
            {runHistoryLoading ? (
              <p className="text-xs text-ink-600 dark:text-slate-300">Loading runs...</p>
            ) : runHistory.length === 0 ? (
              <p className="text-xs text-ink-600 dark:text-slate-300">No runs found for selected suite.</p>
            ) : (
              <div className="max-h-52 space-y-2 overflow-auto">
                {runHistory.map((run) => (
                  <div key={run.id} className="flex items-center justify-between gap-2 rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                    <div>
                      <p className="font-semibold text-ink-900 dark:text-white">
                        <code>{run.id}</code>
                      </p>
                      <p className="text-ink-600 dark:text-slate-300">
                        {run.mode} · {run.status} · {new Date(run.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openRunFromHistory(run.id, run.status)}
                      disabled={busy}
                      className="rounded-lg border border-brand-300 px-2 py-1 text-xs font-semibold text-brand-700 disabled:opacity-60 dark:border-brand-700 dark:text-brand-300"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {loading ? (
            <SurfaceCard className="p-6">
              <p className="text-sm text-ink-600 dark:text-slate-300">Loading QA suites...</p>
            </SurfaceCard>
          ) : null}

          {!loading && suites.length === 0 ? (
            <SurfaceCard className="p-6">
              <p className="text-sm text-ink-600 dark:text-slate-300">
                No QA suites available. Ensure QA runner plugin is enabled (`QA_RUNNER_ENABLED=true`) and permissions are granted.
              </p>
            </SurfaceCard>
          ) : null}

          {runDetail ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
              <SurfaceCard className="p-4">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Cases</h3>
                {runDetail ? (
                  <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
                    Showing {filteredCases.length} of {runDetail.cases.length}
                  </p>
                ) : null}
                <div className="mt-3 space-y-2">
                  {filteredCases.map((testCase) => (
                    <button
                      key={testCase.id}
                      type="button"
                      onClick={() => setSelectedCaseId(testCase.id)}
                      data-testid={`qa-case-${testCase.id}`}
                      className={[
                        "w-full rounded-lg border px-3 py-2 text-left",
                        selectedCaseId === testCase.id
                          ? "border-brand-400 bg-brand-50 dark:border-brand-500 dark:bg-brand-950/30"
                          : "border-surface-300 bg-white dark:border-slate-700 dark:bg-slate-900",
                      ].join(" ")}
                    >
                      <p className="text-sm font-semibold text-ink-900 dark:text-white">{testCase.title}</p>
                      <p className={`mt-1 inline-flex rounded px-2 py-0.5 text-xs font-semibold ${statusPillClass(testCase.result?.status ?? "not_started")}`}>
                        {testCase.result?.status ?? "not_started"}
                      </p>
                    </button>
                  ))}
                  {filteredCases.length === 0 ? (
                    <p className="rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      No cases match this filter.
                    </p>
                  ) : null}
                </div>
              </SurfaceCard>

              <SurfaceCard className="space-y-4 p-6">
                {selectedCase ? (
                  <>
                    <div>
                      <h3 className="text-lg font-semibold text-ink-900 dark:text-white">{selectedCase.title}</h3>
                      <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                        <span className="font-semibold text-ink-800 dark:text-slate-200">Use case:</span> {selectedCase.useCase}
                      </p>
                      <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                        <span className="font-semibold">Expected result:</span> {selectedCase.expectedResult}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {selectedCase.steps.map((step, index) => (
                        <label
                          key={step.id}
                          className="flex items-start gap-3 rounded-lg border border-surface-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          <input
                            type="checkbox"
                            checked={step.check?.checked ?? false}
                            onChange={(event) => void toggleStep(step.id, event.target.checked)}
                            disabled={busy}
                            data-testid={`qa-step-${step.id}`}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                          />
                          <span className="text-ink-700 dark:text-slate-200">
                            {index + 1}. {step.text}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <input
                        value={testerName}
                        onChange={(event) => setTesterName(event.target.value)}
                        placeholder="Tester name"
                        data-testid="qa-tester-name"
                        className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void markCaseDone()}
                        disabled={busy}
                        data-testid="qa-mark-done"
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        Mark Done
                      </button>
                      <button
                        type="button"
                        onClick={() => void setCaseStatus("passed")}
                        disabled={busy}
                        className="rounded-lg border border-emerald-300 px-3 py-1.5 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300"
                      >
                        Mark Passed
                      </button>
                      <button
                        type="button"
                        onClick={() => void setCaseStatus("failed")}
                        disabled={busy}
                        className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-900/50 dark:text-rose-300"
                      >
                        Mark Failed
                      </button>
                      <button
                        type="button"
                        onClick={() => void setCaseStatus("blocked")}
                        disabled={busy}
                        className="rounded-lg border border-amber-300 px-3 py-1.5 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300"
                      >
                        Mark Blocked
                      </button>
                    </div>
                    {selectedCase.result?.testedBy || selectedCase.result?.completedAt ? (
                      <p className="text-xs text-ink-600 dark:text-slate-300" data-testid="qa-tester-summary">
                        Tester: <span className="font-semibold">{selectedCase.result?.testedBy ?? "n/a"}</span>{" "}
                        {selectedCase.result?.completedAt ? (
                          <>
                            · Completed <code>{selectedCase.result.completedAt}</code>
                          </>
                        ) : null}
                      </p>
                    ) : null}

                    <div>
                      <label className="block text-sm font-semibold text-ink-800 dark:text-slate-200">Notes</label>
                      <textarea
                        value={caseNotes}
                        onChange={(event) => setCaseNotes(event.target.value)}
                        rows={3}
                        data-testid="qa-case-notes"
                        className="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void saveNotes()}
                        disabled={busy}
                        data-testid="qa-save-notes"
                        className="mt-2 rounded-lg border border-surface-300 px-3 py-1.5 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                      >
                        Save Notes
                      </button>
                    </div>

                    <div>
                      <h4 className="text-sm font-semibold text-ink-800 dark:text-slate-200">Evidence</h4>
                      <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-[140px_1fr_1fr_auto]">
                        <select
                          value={evidenceType}
                          onChange={(event) => setEvidenceType(event.target.value)}
                          className="rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="link">link</option>
                          <option value="screenshot">screenshot</option>
                          <option value="trace">trace</option>
                          <option value="log">log</option>
                        </select>
                        <input
                          value={evidenceLabel}
                          onChange={(event) => setEvidenceLabel(event.target.value)}
                          placeholder="Label"
                          className="rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          value={evidenceRef}
                          onChange={(event) => setEvidenceRef(event.target.value)}
                          placeholder="Reference URL/path"
                          className="rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => void addEvidence()}
                          disabled={busy}
                          className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
                        >
                          Add
                        </button>
                      </div>

                      {selectedCase.result?.evidence.length ? (
                        <ul className="mt-3 space-y-1 text-sm text-ink-700 dark:text-slate-200">
                          {selectedCase.result.evidence.map((item, index) => (
                            <li key={`${item.ref}-${index}`}>
                              <span className="font-semibold">{item.type}</span> · {item.label} ·{" "}
                              <a className="text-brand-600 dark:text-brand-300" href={item.ref} target="_blank" rel="noreferrer">
                                {item.ref}
                              </a>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-ink-600 dark:text-slate-300">Select a case to begin execution.</p>
                )}
              </SurfaceCard>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
};
