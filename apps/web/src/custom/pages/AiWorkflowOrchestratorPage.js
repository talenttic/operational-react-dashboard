import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { WorkflowTimelinePanel } from "../../components/WorkflowTimelinePanel";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { useWorkflowTimeline } from "../../workflows/useWorkflowTimeline";
const defaultSettings = {
    enabled: false,
    analysisMode: "deterministic",
    llmProvider: "none",
    llmModel: "gpt-4.1-mini",
    llmBaseUrl: null,
    llmApiKeyRef: null,
    temperature: 0.1,
    topP: 1,
    maxTokens: 1200,
    briefValidationPrompt: "Validate campaign brief completeness and identify missing mandatory fields before concept generation.",
    updatedAt: "",
};
const defaultBriefJson = JSON.stringify({
    campaignName: "Summer Launch",
    campaignObjective: "Drive registrations",
    dates: "2026-06-10",
    targetAudience: "Families",
    locations: ["London", "Leeds"],
    keyMessaging: "Book early and save",
    ctas: ["Book now"],
    assetTier: "silver",
    requiredFormats: ["a4_poster", "facebook_1200x628"],
    deadlines: "2026-06-02",
}, null, 2);
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/ai-workflows/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/ai-workflows/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
export const AiWorkflowOrchestratorPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const params = useParams();
    const activeSection = useMemo(() => resolveSection(location.pathname), [location.pathname]);
    const [settings, setSettings] = useState(defaultSettings);
    const [savingSettings, setSavingSettings] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [briefJson, setBriefJson] = useState(defaultBriefJson);
    const [analysis, setAnalysis] = useState(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [boardId, setBoardId] = useState("arc-board");
    const [cardId, setCardId] = useState(`card-${Date.now()}`);
    const [instruction, setInstruction] = useState("Validate and prepare campaign brief for concept stage.");
    const [createRunLoading, setCreateRunLoading] = useState(false);
    const [runs, setRuns] = useState([]);
    const [selectedRunId, setSelectedRunId] = useState("");
    const [runDetail, setRunDetail] = useState(null);
    const [capability, setCapability] = useState(null);
    const runEventsEndpoint = selectedRunId
        ? `${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(selectedRunId)}/events?limit=100`
        : null;
    const { events: runEvents, loading: eventsLoading, refresh: refreshRunEvents, } = useWorkflowTimeline({
        endpoint: runEventsEndpoint,
        onError: (message) => setError(message),
    });
    const secondaryButtonClass = "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/ai-workflows" : `/plugins/ai-workflows/${section}`);
    };
    const loadData = async () => {
        setLoading(true);
        setError("");
        try {
            const [settingsResponse, runsResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/ai-workflows/settings`),
                apiFetch(`${API_URL}/plugin/ai-workflows/runs?limit=20`),
            ]);
            if (!settingsResponse.ok) {
                throw new Error(`Failed to load AI settings (${settingsResponse.status})`);
            }
            if (!runsResponse.ok) {
                throw new Error(`Failed to load AI runs (${runsResponse.status})`);
            }
            const settingsJson = (await settingsResponse.json());
            const runsJson = (await runsResponse.json());
            setSettings(settingsJson.data ?? defaultSettings);
            setRuns(runsJson.data ?? []);
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load AI workflow data");
        }
        finally {
            setLoading(false);
        }
    };
    const loadRunDetail = async (runId) => {
        try {
            const detailResponse = await apiFetch(`${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(runId)}`);
            if (!detailResponse.ok) {
                throw new Error(`Failed to load run detail (${detailResponse.status})`);
            }
            const json = (await detailResponse.json());
            setRunDetail(json.data ?? null);
            setSelectedRunId(runId);
            navigate(`/plugins/ai-workflows/${encodeURIComponent(runId)}`, { replace: true });
        }
        catch (runError) {
            setError(runError instanceof Error ? runError.message : "Failed to load run detail");
        }
    };
    useEffect(() => {
        void loadData();
    }, []);
    useEffect(() => {
        const loadCapability = async () => {
            const response = await apiFetch(`${API_URL}/plugin/capabilities/ai-workflows`);
            if (!response.ok) {
                return;
            }
            const json = (await response.json());
            setCapability(json.data ?? null);
        };
        void loadCapability();
    }, []);
    useEffect(() => {
        if (!params.id) {
            return;
        }
        void loadRunDetail(params.id);
    }, [params.id]);
    const parsedBrief = useMemo(() => {
        try {
            return JSON.parse(briefJson);
        }
        catch {
            return null;
        }
    }, [briefJson]);
    const saveSettings = async () => {
        setSavingSettings(true);
        setError("");
        setSuccess("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/ai-workflows/settings`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(settings),
            });
            if (!response.ok) {
                throw new Error(`Failed to save settings (${response.status})`);
            }
            const json = (await response.json());
            setSettings(json.data ?? settings);
            setSuccess("AI settings updated.");
        }
        catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Failed to save AI settings");
        }
        finally {
            setSavingSettings(false);
        }
    };
    const runAnalysis = async () => {
        if (!parsedBrief) {
            setError("Brief JSON is invalid.");
            return;
        }
        setAnalyzing(true);
        setError("");
        setSuccess("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/ai-workflows/briefs/analyze`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ brief: parsedBrief }),
            });
            if (!response.ok) {
                throw new Error(`Failed to analyze brief (${response.status})`);
            }
            const json = (await response.json());
            setAnalysis(json.data ?? null);
            setSuccess("Brief analyzed.");
        }
        catch (analysisError) {
            setError(analysisError instanceof Error ? analysisError.message : "Failed to analyze brief");
        }
        finally {
            setAnalyzing(false);
        }
    };
    const createTrelloRun = async () => {
        if (!parsedBrief) {
            setError("Brief JSON is invalid.");
            return;
        }
        setCreateRunLoading(true);
        setError("");
        setSuccess("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/ai-workflows/triggers/trello`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    boardId,
                    cardId,
                    instruction,
                    brief: parsedBrief,
                    analyzeBrief: true,
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create workflow run (${response.status})`);
            }
            const json = (await response.json());
            if (json.analysis) {
                setAnalysis(json.analysis);
            }
            if (json.data?.id) {
                await Promise.all([loadData(), loadRunDetail(json.data.id)]);
            }
            else {
                await loadData();
            }
            setSuccess("Trello-triggered workflow run created.");
        }
        catch (runError) {
            setError(runError instanceof Error ? runError.message : "Failed to create workflow run");
        }
        finally {
            setCreateRunLoading(false);
        }
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "AI Workflow Orchestrator", subtitle: "Configure LLM settings, validate Trello briefs with AI analysis, and run workflow executions." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "AI Workflows Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "ai-workflows-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Run timeline, brief analysis, trigger, and execution detail" })] }), _jsxs("button", { type: "button", "data-testid": "ai-workflows-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Provider, model, prompt, and guardrail controls" })] }), _jsxs("button", { type: "button", "data-testid": "ai-workflows-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-6", children: [error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, success ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-emerald-600", children: success }) })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [_jsx(SurfaceCard, { children: _jsxs("div", { className: "flex items-center justify-between gap-4", children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "AI plugin status: use these settings to enable deterministic or LLM-assisted brief analysis in workflows." }), _jsx("button", { type: "button", onClick: () => void loadData(), disabled: loading, className: secondaryButtonClass, children: loading ? "Refreshing..." : "Refresh" })] }) }), capability ? (_jsxs(SurfaceCard, { "data-testid": "ai-workflow-capability-contract", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Capability Contract" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Workflow-facing contract used by orchestration to bind trigger/action settings." }), _jsxs("div", { className: "mt-3 rounded-md border border-surface-300 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("p", { className: "font-semibold text-ink-900 dark:text-white", children: ["settings: ", capability.settingsSchema.schema, " v", capability.settingsSchema.version] }), _jsx("p", { className: "mt-2 font-medium text-ink-700 dark:text-slate-200", children: "Triggers" }), _jsx("div", { className: "mt-1 flex flex-wrap gap-1.5", children: capability.triggers.map((trigger) => (_jsx("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: trigger.key }, trigger.key))) }), _jsx("p", { className: "mt-2 font-medium text-ink-700 dark:text-slate-200", children: "Actions" }), _jsx("div", { className: "mt-1 flex flex-wrap gap-1.5", children: capability.actions.map((action) => (_jsx("span", { className: "rounded bg-brand-100 px-2 py-0.5 text-xs text-brand-700 dark:bg-brand-900/40 dark:text-brand-200", children: action.key }, action.key))) })] })] })) : null] })) : null, activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Provider Controls" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure provider, model, API reference, and base URL used by LLM-assisted brief analysis." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Determinism & Guardrails" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Control temperature/topP/max tokens and keep analysis deterministic by default for repeatable results." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "AI Workflows orchestrates brief validation and run decisions while keeping execution traceable and policy-gated." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Integration Mode" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Standalone for manual/trello-triggered runs, or integrated with Campaign Pipelines, Policy Engine, and Approval Workflows." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Trigger from Trello update, analyze brief for completeness, return typed decision, and dispatch next action with audit trail." })] })] })) : null, activeSection !== "info" ? (_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "LLM Settings" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-3", children: [_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Enabled", _jsxs("select", { value: settings.enabled ? "yes" : "no", onChange: (event) => setSettings((prev) => ({ ...prev, enabled: event.target.value === "yes" })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "no", children: "Disabled" }), _jsx("option", { value: "yes", children: "Enabled" })] })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Analysis mode", _jsxs("select", { value: settings.analysisMode, onChange: (event) => setSettings((prev) => ({ ...prev, analysisMode: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "deterministic", children: "deterministic" }), _jsx("option", { value: "llm_assisted", children: "llm_assisted" })] })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Provider", _jsxs("select", { value: settings.llmProvider, onChange: (event) => setSettings((prev) => ({ ...prev, llmProvider: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "none", children: "none" }), _jsx("option", { value: "openai", children: "openai" }), _jsx("option", { value: "azure_openai", children: "azure_openai" }), _jsx("option", { value: "anthropic", children: "anthropic" }), _jsx("option", { value: "custom", children: "custom" })] })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Model", _jsx("input", { value: settings.llmModel, onChange: (event) => setSettings((prev) => ({ ...prev, llmModel: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["API key reference", _jsx("input", { value: settings.llmApiKeyRef ?? "", onChange: (event) => setSettings((prev) => ({ ...prev, llmApiKeyRef: event.target.value || null })), placeholder: "secret://ai/openai_key", className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Base URL", _jsx("input", { value: settings.llmBaseUrl ?? "", onChange: (event) => setSettings((prev) => ({ ...prev, llmBaseUrl: event.target.value || null })), placeholder: "https://api.openai.com/v1", className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Temperature", _jsx("input", { type: "number", step: "0.1", min: 0, max: 2, value: settings.temperature, onChange: (event) => setSettings((prev) => ({ ...prev, temperature: Number(event.target.value || 0) })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Top P", _jsx("input", { type: "number", step: "0.05", min: 0, max: 1, value: settings.topP, onChange: (event) => setSettings((prev) => ({ ...prev, topP: Number(event.target.value || 0) })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Max tokens", _jsx("input", { type: "number", min: 128, max: 8192, value: settings.maxTokens, onChange: (event) => setSettings((prev) => ({ ...prev, maxTokens: Number(event.target.value || 0) })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] })] }), _jsxs("label", { className: "mt-3 block text-xs text-ink-600 dark:text-slate-300", children: ["Brief validation prompt", _jsx("textarea", { value: settings.briefValidationPrompt, onChange: (event) => setSettings((prev) => ({ ...prev, briefValidationPrompt: event.target.value })), rows: 3, className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", onClick: () => void saveSettings(), disabled: savingSettings, className: secondaryButtonClass, children: savingSettings ? "Saving..." : "Save Settings" }) })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Analyze Brief" }), _jsx("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: "Paste a Trello brief JSON payload and run AI validation before moving to Stage B." }), _jsx("textarea", { value: briefJson, onChange: (event) => setBriefJson(event.target.value), rows: 14, className: "mt-3 w-full rounded-md border border-ink-200 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void runAnalysis(), disabled: analyzing, className: secondaryButtonClass, children: analyzing ? "Analyzing..." : "Analyze Brief" }), _jsx("button", { type: "button", onClick: () => setBriefJson(defaultBriefJson), className: secondaryButtonClass, children: "Reset Sample" })] }), analysis ? (_jsxs("div", { className: "mt-3 rounded-md border border-ink-200 p-3 text-sm dark:border-slate-700", children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: analysis.summary }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["completeness: ", analysis.completenessScore, "% | recommended mode: ", analysis.recommendedMode, " | next stage:", " ", analysis.nextStage] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["llm mode: ", analysis.llm.mode, " | provider: ", analysis.llm.provider, " | model: ", analysis.llm.model] }), analysis.missingFields.length > 0 ? (_jsxs("p", { className: "mt-2 text-xs text-rose-500", children: ["missing: ", analysis.missingFields.join(", ")] })) : null, analysis.warnings.length > 0 ? (_jsxs("p", { className: "mt-1 text-xs text-amber-500", children: ["warnings: ", analysis.warnings.join(" | ")] })) : null] })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Trigger Trello Workflow Run" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-3", children: [_jsx("input", { value: boardId, onChange: (event) => setBoardId(event.target.value), placeholder: "board id", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: cardId, onChange: (event) => setCardId(event.target.value), placeholder: "card id", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: instruction, onChange: (event) => setInstruction(event.target.value), placeholder: "workflow instruction", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", onClick: () => void createTrelloRun(), disabled: createRunLoading, className: secondaryButtonClass, children: createRunLoading ? "Creating..." : "Create Workflow Run" }) })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Recent Runs" }), _jsx("div", { className: "mt-3 overflow-x-auto", children: _jsxs("table", { className: "w-full min-w-[840px] border-collapse text-left text-sm", children: [_jsx("thead", { children: _jsxs("tr", { className: "border-b border-ink-200 dark:border-slate-700", children: [_jsx("th", { className: "py-2", children: "Run" }), _jsx("th", { className: "py-2", children: "Trigger" }), _jsx("th", { className: "py-2", children: "Workflow" }), _jsx("th", { className: "py-2", children: "Status" }), _jsx("th", { className: "py-2", children: "Created" }), _jsx("th", { className: "py-2", children: "Action" })] }) }), _jsxs("tbody", { children: [runs.map((run) => (_jsxs("tr", { className: "border-b border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "py-2 font-mono text-xs", children: run.id }), _jsx("td", { className: "py-2", children: run.triggerType }), _jsx("td", { className: "py-2", children: run.workflowKey }), _jsx("td", { className: "py-2", children: run.status }), _jsx("td", { className: "py-2", children: run.createdAt }), _jsx("td", { className: "py-2", children: _jsx("button", { type: "button", onClick: () => void loadRunDetail(run.id), className: secondaryButtonClass, children: "Open" }) })] }, run.id))), runs.length === 0 ? (_jsx("tr", { children: _jsx("td", { colSpan: 6, className: "py-3 text-xs text-ink-500 dark:text-slate-400", children: "No workflow runs yet." }) })) : null] })] }) })] }), runDetail ? (_jsxs(SurfaceCard, { children: [_jsxs("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: ["Run Detail: ", selectedRunId] }), _jsxs("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: ["status: ", runDetail.run.status, " | steps: ", runDetail.steps.length, " | decisions: ", runDetail.decisions.length, " | dispatches: ", runDetail.dispatches.length] }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs font-semibold text-ink-700 dark:text-slate-200", children: "Input JSON" }), _jsx("pre", { className: "mt-1 overflow-auto rounded-md border border-ink-200 bg-surface-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-900", children: runDetail.run.inputJson })] }), _jsxs("div", { children: [_jsx("p", { className: "text-xs font-semibold text-ink-700 dark:text-slate-200", children: "Decision JSON" }), _jsx("pre", { className: "mt-1 overflow-auto rounded-md border border-ink-200 bg-surface-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-900", children: runDetail.run.decisionJson ?? "(none)" })] })] }), _jsx(WorkflowTimelinePanel, { title: "Standardized Run Events", events: runEvents, loading: eventsLoading, onRefresh: selectedRunId ? refreshRunEvents : undefined, testId: "ai-workflows-run-events", refreshTestId: "ai-workflows-run-events-refresh", emptyText: "No run events recorded yet." }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", onClick: () => {
                                                        setRunDetail(null);
                                                        setSelectedRunId("");
                                                        navigate("/plugins/ai-workflows", { replace: true });
                                                    }, className: secondaryButtonClass, children: "Close Detail" }) })] })) : null] })) : null] })] })] }));
};
