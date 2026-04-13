import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { addQaCaseEvidence, archiveQaSuite, applyQaFixProposal, createQaGeneratedTestsJob, createQaGenerationJob, createQaRun, deleteQaSuite, duplicateQaSuite, executeQaAiRun, fetchQaArchivedSuites, fetchQaAiExecutionStatus, fetchQaGenerationJob, fetchQaMarkdownValidation, fetchQaRuntimeStatus, fetchQaRunReport, fetchQaRuns, fetchQaRunDetail, fetchQaSuites, finalizeQaRun, generateQaFixProposals, loadQaExistingTests, loadQaGeneratedTests, prepareQaAiRun, retestQaFixProposal, restoreQaArchivedSuite, runQaAutomation, triggerQaRunReportWebhook, runQaIntelligentReview, updateQaCaseResult, updateQaStepCheck, } from "../qa/api";
const QA_ACTIVE_EXECUTION_STORAGE_KEY = "qa_runner_active_execution_v1";
const statusPillClass = (status) => {
    if (status === "passed")
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
    if (status === "failed")
        return "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300";
    if (status === "blocked")
        return "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
    if (status === "in_progress")
        return "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300";
    return "bg-surface-200 text-ink-700 dark:bg-slate-800 dark:text-slate-300";
};
const isEnabled = (value, fallback) => {
    if (typeof value !== "string") {
        return fallback;
    }
    const normalized = value.trim().toLowerCase();
    if (!normalized) {
        return fallback;
    }
    return normalized === "1" || normalized === "true" || normalized === "yes";
};
const formatDurationMinutes = (durationMs) => {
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
const quickFixForValidationCode = (code) => {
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
const testProfileOptions = [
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
    const [mode, setMode] = useState("manual");
    const hideModeSwitch = false;
    return _jsx(ManualTestingPageContent, { aiModeEnabled: aiModeEnabled, mode: mode, setMode: setMode, hideModeSwitch: hideModeSwitch });
};
export const ManualOnlyTestingPage = () => {
    const aiModeEnabled = isEnabled(import.meta.env.VITE_QA_RUNNER_AI_ENABLED, true);
    return (_jsx(ManualTestingPageContent, { aiModeEnabled: aiModeEnabled, mode: "manual", setMode: undefined, hideModeSwitch: true }));
};
export const AiOnlyTestingPage = () => {
    const aiModeEnabled = isEnabled(import.meta.env.VITE_QA_RUNNER_AI_ENABLED, true);
    return (_jsx(ManualTestingPageContent, { aiModeEnabled: aiModeEnabled, mode: "ai", setMode: undefined, hideModeSwitch: true }));
};
const ManualTestingPageContent = ({ aiModeEnabled, mode, setMode, hideModeSwitch, }) => {
    const [suites, setSuites] = useState([]);
    const [selectedSuiteId, setSelectedSuiteId] = useState("");
    const [runDetail, setRunDetail] = useState(null);
    const [selectedCaseId, setSelectedCaseId] = useState("");
    const [caseNotes, setCaseNotes] = useState("");
    const [runNotes, setRunNotes] = useState("");
    const [testerName, setTesterName] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [caseFilterMode, setCaseFilterMode] = useState("incomplete");
    const [autoLoadedSuiteId, setAutoLoadedSuiteId] = useState("");
    const [archivedSuites, setArchivedSuites] = useState([]);
    const [selectedArchivedFileName, setSelectedArchivedFileName] = useState("");
    const [validationReport, setValidationReport] = useState(null);
    const [runHistory, setRunHistory] = useState([]);
    const [runHistoryLoading, setRunHistoryLoading] = useState(false);
    const [evidenceType, setEvidenceType] = useState("link");
    const [evidenceLabel, setEvidenceLabel] = useState("");
    const [evidenceRef, setEvidenceRef] = useState("");
    const [generatePrompt, setGeneratePrompt] = useState("");
    const [generatePlugins, setGeneratePlugins] = useState("");
    const [generateRoutes, setGenerateRoutes] = useState("");
    const [existingTestDir, setExistingTestDir] = useState("e2e/ui/tests");
    const [existingTags, setExistingTags] = useState("");
    const [generationJob, setGenerationJob] = useState(null);
    const [selectedTestTypes, setSelectedTestTypes] = useState(["ui_functional"]);
    const [infoProfileId, setInfoProfileId] = useState(null);
    const [loadResult, setLoadResult] = useState(null);
    const [prepareResult, setPrepareResult] = useState(null);
    const [executeResult, setExecuteResult] = useState(null);
    const [runtimeStatus, setRuntimeStatus] = useState(null);
    const [runtimeLoading, setRuntimeLoading] = useState(false);
    const [runtimeAutoRefresh, setRuntimeAutoRefresh] = useState(false);
    const [showRuntimeDetails, setShowRuntimeDetails] = useState(false);
    const [showAdvancedActions, setShowAdvancedActions] = useState(false);
    const [destructiveModalAction, setDestructiveModalAction] = useState(null);
    const [destructiveReason, setDestructiveReason] = useState("");
    const destructiveModalRef = useRef(null);
    const destructiveReasonRef = useRef(null);
    const [aiPolling, setAiPolling] = useState(false);
    const [aiPollError, setAiPollError] = useState("");
    const [clockMs, setClockMs] = useState(() => Date.now());
    const selectedCase = useMemo(() => {
        if (!runDetail || !selectedCaseId) {
            return null;
        }
        return runDetail.cases.find((item) => item.id === selectedCaseId) ?? null;
    }, [runDetail, selectedCaseId]);
    const filteredCases = useMemo(() => {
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
    const selectedSuite = useMemo(() => suites.find((suite) => suite.id === selectedSuiteId) ?? null, [suites, selectedSuiteId]);
    const groupedValidationIssues = useMemo(() => {
        if (!validationReport?.issues?.length) {
            return [];
        }
        const groups = new Map();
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
    const loadSuites = async () => {
        setLoading(true);
        setError("");
        try {
            const loadedSuites = await fetchQaSuites();
            setSuites(loadedSuites);
            if (loadedSuites.length > 0) {
                setSelectedSuiteId((prev) => prev || loadedSuites[0].id);
            }
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load QA suites");
        }
        finally {
            setLoading(false);
        }
    };
    const loadArchivedSuites = async () => {
        try {
            const items = await fetchQaArchivedSuites();
            setArchivedSuites(items);
            setSelectedArchivedFileName((prev) => prev && items.some((item) => item.fileName === prev) ? prev : (items[0]?.fileName ?? ""));
        }
        catch {
            setArchivedSuites([]);
            setSelectedArchivedFileName("");
        }
    };
    const loadMarkdownValidation = async () => {
        try {
            const report = await fetchQaMarkdownValidation();
            setValidationReport(report);
        }
        catch {
            setValidationReport(null);
        }
    };
    const loadRuntimeStatus = async () => {
        setRuntimeLoading(true);
        try {
            const runtime = await fetchQaRuntimeStatus();
            setRuntimeStatus(runtime);
        }
        catch {
            setRuntimeStatus(null);
        }
        finally {
            setRuntimeLoading(false);
        }
    };
    const loadRunHistory = async (suiteIdOverride) => {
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
            setRunHistory(runs.map((run) => ({
                id: run.id,
                status: run.status,
                mode: run.mode,
                createdAt: run.createdAt,
                completedAt: run.completedAt,
            })));
        }
        catch {
            setRunHistory([]);
        }
        finally {
            setRunHistoryLoading(false);
        }
    };
    const reloadRunDetail = async (runId, options) => {
        const detail = await fetchQaRunDetail(runId);
        setRunDetail(detail);
        const preserveSelectedCase = options?.preserveSelectedCase !== false;
        if (detail.cases.length > 0) {
            setSelectedCaseId((prev) => {
                if (!preserveSelectedCase) {
                    return detail.cases[0].id;
                }
                return prev && detail.cases.some((item) => item.id === prev) ? prev : detail.cases[0].id;
            });
        }
        else {
            setSelectedCaseId("");
        }
    };
    const openRunFromHistory = async (runId, status) => {
        setBusy(true);
        setError("");
        try {
            if (status === "passed" || status === "failed" || status === "blocked") {
                setCaseFilterMode("all");
            }
            await reloadRunDetail(runId, { preserveSelectedCase: false });
        }
        catch (openError) {
            setError(openError instanceof Error ? openError.message : "Failed to open run from history");
        }
        finally {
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
            const parsed = JSON.parse(raw);
            if (!parsed.executeResult) {
                return;
            }
            setExecuteResult(parsed.executeResult);
            if (parsed.executeResult.status === "queued" ||
                parsed.executeResult.status === "running") {
                setAiPolling(true);
            }
        }
        catch {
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
        localStorage.setItem(QA_ACTIVE_EXECUTION_STORAGE_KEY, JSON.stringify({
            executeResult,
            persistedAt: new Date().toISOString(),
        }));
        if (executeResult.status === "completed" ||
            executeResult.status === "failed" ||
            executeResult.status === "cancelled") {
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
            setSelectedCaseId(filteredCases[0].id);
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
        if (executeResult.status === "completed" ||
            executeResult.status === "failed" ||
            executeResult.status === "cancelled") {
            setAiPolling(false);
            return;
        }
        let cancelled = false;
        let inFlight = false;
        const poll = async () => {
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
                const next = {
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
            }
            catch (pollError) {
                if (!cancelled) {
                    const message = pollError instanceof Error ? pollError.message : "Failed to refresh AI run status";
                    setAiPollError(message.toLowerCase().includes("unauthorized")
                        ? "Session expired while polling AI run status. Please sign in again, then reopen this run from history."
                        : message);
                }
            }
            finally {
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
    const startRun = async (forceNew = false) => {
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
        }
        catch (startError) {
            setError(startError instanceof Error ? startError.message : "Failed to start QA run");
        }
        finally {
            setBusy(false);
        }
    };
    const duplicateSuiteAction = async () => {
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
        }
        catch (duplicateError) {
            setError(duplicateError instanceof Error ? duplicateError.message : "Failed to duplicate suite");
        }
        finally {
            setBusy(false);
        }
    };
    const archiveSuiteAction = async (reason) => {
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
        }
        catch (archiveError) {
            setError(archiveError instanceof Error ? archiveError.message : "Failed to archive suite");
        }
        finally {
            setBusy(false);
        }
    };
    const deleteSuiteAction = async (reason) => {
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
        }
        catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Failed to delete suite");
        }
        finally {
            setBusy(false);
        }
    };
    const restoreArchivedSuiteAction = async () => {
        if (!selectedArchivedFileName) {
            setError("Select an archived suite file to restore.");
            return;
        }
        const selected = archivedSuites.find((item) => item.fileName === selectedArchivedFileName);
        const confirmed = window.confirm(`Restore archived suite "${selected?.suiteName ?? selectedArchivedFileName}" back to active cases?`);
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
            }
            else {
                setSelectedSuiteId(loadedSuites[0]?.id ?? "");
                await loadRunHistory(loadedSuites[0]?.id ?? "");
            }
            setRunDetail(null);
            setSelectedCaseId("");
            setAutoLoadedSuiteId("");
        }
        catch (restoreError) {
            setError(restoreError instanceof Error ? restoreError.message : "Failed to restore archived suite");
        }
        finally {
            setBusy(false);
        }
    };
    const runGeneration = async () => {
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
        }
        catch (generateError) {
            setError(generateError instanceof Error ? generateError.message : "Failed to generate QA cases");
        }
        finally {
            setBusy(false);
        }
    };
    const runGenerateTests = async () => {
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
        }
        catch (generateError) {
            setError(generateError instanceof Error ? generateError.message : "Failed to generate QA tests");
        }
        finally {
            setBusy(false);
        }
    };
    const loadExistingSuiteAction = async () => {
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
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load existing test suite");
        }
        finally {
            setBusy(false);
        }
    };
    const runIntelligentReviewAction = async () => {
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
        }
        catch (reviewError) {
            setError(reviewError instanceof Error ? reviewError.message : "Failed to run intelligent review");
        }
        finally {
            setBusy(false);
        }
    };
    const generateFixProposalsAction = async () => {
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
        }
        catch (proposalError) {
            setError(proposalError instanceof Error ? proposalError.message : "Failed to generate fix proposals");
        }
        finally {
            setBusy(false);
        }
    };
    const applyFixProposalAction = async (proposalId) => {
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
        }
        catch (applyError) {
            setError(applyError instanceof Error ? applyError.message : "Failed to apply fix proposal");
        }
        finally {
            setBusy(false);
        }
    };
    const retestFixProposalAction = async (proposalId) => {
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
        }
        catch (retestError) {
            setError(retestError instanceof Error ? retestError.message : "Failed to retest fix proposal");
        }
        finally {
            setBusy(false);
        }
    };
    const runAutomationAction = async (strategy) => {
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
        }
        catch (automationError) {
            setError(automationError instanceof Error ? automationError.message : "Failed to run automation strategy");
        }
        finally {
            setBusy(false);
        }
    };
    const toggleTestType = (testType) => {
        setSelectedTestTypes((prev) => {
            if (prev.includes(testType)) {
                const next = prev.filter((item) => item !== testType);
                return next.length > 0 ? next : ["ui_functional"];
            }
            return [...prev, testType];
        });
    };
    const loadGeneratedTestsAction = async () => {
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
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load generated tests");
        }
        finally {
            setBusy(false);
        }
    };
    const prepareAiRunAction = async () => {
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
        }
        catch (prepareError) {
            setError(prepareError instanceof Error ? prepareError.message : "Failed to prepare AI run");
        }
        finally {
            setBusy(false);
        }
    };
    const executeAiRunAction = async () => {
        if (!generationJob) {
            setError("Load or generate tests before executing.");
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
        }
        catch (executeError) {
            setError(executeError instanceof Error ? executeError.message : "Failed to execute AI run");
            setAiPolling(false);
        }
        finally {
            setBusy(false);
        }
    };
    const setCaseStatus = async (status) => {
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
        }
        catch (updateError) {
            setError(updateError instanceof Error ? updateError.message : "Failed to update case status");
        }
        finally {
            setBusy(false);
        }
    };
    const saveNotes = async () => {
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
        }
        catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Failed to save notes");
        }
        finally {
            setBusy(false);
        }
    };
    const markCaseDone = async () => {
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
        }
        catch (doneError) {
            setError(doneError instanceof Error ? doneError.message : "Failed to mark case as done");
        }
        finally {
            setBusy(false);
        }
    };
    const toggleStep = async (stepId, checked) => {
        if (!runDetail || !selectedCase) {
            return;
        }
        setBusy(true);
        setError("");
        try {
            await updateQaStepCheck(runDetail.run.id, selectedCase.id, stepId, checked);
            await reloadRunDetail(runDetail.run.id);
        }
        catch (toggleError) {
            setError(toggleError instanceof Error ? toggleError.message : "Failed to update step check");
        }
        finally {
            setBusy(false);
        }
    };
    const addEvidence = async () => {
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
        }
        catch (evidenceError) {
            setError(evidenceError instanceof Error ? evidenceError.message : "Failed to add evidence");
        }
        finally {
            setBusy(false);
        }
    };
    const finalizeRun = async () => {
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
        }
        catch (finalizeError) {
            setError(finalizeError instanceof Error ? finalizeError.message : "Failed to finalize run");
        }
        finally {
            setBusy(false);
        }
    };
    const downloadReportFile = (fileName, content, mimeType) => {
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
    const downloadRunReportJson = async () => {
        if (!runDetail) {
            return;
        }
        setBusy(true);
        setError("");
        try {
            const report = await fetchQaRunReport(runDetail.run.id, "json");
            const fileName = `${runDetail.run.id}-manual-report.json`;
            downloadReportFile(fileName, JSON.stringify(report.report, null, 2), "application/json");
        }
        catch (reportError) {
            setError(reportError instanceof Error ? reportError.message : "Failed to download JSON report");
        }
        finally {
            setBusy(false);
        }
    };
    const downloadRunReportMarkdown = async () => {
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
        }
        catch (reportError) {
            setError(reportError instanceof Error ? reportError.message : "Failed to download markdown report");
        }
        finally {
            setBusy(false);
        }
    };
    const sendRunReportWebhook = async () => {
        if (!runDetail) {
            return;
        }
        setBusy(true);
        setError("");
        try {
            await triggerQaRunReportWebhook(runDetail.run.id);
        }
        catch (webhookError) {
            setError(webhookError instanceof Error ? webhookError.message : "Failed to send report webhook");
        }
        finally {
            setBusy(false);
        }
    };
    const openDestructiveModal = (action) => {
        setDestructiveModalAction(action);
        setDestructiveReason("");
    };
    const closeDestructiveModal = () => {
        if (busy) {
            return;
        }
        setDestructiveModalAction(null);
        setDestructiveReason("");
    };
    const confirmDestructiveModal = async () => {
        if (!destructiveModalAction) {
            return;
        }
        if (destructiveModalAction === "archive") {
            await archiveSuiteAction(destructiveReason);
        }
        else {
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
        const handleKeyDown = (event) => {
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
            const focusableElements = Array.from(modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((element) => !element.hasAttribute("disabled") && element.tabIndex >= 0);
            if (focusableElements.length === 0) {
                return;
            }
            const first = focusableElements[0];
            const last = focusableElements[focusableElements.length - 1];
            const current = document.activeElement;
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
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "QA Runner", subtitle: "Manual execution and AI-driven checklist generation.", badges: ["QA Runner", mode === "manual" ? "Manual Mode" : "AI Mode", "Phase 2"] }), !hideModeSwitch || error ? (_jsxs(SurfaceCard, { className: "space-y-4 p-6", children: [!hideModeSwitch ? (_jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => setMode?.("manual"), className: `rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === "manual"
                                    ? "bg-brand-500 text-white"
                                    : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"}`, children: "Manual Mode" }), _jsx("button", { type: "button", onClick: () => setMode?.("ai"), disabled: !aiModeEnabled, className: `rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === "ai"
                                    ? "bg-brand-500 text-white"
                                    : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"} disabled:opacity-60`, children: "AI Mode" })] })) : null, error ? (_jsx("p", { className: "rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200", children: error })) : null] })) : null, mode === "ai" ? (_jsx(SurfaceCard, { className: "space-y-4 p-6", children: !aiModeEnabled ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "AI mode is disabled (`VITE_QA_RUNNER_AI_ENABLED=false`)." })) : (_jsxs(_Fragment, { children: [_jsxs("div", { className: "rounded-lg border border-surface-300 bg-surface-50 p-3 text-sm text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsx("p", { className: "font-semibold", children: "What Will Run" }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsxs("label", { className: "inline-flex items-center gap-1 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("input", { type: "checkbox", checked: runtimeAutoRefresh, onChange: (event) => setRuntimeAutoRefresh(event.target.checked), className: "h-3.5 w-3.5 rounded border-surface-300 text-brand-500 focus:ring-brand-500 dark:border-slate-700" }), "Auto-refresh (30s)"] }), _jsx("button", { type: "button", onClick: () => void loadRuntimeStatus(), disabled: runtimeLoading, className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: runtimeLoading ? "Refreshing..." : "Refresh Runtime" })] })] }), _jsxs("p", { className: "mt-1", children: ["QA daemon runs in the background. Clicking ", _jsx("span", { className: "font-semibold", children: "Run Tests" }), " starts one execution job and updates this page live."] }), _jsx("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: "No new browser tab is required. Playwright recorder/codegen tab integration is not yet wired in this flow." }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("span", { className: "font-semibold", children: "Continuous Auto-Fix" }), " runs one batch of proposals + retests, then stops. It is not an infinite background loop."] }), _jsx("button", { type: "button", onClick: () => setShowRuntimeDetails((prev) => !prev), title: "Shows full runtime/env configuration and advanced execution settings.", "aria-label": "Toggle technical runtime details", className: "mt-2 rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: showRuntimeDetails ? "Hide Technical Runtime Details" : "Show Technical Runtime Details" }), showRuntimeDetails ? (_jsxs(_Fragment, { children: [_jsxs("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: ["Current backend mode:", " ", _jsx("span", { className: "font-semibold", children: runtimeStatus?.executionMode ?? "unknown" }), runtimeStatus?.executionMode === "shell"
                                                    ? " (real Playwright command execution)"
                                                    : " (simulated completion/stub mode)", "."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["To run real UI tests, set ", _jsx("code", { children: "QA_RUNNER_PLAYWRIGHT_EXECUTION_MODE=shell" }), " and restart API."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Playwright UI bridge:", " ", _jsx("span", { className: "font-semibold", children: playwrightUiBridgeEnabled ? "enabled" : "disabled" }), ". Control with ", _jsx("code", { children: "QA_RUNNER_PLAYWRIGHT_UI_ENABLED" }), "."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Optional timeout: ", _jsx("code", { children: "QA_RUNNER_PLAYWRIGHT_TIMEOUT_MS" }), " (current", " ", runtimeStatus?.executionTimeoutMs ?? "n/a", " ms)."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Runner workspace root: ", _jsx("code", { children: runtimeStatus?.workspaceRoot ?? "auto-detected" }), ". Set", " ", _jsx("code", { children: "QA_RUNNER_WORKSPACE_ROOT" }), " if your API process is started from a nested directory."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Manual case folder: ", _jsx("code", { children: runtimeStatus?.casesRoot ?? "docs/qa-cases" }), ". Configure with", " ", _jsx("code", { children: "QA_RUNNER_CASES_DIR" }), " (relative to workspace root)."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Evidence storage: ", _jsx("code", { children: runtimeStatus?.evidenceStorageMode ?? "metadata_only" }), ". Store only artifact references (for example ", _jsx("code", { children: "qa://..." }), " or ", _jsx("code", { children: "file:..." }), "), not raw binary payloads."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Execution isolation: ", _jsx("code", { children: runtimeStatus?.executionIsolationMode ?? "local_worker" }), " \u00B7 QA data scope: ", _jsx("code", { children: runtimeStatus?.qaDataScopeMode ?? "global" }), "."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Extraction timing: ", _jsx("code", { children: runtimeStatus?.extractionTiming ?? "in_repo_until_v1" }), " (QA runner stays plugin-scoped in this repo through v1 template release)."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["POM rules: mode ", _jsx("code", { children: runtimeStatus?.pomRuleMode ?? "warn" }), " with direct-locator threshold", " ", _jsx("code", { children: runtimeStatus?.pomDirectLocatorThreshold ?? 8 }), ". Configure with", " ", _jsx("code", { children: "QA_RUNNER_POM_RULE_MODE" }), " and ", _jsx("code", { children: "QA_RUNNER_POM_DIRECT_LOCATOR_THRESHOLD" }), "."] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Scheduled alert-only checks:", " ", _jsx("span", { className: "font-semibold", children: runtimeStatus?.scheduledAlertOnlyEnabled ? "enabled" : "disabled" }), runtimeStatus?.scheduledAlertOnlyEnabled ? (_jsxs(_Fragment, { children: [" ", "every ", _jsx("code", { children: formatDurationMinutes(runtimeStatus?.scheduledAlertOnlyIntervalMs) }), " (", _jsxs("code", { children: [runtimeStatus?.scheduledAlertOnlyIntervalMs ?? 3600000, "ms"] }), ") as actor", " ", _jsx("code", { children: runtimeStatus?.scheduledAlertOnlyActorId ?? "qa-scheduler" }), ", max iterations", " ", _jsx("code", { children: runtimeStatus?.scheduledAlertOnlyMaxIterations ?? 15 }), "."] })) : (_jsxs(_Fragment, { children: [" ", "Enable with ", _jsx("code", { children: "QA_RUNNER_SCHEDULE_ALERT_ONLY_ENABLED=true" }), "."] }))] })] })) : null] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold text-ink-800 dark:text-slate-200", children: "Feature Use Case Prompt" }), _jsx("textarea", { value: generatePrompt, onChange: (event) => setGeneratePrompt(event.target.value), rows: 4, placeholder: "Example: Trello -> AI/RAG -> InDesign -> Canto pipeline runs.", className: "mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("div", { className: "grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("select", { value: selectedSuiteId, onChange: (event) => setSelectedSuiteId(event.target.value), className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: suites.map((suite) => (_jsx("option", { value: suite.id, children: suite.name }, suite.id))) }), _jsx("input", { value: generatePlugins, onChange: (event) => setGeneratePlugins(event.target.value), placeholder: "plugin scope (comma separated)", className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: generateRoutes, onChange: (event) => setGenerateRoutes(event.target.value), placeholder: "route scope (comma separated)", className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: existingTestDir, onChange: (event) => setExistingTestDir(event.target.value), placeholder: "existing tests dir (e.g. e2e/ui/tests)", className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: existingTags, onChange: (event) => setExistingTags(event.target.value), placeholder: "existing suite tag filter (comma separated)", className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "grid grid-cols-1 gap-2 md:grid-cols-2", children: testProfileOptions.map((profile) => (_jsxs("label", { className: "flex items-start gap-2 rounded-lg border border-surface-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("input", { type: "checkbox", checked: selectedTestTypes.includes(profile.id), onChange: () => toggleTestType(profile.id), className: "mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsxs("span", { children: [_jsxs("span", { className: "flex items-center gap-2", children: [_jsx("span", { className: "block font-semibold text-ink-900 dark:text-white", children: profile.label }), _jsx("button", { type: "button", onClick: (event) => {
                                                            event.preventDefault();
                                                            event.stopPropagation();
                                                            setInfoProfileId((prev) => (prev === profile.id ? null : profile.id));
                                                        }, className: "inline-flex h-5 w-5 items-center justify-center rounded-full border border-surface-300 text-xs font-bold text-ink-700 dark:border-slate-600 dark:text-slate-200", "aria-label": `What is tested in ${profile.label}`, title: `What is tested in ${profile.label}`, children: "i" })] }), _jsx("span", { className: "block text-xs text-ink-600 dark:text-slate-300", children: profile.description }), infoProfileId === profile.id ? (_jsx("span", { className: "mt-1 block rounded border border-surface-300 bg-surface-50 px-2 py-1 text-xs text-ink-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200", children: profile.details })) : null] })] }, profile.id))) }), _jsxs("div", { className: "rounded-lg border border-surface-300 bg-surface-50 p-3 text-sm text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: [_jsx("p", { className: "font-semibold", children: "Beginner Workflow (Recommended)" }), _jsx("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: "Step 1 loads existing Playwright specs into QA context. Step 2 runs one AI execution job. Step 3 runs one auto-fix/retest cycle and stops." })] }), _jsxs("div", { className: "grid grid-cols-1 gap-2 md:grid-cols-3", children: [_jsx("button", { type: "button", onClick: () => void loadExistingSuiteAction(), disabled: busy, title: "Loads existing Playwright specs from the configured test directory into the QA job context.", "aria-label": "Step 1: Load existing Playwright suite", className: "rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-60 dark:border-indigo-800 dark:text-indigo-300", children: "1) Load Existing Suite" }), _jsx("button", { type: "button", onClick: () => void executeAiRunAction(), disabled: busy || !generationJob || !playwrightUiBridgeEnabled, title: "Prepares and starts one AI test execution job, then streams status and artifacts here.", "aria-label": "Step 2: Run tests with AI", className: "rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "2) Run Tests (Prepare + Execute)" }), _jsx("button", { type: "button", onClick: () => void runAutomationAction("continuous_fix"), disabled: busy || !generationJob, title: "Runs one continuous auto-fix cycle: apply proposals, retest, then stop.", "aria-label": "Step 3: Run one-time auto-fix and retest", className: "rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300", children: "3) Auto-Fix + Retest (One-Time)" })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("button", { type: "button", onClick: () => setShowAdvancedActions((prev) => !prev), title: "Shows expert controls for manual phase-by-phase QA operations.", "aria-label": "Toggle advanced QA workflow actions", className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: showAdvancedActions ? "Hide Advanced Actions" : "Show Advanced Actions" }), _jsx("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: "Use advanced only if you need manual control of each phase." })] }), showAdvancedActions ? (_jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void runGeneration(), disabled: busy, className: "rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Generate Checklist" }), _jsx("button", { type: "button", onClick: () => void runGenerateTests(), disabled: busy, className: "rounded-lg border border-brand-300 px-3 py-2 text-sm font-semibold text-brand-700 disabled:opacity-60 dark:border-brand-700 dark:text-brand-300", children: "Generate Tests (AI Draft)" }), _jsx("button", { type: "button", onClick: () => void runIntelligentReviewAction(), disabled: busy || !generationJob?.result?.review, className: "rounded-lg border border-violet-300 px-3 py-2 text-sm font-semibold text-violet-700 disabled:opacity-60 dark:border-violet-800 dark:text-violet-300", children: "Intelligent Review" }), _jsx("button", { type: "button", onClick: () => void generateFixProposalsAction(), disabled: busy || !generationJob?.result?.intelligentReview, className: "rounded-lg border border-fuchsia-300 px-3 py-2 text-sm font-semibold text-fuchsia-700 disabled:opacity-60 dark:border-fuchsia-800 dark:text-fuchsia-300", children: "Generate Fix Proposals" }), _jsx("button", { type: "button", onClick: () => void loadGeneratedTestsAction(), disabled: busy || !generationJob, className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Load Tests" }), _jsx("button", { type: "button", onClick: () => void prepareAiRunAction(), disabled: busy || !generationJob || !playwrightUiBridgeEnabled, className: "rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300", children: "Prepare AI Run" }), _jsx("button", { type: "button", onClick: () => void executeAiRunAction(), disabled: busy || !generationJob || !playwrightUiBridgeEnabled, className: "rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Execute AI Run" }), _jsx("button", { type: "button", onClick: () => void runAutomationAction("alert_only"), disabled: busy || !generationJob, className: "rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300", children: "Alert-Only Check" }), generationJob ? (_jsx("button", { type: "button", onClick: () => void fetchQaGenerationJob(generationJob.id).then(setGenerationJob).catch(() => undefined), disabled: busy, className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Refresh Job" })) : null] })) : null, generationJob ? (_jsxs("div", { className: "space-y-3 rounded-lg border border-surface-300 p-4 dark:border-slate-700", children: [_jsxs("p", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Job ", _jsx("code", { children: generationJob.id }), " \u00B7 status ", _jsx("span", { className: "font-semibold", children: generationJob.status })] }), generationJob.result?.tests ? (_jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Loaded tests: ", _jsx("span", { className: "font-semibold", children: generationJob.result.tests.length })] })) : null, generationJob.result?.review ? (_jsxs("div", { className: "rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200", children: [_jsxs("p", { className: "font-semibold", children: ["Existing Suite Review \u00B7 Score ", generationJob.result.review.score, "/100"] }), _jsxs("p", { className: "mt-1", children: ["Reviewed files: ", generationJob.result.review.reviewedFiles, " \u00B7 Discovered tests:", " ", generationJob.result.review.discoveredTests, " \u00B7 Loaded tests:", " ", generationJob.result.review.loadedTests] }), _jsxs("p", { className: "mt-1", children: ["Issues found: ", _jsx("span", { className: "font-semibold", children: generationJob.result.review.issueCount })] }), generationJob.result.review.issues.length > 0 ? (_jsx("ul", { className: "mt-2 list-disc pl-5", children: generationJob.result.review.issues.slice(0, 10).map((issue) => (_jsxs("li", { children: [_jsxs("span", { className: "font-semibold", children: ["[", issue.severity, "]"] }), " ", issue.message, " \u00B7", " ", _jsxs("code", { children: [issue.filePath, issue.line ? `:${issue.line}` : ""] }), " ", "\u00B7 Suggestion: ", issue.suggestion] }, issue.id))) })) : null] })) : null, generationJob.result?.intelligentReview ? (_jsxs("div", { className: "rounded-lg border border-violet-300 bg-violet-50 p-3 text-xs text-violet-900 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-violet-200", children: [_jsxs("p", { className: "font-semibold", children: ["Intelligent Review \u00B7 Score ", generationJob.result.intelligentReview.score, "/100"] }), _jsx("p", { className: "mt-1", children: generationJob.result.intelligentReview.summary }), _jsxs("p", { className: "mt-1", children: ["Generated at ", _jsx("code", { children: generationJob.result.intelligentReview.generatedAt })] }), _jsxs("p", { className: "mt-1", children: ["Provider ", _jsx("code", { children: generationJob.result.intelligentReview.metadata.provider }), " \u00B7 Model", " ", _jsx("code", { children: generationJob.result.intelligentReview.metadata.model }), " \u00B7 Mode", " ", _jsx("code", { children: generationJob.result.intelligentReview.metadata.mode })] }), _jsx("ul", { className: "mt-2 list-disc pl-5", children: generationJob.result.intelligentReview.suggestions.map((item) => (_jsxs("li", { children: [_jsxs("span", { className: "font-semibold", children: ["[", item.priority, "]"] }), " ", item.suggestion, " ", _jsxs("span", { className: "font-semibold", children: ["(confidence ", (item.confidence * 100).toFixed(0), "%)"] }), item.affectedFiles.length > 0 ? (_jsxs(_Fragment, { children: [" ", "\u00B7 Files: ", _jsx("code", { children: item.affectedFiles.slice(0, 3).join(", ") })] })) : null] }, item.id))) })] })) : null, generationJob.result?.intelligentFixProposals ? (_jsxs("div", { className: "rounded-lg border border-fuchsia-300 bg-fuchsia-50 p-3 text-xs text-fuchsia-900 dark:border-fuchsia-900/50 dark:bg-fuchsia-950/30 dark:text-fuchsia-200", children: [_jsxs("p", { className: "font-semibold", children: ["Fix Proposals \u00B7 ", generationJob.result.intelligentFixProposals.length, " generated"] }), generationJob.result.intelligentFixProposals.length > 0 ? (_jsx("ul", { className: "mt-2 list-disc pl-5", children: generationJob.result.intelligentFixProposals.map((proposal) => (_jsxs("li", { children: [_jsxs("span", { className: "font-semibold", children: ["[", proposal.priority, "]"] }), " ", proposal.title, " \u00B7", " ", _jsx("code", { children: proposal.filePath }), " \u00B7 risk ", proposal.risk, " \u00B7", " ", (proposal.confidence * 100).toFixed(0), "% \u00B7 status", " ", _jsx("span", { className: "font-semibold", children: proposal.status ?? "pending" }), proposal.appliedAt ? (_jsxs(_Fragment, { children: [" ", "\u00B7 applied ", _jsx("code", { children: proposal.appliedAt })] })) : null, proposal.applyError ? _jsxs(_Fragment, { children: [" \u00B7 error: ", proposal.applyError] }) : null, proposal.retestStatus ? (_jsxs(_Fragment, { children: [" ", "\u00B7 retest ", _jsx("span", { className: "font-semibold", children: proposal.retestStatus })] })) : null, proposal.retestAt ? (_jsxs(_Fragment, { children: [" ", "@ ", _jsx("code", { children: proposal.retestAt })] })) : null, proposal.retestError ? _jsxs(_Fragment, { children: [" \u00B7 retest error: ", proposal.retestError] }) : null, _jsx("pre", { className: "mt-1 overflow-auto rounded border border-fuchsia-300 bg-white p-2 text-[11px] text-fuchsia-900 dark:border-fuchsia-800 dark:bg-slate-950 dark:text-fuchsia-200", children: proposal.diffPreview }), _jsx("button", { type: "button", onClick: () => void applyFixProposalAction(proposal.id), disabled: busy || proposal.status === "applied", className: "mt-1 rounded border border-fuchsia-400 bg-white px-2 py-1 text-[11px] font-semibold text-fuchsia-800 disabled:opacity-60 dark:border-fuchsia-700 dark:bg-slate-900 dark:text-fuchsia-200", children: "Apply Proposal" }), _jsx("button", { type: "button", onClick: () => void retestFixProposalAction(proposal.id), disabled: busy || proposal.status !== "applied", className: "ml-2 mt-1 rounded border border-blue-400 bg-white px-2 py-1 text-[11px] font-semibold text-blue-800 disabled:opacity-60 dark:border-blue-700 dark:bg-slate-900 dark:text-blue-200", children: "Retest Proposal" })] }, proposal.id))) })) : (_jsx("p", { className: "mt-1", children: "No proposal candidates were generated for this run." }))] })) : null, generationJob.result?.automation ? (_jsxs("div", { className: "rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", children: [_jsxs("p", { className: "font-semibold", children: ["Automation Summary \u00B7 ", generationJob.result.automation.strategy, " \u00B7 status", " ", generationJob.result.automation.status] }), _jsx("p", { className: "mt-1", children: generationJob.result.automation.message }), _jsxs("p", { className: "mt-1", children: ["Iterations: ", generationJob.result.automation.iterations, " \u00B7 Applied:", " ", generationJob.result.automation.appliedCount, " \u00B7 Retest passed:", " ", generationJob.result.automation.passedRetests, " \u00B7 Retest failed:", " ", generationJob.result.automation.failedRetests, " \u00B7 Remaining proposals:", " ", generationJob.result.automation.remainingProposals] }), _jsxs("p", { className: "mt-1", children: ["Started ", _jsx("code", { children: generationJob.result.automation.startedAt }), " \u00B7 Completed", " ", _jsx("code", { children: generationJob.result.automation.completedAt })] })] })) : null, generationJob.result ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: generationJob.result.suiteName }), _jsx("div", { className: "space-y-2", children: generationJob.result.cases.map((item, index) => (_jsxs("div", { className: "rounded-lg border border-surface-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: item.title }), _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: item.useCase }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Expected: ", item.expectedResult] }), _jsx("div", { className: "mt-2 space-y-1 text-xs text-ink-700 dark:text-slate-200", children: item.steps.map((step, stepIndex) => (_jsxs("label", { className: "flex items-start gap-2", children: [_jsx("input", { type: "checkbox", disabled: true, "aria-hidden": "true", className: "mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-brand-600 opacity-60" }), _jsx("span", { children: step })] }, `${item.title}-step-${stepIndex}`))) })] }, `${item.title}-${index}`))) })] })) : null, generationJob.error ? (_jsx("p", { className: "text-sm text-rose-700 dark:text-rose-300", children: generationJob.error })) : null] })) : null, loadResult ? (_jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900", children: ["Loaded ", _jsx("span", { className: "font-semibold", children: loadResult.loadedCount }), " generated tests at", " ", _jsx("code", { children: loadResult.loadedAt }), "."] })) : null, prepareResult ? (_jsxs("div", { className: "rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", children: ["AI run prepared for ", _jsx("code", { children: prepareResult.runId }), " with", " ", _jsx("span", { className: "font-semibold", children: prepareResult.selectedTestTypes.join(", ") }), "."] })) : null, executeResult ? (_jsxs("div", { className: executeResult.status === "failed"
                                ? "rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200"
                                : "rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200", children: [_jsxs("p", { children: ["AI run ", _jsx("span", { className: "font-semibold", children: executeResult.status }), " for", " ", _jsx("code", { children: executeResult.runId }), ".", aiPolling ? " Live updates enabled." : ""] }), _jsxs("p", { className: "mt-1 text-xs", children: ["Execution job: ", _jsx("code", { children: executeResult.executionJobId })] }), _jsxs("p", { className: "mt-1 text-xs", children: ["Started: ", _jsx("code", { children: executeResult.startedAt ?? "pending" }), executeResult.startedAt ? (_jsxs(_Fragment, { children: [" ", "\u00B7 Elapsed:", " ", _jsxs("code", { children: [Math.max(0, Math.floor((clockMs - new Date(executeResult.startedAt).getTime()) / 1000)), "s"] })] })) : null] }), _jsxs("p", { className: "mt-1 text-xs", children: ["Command: ", _jsx("code", { children: executeResult.playwrightCommand || "pending" })] }), _jsxs("p", { className: "mt-2", children: ["Artifacts: ", _jsx("code", { children: executeResult.artifacts.reportRef || "pending" }), ",", " ", _jsx("code", { children: executeResult.artifacts.traceRef || "pending" }), ",", " ", _jsx("code", { children: executeResult.artifacts.videoRef || "pending" })] }), aiPollError ? _jsxs("p", { className: "mt-1 text-xs", children: ["Status warning: ", aiPollError] }) : null, executeResult.error ? _jsxs(_Fragment, { children: [" \u00B7 Error: ", executeResult.error] }) : null, _jsxs("div", { className: "mt-2", children: [_jsx("button", { type: "button", onClick: () => {
                                                setAiPollError("");
                                                setAiPolling(true);
                                            }, disabled: aiPolling || (executeResult.status !== "queued" && executeResult.status !== "running"), className: "mr-2 rounded-lg border border-emerald-300 px-2 py-1 text-xs font-semibold text-emerald-700 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300", children: "Resume Live Updates" }), _jsx("button", { type: "button", onClick: () => void fetchQaAiExecutionStatus({
                                                runId: executeResult.runId,
                                                executionJobId: executeResult.executionJobId,
                                            })
                                                .then((status) => setExecuteResult({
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
                                            }))
                                                .catch((refreshError) => setAiPollError(refreshError instanceof Error ? refreshError.message : "Failed to refresh status")), className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Refresh Status" })] })] })) : null] })) })) : null, mode === "manual" ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { className: "space-y-3 p-6", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Suite Source" }), _jsxs("p", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Suites are auto-loaded from markdown files in", " ", _jsx("code", { children: runtimeStatus?.casesRoot ?? "docs/qa-cases" }), "."] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["File naming rule: ", _jsx("code", { children: "YYYY-MM-DD__feature-name.md" }), ". Files in ", _jsx("code", { children: "archive/" }), " are ignored."] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Add a new file in that folder, click ", _jsx("span", { className: "font-semibold", children: "Reload Suites" }), ", and it will appear in the suite list."] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Use ", _jsx("span", { className: "font-semibold", children: "Duplicate Suite (Today)" }), " to clone the selected suite into a new dated file with reset completion state."] }), _jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Archived suites" }), _jsxs("div", { className: "mt-2 flex flex-wrap items-center gap-2", children: [_jsx("select", { value: selectedArchivedFileName, onChange: (event) => setSelectedArchivedFileName(event.target.value), className: "min-w-[260px] rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", disabled: busy || archivedSuites.length === 0, children: archivedSuites.length === 0 ? (_jsx("option", { value: "", children: "No archived suites" })) : (archivedSuites.map((item) => (_jsxs("option", { value: item.fileName, children: [item.suiteName, " (", item.fileName, ")"] }, item.fileName)))) }), _jsx("button", { type: "button", onClick: () => void restoreArchivedSuiteAction(), disabled: busy || !selectedArchivedFileName, className: "rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300", children: "Restore Archived Suite" }), _jsx("button", { type: "button", onClick: () => void loadArchivedSuites(), disabled: busy, className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Refresh Archive List" })] })] }), _jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Markdown validation" }), _jsx("button", { type: "button", onClick: () => void loadMarkdownValidation(), disabled: busy, className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Refresh Validation" })] }), validationReport ? (_jsxs(_Fragment, { children: [_jsxs("p", { className: "mt-2 text-xs text-ink-700 dark:text-slate-200", children: ["Scanned ", _jsx("span", { className: "font-semibold", children: validationReport.scannedFiles }), " files \u00B7 errors ", _jsx("span", { className: "font-semibold text-rose-700 dark:text-rose-300", children: validationReport.errorCount }), " \u00B7 warnings ", _jsx("span", { className: "font-semibold text-amber-700 dark:text-amber-300", children: validationReport.warningCount })] }), validationReport.issues.length > 0 ? (_jsx("div", { className: "mt-2 max-h-60 space-y-2 overflow-auto", children: groupedValidationIssues.map((group) => (_jsxs("div", { className: "rounded border border-surface-300 bg-surface-50 p-2 dark:border-slate-700 dark:bg-slate-950/40", children: [_jsxs("p", { className: "text-[11px] font-semibold text-ink-800 dark:text-slate-200", children: [_jsx("code", { children: group.filePath }), " \u00B7 errors", " ", _jsx("span", { className: "text-rose-700 dark:text-rose-300", children: group.errorCount }), " \u00B7 warnings", " ", _jsx("span", { className: "text-amber-700 dark:text-amber-300", children: group.warningCount })] }), _jsxs("ul", { className: "mt-1 space-y-1 text-[11px] text-ink-700 dark:text-slate-200", children: [group.issues.slice(0, 12).map((issue, index) => (_jsxs("li", { children: [_jsxs("span", { className: issue.level === "error"
                                                                                ? "font-semibold text-rose-700 dark:text-rose-300"
                                                                                : "font-semibold text-amber-700 dark:text-amber-300", children: ["[", issue.level.toUpperCase(), "]"] }), " ", "line ", _jsx("code", { children: issue.line }), " \u00B7 ", issue.message, " ", _jsxs("span", { className: "text-ink-500 dark:text-slate-400", children: ["(", issue.code, ")"] }), _jsxs("div", { className: "text-ink-600 dark:text-slate-300", children: ["Quick fix: ", quickFixForValidationCode(issue.code)] })] }, `${issue.filePath}:${issue.line}:${issue.code}:${index}`))), group.issues.length > 12 ? (_jsxs("li", { className: "text-ink-500 dark:text-slate-400", children: ["+", group.issues.length - 12, " more issue(s) in this file."] })) : null] })] }, group.filePath))) })) : (_jsx("p", { className: "mt-2 text-xs text-emerald-700 dark:text-emerald-300", children: "No markdown validation issues found." }))] })) : (_jsx("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: "Validation report unavailable." }))] }), _jsxs("details", { className: "rounded-lg border border-surface-300 bg-surface-50 p-3 text-xs text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: [_jsx("summary", { className: "cursor-pointer font-semibold", children: "Markdown template" }), _jsx("pre", { className: "mt-2 overflow-auto whitespace-pre-wrap text-[11px] leading-5", children: `# Signup Flow Manual QA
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
- [ ] Verify redirect and success state` })] })] }), _jsxs(SurfaceCard, { className: "space-y-4 p-6", children: [_jsxs("div", { className: "grid grid-cols-1 gap-3 lg:grid-cols-[minmax(280px,1fr)_auto]", children: [_jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Suite", _jsx("select", { value: selectedSuiteId, onChange: (event) => {
                                                    const nextSuiteId = event.target.value;
                                                    setSelectedSuiteId(nextSuiteId);
                                                    setRunDetail(null);
                                                    setSelectedCaseId("");
                                                    setAutoLoadedSuiteId("");
                                                }, className: "mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", disabled: loading || busy || suites.length === 0, children: suites.map((suite) => (_jsx("option", { value: suite.id, children: suite.name }, suite.id))) })] }), _jsxs("div", { className: "flex flex-wrap items-end gap-2", children: [_jsx("button", { type: "button", onClick: () => void startRun(true), disabled: loading || busy || !selectedSuiteId, "data-testid": "qa-start-run", className: "rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Start Run" }), _jsx("button", { type: "button", onClick: () => void loadSuites(), disabled: loading || busy, className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Reload Suites" }), _jsx("button", { type: "button", onClick: () => void duplicateSuiteAction(), disabled: loading || busy || !selectedSuiteId, className: "rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-60 dark:border-indigo-800 dark:text-indigo-300", children: "Duplicate Suite (Today)" })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2 rounded-lg border border-surface-200 bg-surface-50 p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("span", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Danger Zone" }), _jsx("button", { type: "button", onClick: () => openDestructiveModal("archive"), disabled: loading || busy || !selectedSuiteId, className: "rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300", children: "Archive Suite" }), _jsx("button", { type: "button", onClick: () => openDestructiveModal("delete"), disabled: loading || busy || !selectedSuiteId, className: "rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-900/50 dark:text-rose-300", children: "Delete Suite Permanently" })] }), runDetail ? (_jsxs("div", { className: "space-y-3 rounded-lg border border-surface-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("div", { className: "grid grid-cols-1 gap-3 md:grid-cols-[220px_minmax(0,1fr)]", children: [_jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Cases", _jsxs("select", { value: caseFilterMode, onChange: (event) => setCaseFilterMode(event.target.value), className: "mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", disabled: busy, children: [_jsx("option", { value: "incomplete", children: "Incomplete (default)" }), _jsx("option", { value: "all", children: "All" }), _jsx("option", { value: "completed", children: "Completed" })] })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Run Summary Notes", _jsx("textarea", { value: runNotes, onChange: (event) => setRunNotes(event.target.value), rows: 2, className: "mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white", placeholder: "Overall run summary (optional)" })] })] }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void finalizeRun(), disabled: busy, "data-testid": "qa-finalize-run", className: "rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-900/50 dark:text-emerald-300", children: "Finalize Run" }), _jsx("button", { type: "button", onClick: () => void downloadRunReportJson(), disabled: busy, className: "rounded-lg border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-800 dark:border-blue-900/50 dark:text-blue-300", children: "Download Report JSON" }), _jsx("button", { type: "button", onClick: () => void downloadRunReportMarkdown(), disabled: busy, className: "rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-800 dark:border-indigo-900/50 dark:text-indigo-300", children: "Download Report Markdown" }), _jsx("button", { type: "button", onClick: () => void sendRunReportWebhook(), disabled: busy, className: "rounded-lg border border-fuchsia-300 px-3 py-2 text-sm font-semibold text-fuchsia-800 dark:border-fuchsia-900/50 dark:text-fuchsia-300", children: "Send Report Webhook" })] })] })) : null, runDetail ? (_jsxs("div", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Run ", _jsx("code", { children: runDetail.run.id }), " \u00B7 status", " ", _jsx("span", { className: `rounded px-2 py-0.5 font-semibold ${statusPillClass(runDetail.run.status)}`, children: runDetail.run.status }), runDetail.run.testedBy ? (_jsxs(_Fragment, { children: [" ", "\u00B7 tester ", _jsx("span", { className: "font-semibold", children: runDetail.run.testedBy })] })) : null] })) : null] }), destructiveModalAction ? (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 px-4", children: _jsxs("div", { ref: destructiveModalRef, role: "dialog", "aria-modal": "true", "aria-labelledby": "qa-destructive-modal-title", "aria-describedby": "qa-destructive-modal-description", className: "w-full max-w-lg rounded-xl border border-surface-300 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900", children: [_jsx("h3", { id: "qa-destructive-modal-title", className: "text-base font-semibold text-ink-900 dark:text-white", children: destructiveModalAction === "archive" ? "Archive Suite" : "Delete Suite Permanently" }), _jsx("p", { id: "qa-destructive-modal-description", className: "mt-2 text-sm text-ink-700 dark:text-slate-200", children: destructiveModalAction === "archive"
                                        ? `Archive "${selectedSuite?.name ?? selectedSuiteId}"? This moves the markdown suite file to archive and removes it from active list.`
                                        : `Permanently delete "${selectedSuite?.name ?? selectedSuiteId}"? This removes the markdown source file and cannot be undone.` }), _jsxs("label", { className: "mt-3 block text-sm text-ink-700 dark:text-slate-200", children: ["Reason (optional)", _jsx("textarea", { ref: destructiveReasonRef, value: destructiveReason, onChange: (event) => setDestructiveReason(event.target.value), rows: 3, className: "mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white", placeholder: "Reason for this destructive action" })] }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Keyboard: ", _jsx("code", { children: "Esc" }), " to cancel, ", _jsx("code", { children: "Ctrl+Enter" }), " to confirm."] }), _jsxs("div", { className: "mt-4 flex flex-wrap justify-end gap-2", children: [_jsx("button", { type: "button", onClick: () => closeDestructiveModal(), disabled: busy, className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Cancel" }), _jsx("button", { type: "button", onClick: () => void confirmDestructiveModal(), disabled: busy, className: destructiveModalAction === "archive"
                                                ? "rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300"
                                                : "rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-900/50 dark:text-rose-300", children: destructiveModalAction === "archive" ? "Confirm Archive" : "Confirm Delete" })] })] }) })) : null, _jsxs(SurfaceCard, { className: "space-y-3 p-4", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Run History" }), _jsx("button", { type: "button", onClick: () => void loadRunHistory(), disabled: busy || runHistoryLoading || !selectedSuiteId, className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Refresh Runs" })] }), runHistoryLoading ? (_jsx("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: "Loading runs..." })) : runHistory.length === 0 ? (_jsx("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: "No runs found for selected suite." })) : (_jsx("div", { className: "max-h-52 space-y-2 overflow-auto", children: runHistory.map((run) => (_jsxs("div", { className: "flex items-center justify-between gap-2 rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("div", { children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: _jsx("code", { children: run.id }) }), _jsxs("p", { className: "text-ink-600 dark:text-slate-300", children: [run.mode, " \u00B7 ", run.status, " \u00B7 ", new Date(run.createdAt).toLocaleString()] })] }), _jsx("button", { type: "button", onClick: () => void openRunFromHistory(run.id, run.status), disabled: busy, className: "rounded-lg border border-brand-300 px-2 py-1 text-xs font-semibold text-brand-700 disabled:opacity-60 dark:border-brand-700 dark:text-brand-300", children: "Open" })] }, run.id))) }))] }), loading ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Loading QA suites..." }) })) : null, !loading && suites.length === 0 ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No QA suites available. Ensure QA runner plugin is enabled (`QA_RUNNER_ENABLED=true`) and permissions are granted." }) })) : null, runDetail ? (_jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Cases" }), runDetail ? (_jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Showing ", filteredCases.length, " of ", runDetail.cases.length] })) : null, _jsxs("div", { className: "mt-3 space-y-2", children: [filteredCases.map((testCase) => (_jsxs("button", { type: "button", onClick: () => setSelectedCaseId(testCase.id), "data-testid": `qa-case-${testCase.id}`, className: [
                                                    "w-full rounded-lg border px-3 py-2 text-left",
                                                    selectedCaseId === testCase.id
                                                        ? "border-brand-400 bg-brand-50 dark:border-brand-500 dark:bg-brand-950/30"
                                                        : "border-surface-300 bg-white dark:border-slate-700 dark:bg-slate-900",
                                                ].join(" "), children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: testCase.title }), _jsx("p", { className: `mt-1 inline-flex rounded px-2 py-0.5 text-xs font-semibold ${statusPillClass(testCase.result?.status ?? "not_started")}`, children: testCase.result?.status ?? "not_started" })] }, testCase.id))), filteredCases.length === 0 ? (_jsx("p", { className: "rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300", children: "No cases match this filter." })) : null] })] }), _jsx(SurfaceCard, { className: "space-y-4 p-6", children: selectedCase ? (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: selectedCase.title }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: [_jsx("span", { className: "font-semibold text-ink-800 dark:text-slate-200", children: "Use case:" }), " ", selectedCase.useCase] }), _jsxs("p", { className: "mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", children: [_jsx("span", { className: "font-semibold", children: "Expected result:" }), " ", selectedCase.expectedResult] })] }), _jsx("div", { className: "space-y-2", children: selectedCase.steps.map((step, index) => (_jsxs("label", { className: "flex items-start gap-3 rounded-lg border border-surface-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("input", { type: "checkbox", checked: step.check?.checked ?? false, onChange: (event) => void toggleStep(step.id, event.target.checked), disabled: busy, "data-testid": `qa-step-${step.id}`, className: "mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsxs("span", { className: "text-ink-700 dark:text-slate-200", children: [index + 1, ". ", step.text] })] }, step.id))) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("input", { value: testerName, onChange: (event) => setTesterName(event.target.value), placeholder: "Tester name", "data-testid": "qa-tester-name", className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" }), _jsx("button", { type: "button", onClick: () => void markCaseDone(), disabled: busy, "data-testid": "qa-mark-done", className: "rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60", children: "Mark Done" }), _jsx("button", { type: "button", onClick: () => void setCaseStatus("passed"), disabled: busy, className: "rounded-lg border border-emerald-300 px-3 py-1.5 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300", children: "Mark Passed" }), _jsx("button", { type: "button", onClick: () => void setCaseStatus("failed"), disabled: busy, className: "rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-900/50 dark:text-rose-300", children: "Mark Failed" }), _jsx("button", { type: "button", onClick: () => void setCaseStatus("blocked"), disabled: busy, className: "rounded-lg border border-amber-300 px-3 py-1.5 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300", children: "Mark Blocked" })] }), selectedCase.result?.testedBy || selectedCase.result?.completedAt ? (_jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", "data-testid": "qa-tester-summary", children: ["Tester: ", _jsx("span", { className: "font-semibold", children: selectedCase.result?.testedBy ?? "n/a" }), " ", selectedCase.result?.completedAt ? (_jsxs(_Fragment, { children: ["\u00B7 Completed ", _jsx("code", { children: selectedCase.result.completedAt })] })) : null] })) : null, _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold text-ink-800 dark:text-slate-200", children: "Notes" }), _jsx("textarea", { value: caseNotes, onChange: (event) => setCaseNotes(event.target.value), rows: 3, "data-testid": "qa-case-notes", className: "mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" }), _jsx("button", { type: "button", onClick: () => void saveNotes(), disabled: busy, "data-testid": "qa-save-notes", className: "mt-2 rounded-lg border border-surface-300 px-3 py-1.5 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Save Notes" })] }), _jsxs("div", { children: [_jsx("h4", { className: "text-sm font-semibold text-ink-800 dark:text-slate-200", children: "Evidence" }), _jsxs("div", { className: "mt-2 grid grid-cols-1 gap-2 md:grid-cols-[140px_1fr_1fr_auto]", children: [_jsxs("select", { value: evidenceType, onChange: (event) => setEvidenceType(event.target.value), className: "rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "link", children: "link" }), _jsx("option", { value: "screenshot", children: "screenshot" }), _jsx("option", { value: "trace", children: "trace" }), _jsx("option", { value: "log", children: "log" })] }), _jsx("input", { value: evidenceLabel, onChange: (event) => setEvidenceLabel(event.target.value), placeholder: "Label", className: "rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: evidenceRef, onChange: (event) => setEvidenceRef(event.target.value), placeholder: "Reference URL/path", className: "rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { type: "button", onClick: () => void addEvidence(), disabled: busy, className: "rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60", children: "Add" })] }), selectedCase.result?.evidence.length ? (_jsx("ul", { className: "mt-3 space-y-1 text-sm text-ink-700 dark:text-slate-200", children: selectedCase.result.evidence.map((item, index) => (_jsxs("li", { children: [_jsx("span", { className: "font-semibold", children: item.type }), " \u00B7 ", item.label, " \u00B7", " ", _jsx("a", { className: "text-brand-600 dark:text-brand-300", href: item.ref, target: "_blank", rel: "noreferrer", children: item.ref })] }, `${item.ref}-${index}`))) })) : null] })] })) : (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Select a case to begin execution." })) })] })) : null] })) : null] }));
};
