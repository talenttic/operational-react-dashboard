import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { addQaCaseEvidence, createQaGeneratedTestsJob, createQaGenerationJob, createQaRun, executeQaAiRun, fetchQaAiExecutionStatus, fetchQaGenerationJob, fetchQaRunDetail, fetchQaSuites, finalizeQaRun, loadQaGeneratedTests, prepareQaAiRun, updateQaCaseResult, updateQaStepCheck, } from "../qa/api";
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
const testProfileOptions = [
    { id: "ui_functional", label: "UI Functional", description: "Core interaction and state behavior." },
    { id: "visual_regression", label: "Visual Regression", description: "Screenshot baseline checks." },
    { id: "accessibility", label: "Accessibility", description: "A11y and semantic validation checks." },
    { id: "integration_e2e", label: "Integration / E2E", description: "Cross-page and dependency flows." },
];
const sleep = async (ms) => await new Promise((resolve) => {
    setTimeout(resolve, ms);
});
export const ManualTestingPage = () => {
    const aiModeEnabled = isEnabled(import.meta.env.VITE_QA_RUNNER_AI_ENABLED, true);
    const [mode, setMode] = useState("manual");
    const [suites, setSuites] = useState([]);
    const [selectedSuiteId, setSelectedSuiteId] = useState("");
    const [runDetail, setRunDetail] = useState(null);
    const [selectedCaseId, setSelectedCaseId] = useState("");
    const [caseNotes, setCaseNotes] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [evidenceType, setEvidenceType] = useState("link");
    const [evidenceLabel, setEvidenceLabel] = useState("");
    const [evidenceRef, setEvidenceRef] = useState("");
    const [generatePrompt, setGeneratePrompt] = useState("");
    const [generatePlugins, setGeneratePlugins] = useState("");
    const [generateRoutes, setGenerateRoutes] = useState("");
    const [generationJob, setGenerationJob] = useState(null);
    const [selectedTestTypes, setSelectedTestTypes] = useState(["ui_functional"]);
    const [loadResult, setLoadResult] = useState(null);
    const [prepareResult, setPrepareResult] = useState(null);
    const [executeResult, setExecuteResult] = useState(null);
    const selectedCase = useMemo(() => {
        if (!runDetail || !selectedCaseId) {
            return null;
        }
        return runDetail.cases.find((item) => item.id === selectedCaseId) ?? null;
    }, [runDetail, selectedCaseId]);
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
    const reloadRunDetail = async (runId) => {
        const detail = await fetchQaRunDetail(runId);
        setRunDetail(detail);
        if (detail.cases.length > 0) {
            setSelectedCaseId((prev) => prev || detail.cases[0].id);
        }
        else {
            setSelectedCaseId("");
        }
    };
    useEffect(() => {
        void loadSuites();
    }, []);
    useEffect(() => {
        setCaseNotes(selectedCase?.result?.notes ?? "");
    }, [selectedCase?.id, selectedCase?.result?.notes]);
    const startRun = async () => {
        if (!selectedSuiteId) {
            setError("Select a suite before starting a run.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            const run = await createQaRun(selectedSuiteId);
            await reloadRunDetail(run.id);
        }
        catch (startError) {
            setError(startError instanceof Error ? startError.message : "Failed to start QA run");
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
        if (!prepareResult) {
            setError("Prepare AI run before executing.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            const started = await executeQaAiRun({
                runId: prepareResult.runId,
                executionJobId: prepareResult.executionJobId,
            });
            setExecuteResult(started);
            for (let attempt = 0; attempt < 40; attempt += 1) {
                const status = await fetchQaAiExecutionStatus({
                    runId: prepareResult.runId,
                    executionJobId: prepareResult.executionJobId,
                });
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
                });
                if (status.status === "completed" || status.status === "failed" || status.status === "cancelled") {
                    await reloadRunDetail(status.runId);
                    break;
                }
                await sleep(1000);
            }
        }
        catch (executeError) {
            setError(executeError instanceof Error ? executeError.message : "Failed to execute AI run");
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
            await updateQaCaseResult(runDetail.run.id, selectedCase.id, { notes: caseNotes });
            await reloadRunDetail(runDetail.run.id);
        }
        catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Failed to save notes");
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
            await finalizeQaRun(runDetail.run.id);
            await reloadRunDetail(runDetail.run.id);
        }
        catch (finalizeError) {
            setError(finalizeError instanceof Error ? finalizeError.message : "Failed to finalize run");
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "QA Runner", subtitle: "Manual execution and AI-driven checklist generation.", badges: ["QA Runner", mode === "manual" ? "Manual Mode" : "AI Mode", "Phase 2"] }), _jsxs(SurfaceCard, { className: "space-y-4 p-6", children: [_jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => setMode("manual"), className: `rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === "manual"
                                    ? "bg-brand-500 text-white"
                                    : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"}`, children: "Manual Mode" }), _jsx("button", { type: "button", onClick: () => setMode("ai"), disabled: !aiModeEnabled, className: `rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === "ai"
                                    ? "bg-brand-500 text-white"
                                    : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"} disabled:opacity-60`, children: "AI Mode" })] }), error ? (_jsx("p", { className: "rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200", children: error })) : null] }), mode === "ai" ? (_jsx(SurfaceCard, { className: "space-y-4 p-6", children: !aiModeEnabled ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "AI mode is disabled (`VITE_QA_RUNNER_AI_ENABLED=false`)." })) : (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold text-ink-800 dark:text-slate-200", children: "Feature Use Case Prompt" }), _jsx("textarea", { value: generatePrompt, onChange: (event) => setGeneratePrompt(event.target.value), rows: 4, placeholder: "Example: Trello -> AI/RAG -> InDesign -> Canto pipeline runs.", className: "mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("div", { className: "grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("select", { value: selectedSuiteId, onChange: (event) => setSelectedSuiteId(event.target.value), className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: suites.map((suite) => (_jsx("option", { value: suite.id, children: suite.name }, suite.id))) }), _jsx("input", { value: generatePlugins, onChange: (event) => setGeneratePlugins(event.target.value), placeholder: "plugin scope (comma separated)", className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: generateRoutes, onChange: (event) => setGenerateRoutes(event.target.value), placeholder: "route scope (comma separated)", className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "grid grid-cols-1 gap-2 md:grid-cols-2", children: testProfileOptions.map((profile) => (_jsxs("label", { className: "flex items-start gap-2 rounded-lg border border-surface-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("input", { type: "checkbox", checked: selectedTestTypes.includes(profile.id), onChange: () => toggleTestType(profile.id), className: "mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsxs("span", { children: [_jsx("span", { className: "block font-semibold text-ink-900 dark:text-white", children: profile.label }), _jsx("span", { className: "block text-xs text-ink-600 dark:text-slate-300", children: profile.description })] })] }, profile.id))) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void runGeneration(), disabled: busy, className: "rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Generate Checklist" }), _jsx("button", { type: "button", onClick: () => void runGenerateTests(), disabled: busy, className: "rounded-lg border border-brand-300 px-3 py-2 text-sm font-semibold text-brand-700 disabled:opacity-60 dark:border-brand-700 dark:text-brand-300", children: "Generate Tests" }), _jsx("button", { type: "button", onClick: () => void loadGeneratedTestsAction(), disabled: busy || !generationJob, className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Load Tests" }), _jsx("button", { type: "button", onClick: () => void prepareAiRunAction(), disabled: busy || !generationJob, className: "rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300", children: "Prepare AI Run" }), _jsx("button", { type: "button", onClick: () => void executeAiRunAction(), disabled: busy || !prepareResult, className: "rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Execute AI Run" }), generationJob ? (_jsx("button", { type: "button", onClick: () => void fetchQaGenerationJob(generationJob.id).then(setGenerationJob).catch(() => undefined), disabled: busy, className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Refresh Job" })) : null] }), generationJob ? (_jsxs("div", { className: "space-y-3 rounded-lg border border-surface-300 p-4 dark:border-slate-700", children: [_jsxs("p", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Job ", _jsx("code", { children: generationJob.id }), " \u00B7 status ", _jsx("span", { className: "font-semibold", children: generationJob.status })] }), generationJob.result ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: generationJob.result.suiteName }), _jsx("div", { className: "space-y-2", children: generationJob.result.cases.map((item, index) => (_jsxs("div", { className: "rounded-lg border border-surface-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: item.title }), _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: item.useCase }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["Expected: ", item.expectedResult] }), _jsx("ul", { className: "mt-2 list-disc pl-5 text-xs text-ink-700 dark:text-slate-200", children: item.steps.map((step, stepIndex) => (_jsx("li", { children: step }, `${item.title}-step-${stepIndex}`))) })] }, `${item.title}-${index}`))) })] })) : null, generationJob.error ? (_jsx("p", { className: "text-sm text-rose-700 dark:text-rose-300", children: generationJob.error })) : null] })) : null, loadResult ? (_jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900", children: ["Loaded ", _jsx("span", { className: "font-semibold", children: loadResult.loadedCount }), " generated tests at", " ", _jsx("code", { children: loadResult.loadedAt }), "."] })) : null, prepareResult ? (_jsxs("div", { className: "rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", children: ["AI run prepared for ", _jsx("code", { children: prepareResult.runId }), " with", " ", _jsx("span", { className: "font-semibold", children: prepareResult.selectedTestTypes.join(", ") }), "."] })) : null, executeResult ? (_jsxs("div", { className: executeResult.status === "failed"
                                ? "rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200"
                                : "rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200", children: ["AI run ", executeResult.status, ". Artifacts:", " ", _jsx("code", { children: executeResult.artifacts.reportRef }), ", ", _jsx("code", { children: executeResult.artifacts.traceRef }), ",", " ", _jsx("code", { children: executeResult.artifacts.videoRef }), executeResult.error ? _jsxs(_Fragment, { children: [" \u00B7 Error: ", executeResult.error] }) : null] })) : null] })) })) : null, mode === "manual" ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { className: "space-y-4 p-6", children: [_jsxs("div", { className: "flex flex-wrap items-end gap-3", children: [_jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Suite", _jsx("select", { value: selectedSuiteId, onChange: (event) => setSelectedSuiteId(event.target.value), className: "mt-1 block rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", disabled: loading || busy || suites.length === 0, children: suites.map((suite) => (_jsx("option", { value: suite.id, children: suite.name }, suite.id))) })] }), _jsx("button", { type: "button", onClick: () => void startRun(), disabled: loading || busy || !selectedSuiteId, className: "rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Start Run" }), _jsx("button", { type: "button", onClick: () => void loadSuites(), disabled: loading || busy, className: "rounded-lg border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Reload Suites" }), runDetail ? (_jsx("button", { type: "button", onClick: () => void finalizeRun(), disabled: busy, className: "rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-900/50 dark:text-emerald-300", children: "Finalize Run" })) : null] }), runDetail ? (_jsxs("div", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Run ", _jsx("code", { children: runDetail.run.id }), " \u00B7 status", " ", _jsx("span", { className: `rounded px-2 py-0.5 font-semibold ${statusPillClass(runDetail.run.status)}`, children: runDetail.run.status })] })) : null] }), loading ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Loading QA suites..." }) })) : null, !loading && suites.length === 0 ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No QA suites available. Ensure QA runner plugin is enabled (`QA_RUNNER_ENABLED=true`) and permissions are granted." }) })) : null, runDetail ? (_jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Cases" }), _jsx("div", { className: "mt-3 space-y-2", children: runDetail.cases.map((testCase) => (_jsxs("button", { type: "button", onClick: () => setSelectedCaseId(testCase.id), className: [
                                                "w-full rounded-lg border px-3 py-2 text-left",
                                                selectedCaseId === testCase.id
                                                    ? "border-brand-400 bg-brand-50 dark:border-brand-500 dark:bg-brand-950/30"
                                                    : "border-surface-300 bg-white dark:border-slate-700 dark:bg-slate-900",
                                            ].join(" "), children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: testCase.title }), _jsx("p", { className: `mt-1 inline-flex rounded px-2 py-0.5 text-xs font-semibold ${statusPillClass(testCase.result?.status ?? "not_started")}`, children: testCase.result?.status ?? "not_started" })] }, testCase.id))) })] }), _jsx(SurfaceCard, { className: "space-y-4 p-6", children: selectedCase ? (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: selectedCase.title }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: [_jsx("span", { className: "font-semibold text-ink-800 dark:text-slate-200", children: "Use case:" }), " ", selectedCase.useCase] }), _jsxs("p", { className: "mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", children: [_jsx("span", { className: "font-semibold", children: "Expected result:" }), " ", selectedCase.expectedResult] })] }), _jsx("div", { className: "space-y-2", children: selectedCase.steps.map((step, index) => (_jsxs("label", { className: "flex items-start gap-3 rounded-lg border border-surface-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("input", { type: "checkbox", checked: step.check?.checked ?? false, onChange: (event) => void toggleStep(step.id, event.target.checked), disabled: busy, className: "mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsxs("span", { className: "text-ink-700 dark:text-slate-200", children: [index + 1, ". ", step.text] })] }, step.id))) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void setCaseStatus("passed"), disabled: busy, className: "rounded-lg border border-emerald-300 px-3 py-1.5 text-sm font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-900/50 dark:text-emerald-300", children: "Mark Passed" }), _jsx("button", { type: "button", onClick: () => void setCaseStatus("failed"), disabled: busy, className: "rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-900/50 dark:text-rose-300", children: "Mark Failed" }), _jsx("button", { type: "button", onClick: () => void setCaseStatus("blocked"), disabled: busy, className: "rounded-lg border border-amber-300 px-3 py-1.5 text-sm font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-900/50 dark:text-amber-300", children: "Mark Blocked" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold text-ink-800 dark:text-slate-200", children: "Notes" }), _jsx("textarea", { value: caseNotes, onChange: (event) => setCaseNotes(event.target.value), rows: 3, className: "mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-ink-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" }), _jsx("button", { type: "button", onClick: () => void saveNotes(), disabled: busy, className: "mt-2 rounded-lg border border-surface-300 px-3 py-1.5 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Save Notes" })] }), _jsxs("div", { children: [_jsx("h4", { className: "text-sm font-semibold text-ink-800 dark:text-slate-200", children: "Evidence" }), _jsxs("div", { className: "mt-2 grid grid-cols-1 gap-2 md:grid-cols-[140px_1fr_1fr_auto]", children: [_jsxs("select", { value: evidenceType, onChange: (event) => setEvidenceType(event.target.value), className: "rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "link", children: "link" }), _jsx("option", { value: "screenshot", children: "screenshot" }), _jsx("option", { value: "trace", children: "trace" }), _jsx("option", { value: "log", children: "log" })] }), _jsx("input", { value: evidenceLabel, onChange: (event) => setEvidenceLabel(event.target.value), placeholder: "Label", className: "rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: evidenceRef, onChange: (event) => setEvidenceRef(event.target.value), placeholder: "Reference URL/path", className: "rounded-lg border border-surface-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { type: "button", onClick: () => void addEvidence(), disabled: busy, className: "rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60", children: "Add" })] }), selectedCase.result?.evidence.length ? (_jsx("ul", { className: "mt-3 space-y-1 text-sm text-ink-700 dark:text-slate-200", children: selectedCase.result.evidence.map((item, index) => (_jsxs("li", { children: [_jsx("span", { className: "font-semibold", children: item.type }), " \u00B7 ", item.label, " \u00B7", " ", _jsx("a", { className: "text-brand-600 dark:text-brand-300", href: item.ref, target: "_blank", rel: "noreferrer", children: item.ref })] }, `${item.ref}-${index}`))) })) : null] })] })) : (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Select a case to begin execution." })) })] })) : null] })) : null] }));
};
