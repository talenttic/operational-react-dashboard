import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
export const AiWorkflowOrchestratorPage = () => {
    const navigate = useNavigate();
    const { id: routeRunId } = useParams();
    const [runs, setRuns] = useState([]);
    const [selectedRunId, setSelectedRunId] = useState("");
    const [detail, setDetail] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [workflowKey, setWorkflowKey] = useState("trello_to_design_pipeline");
    const [inputJson, setInputJson] = useState('{"ticketId":"TRELLO-1","task":"generate_layout"}');
    const [idempotencyKey, setIdempotencyKey] = useState("");
    const [trelloBoardId, setTrelloBoardId] = useState("board-demo");
    const [trelloCardId, setTrelloCardId] = useState("card-demo");
    const [trelloInstruction, setTrelloInstruction] = useState("Create ad draft and send to InDesign + Canto");
    const selectedRun = useMemo(() => runs.find((run) => run.id === selectedRunId) ?? null, [runs, selectedRunId]);
    const selectRun = (runId, pushRoute = true) => {
        setSelectedRunId(runId);
        if (pushRoute) {
            navigate(`/plugins/ai-workflows/${encodeURIComponent(runId)}`);
        }
    };
    const loadRuns = async () => {
        const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs?limit=50`);
        if (!response.ok) {
            throw new Error(`Failed to load workflow runs (${response.status})`);
        }
        const json = (await response.json());
        const nextRuns = json.data ?? [];
        setRuns(nextRuns);
        if (!selectedRunId && !routeRunId && nextRuns.length > 0) {
            setSelectedRunId(nextRuns[0].id);
        }
    };
    const loadDetail = async (runId) => {
        if (!runId) {
            setDetail(null);
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(runId)}`);
        if (!response.ok) {
            throw new Error(`Failed to load run detail (${response.status})`);
        }
        const json = (await response.json());
        setDetail(json.data ?? null);
    };
    const refreshAll = async (nextSelectedRunId) => {
        setLoading(true);
        setError("");
        try {
            await loadRuns();
            const targetRunId = nextSelectedRunId ?? selectedRunId;
            if (targetRunId) {
                await loadDetail(targetRunId);
            }
        }
        catch (refreshError) {
            setError(refreshError instanceof Error ? refreshError.message : "Failed to load AI workflow data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void refreshAll();
    }, []);
    useEffect(() => {
        if (!routeRunId) {
            return;
        }
        const decoded = decodeURIComponent(routeRunId);
        setSelectedRunId(decoded);
    }, [routeRunId]);
    useEffect(() => {
        if (!selectedRunId) {
            setDetail(null);
            return;
        }
        void loadDetail(selectedRunId).catch((loadError) => {
            setError(loadError instanceof Error ? loadError.message : "Failed to load workflow detail");
        });
    }, [selectedRunId]);
    const createRun = async () => {
        let parsedInput = {};
        try {
            parsedInput = JSON.parse(inputJson);
        }
        catch {
            throw new Error("Input JSON must be valid JSON");
        }
        const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                workflowKey,
                triggerType: "api",
                input: parsedInput,
                idempotencyKey: idempotencyKey.trim() || undefined,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to create run (${response.status})`);
        }
        const json = (await response.json());
        const createdId = json.data?.id ?? "";
        if (createdId) {
            selectRun(createdId);
        }
        await refreshAll(createdId);
    };
    const triggerTrello = async () => {
        const response = await apiFetch(`${API_URL}/plugin/ai-workflows/triggers/trello`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                boardId: trelloBoardId,
                cardId: trelloCardId,
                instruction: trelloInstruction,
                idempotencyKey: idempotencyKey.trim() || undefined,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to trigger Trello workflow (${response.status})`);
        }
        const json = (await response.json());
        const createdId = json.data?.id ?? "";
        if (createdId) {
            selectRun(createdId);
        }
        await refreshAll(createdId);
    };
    const replayRun = async () => {
        if (!selectedRunId) {
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(selectedRunId)}/replay`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(`Failed to replay run (${response.status})`);
        }
        const json = (await response.json());
        const replayedId = json.data?.id ?? "";
        if (replayedId) {
            selectRun(replayedId);
        }
        await refreshAll(replayedId);
    };
    const dispatchRun = async () => {
        if (!selectedRunId) {
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(selectedRunId)}/dispatch`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                targetSystem: "indesign",
                endpoint: "/jobs/create-design",
                payload: {
                    runId: selectedRunId,
                    decision: detail?.decisions[0] ?? null,
                },
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to dispatch run (${response.status})`);
        }
        await refreshAll(selectedRunId);
    };
    const retryDispatch = async (dispatchId) => {
        const response = await apiFetch(`${API_URL}/plugin/ai-workflows/dispatches/${encodeURIComponent(dispatchId)}/retry`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(`Failed to retry dispatch (${response.status})`);
        }
        await refreshAll(selectedRunId || undefined);
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsx(SectionHeader, { title: "AI Workflow Orchestrator", subtitle: "Trigger pipeline runs, inspect deterministic decision flow, replay, and dispatch downstream actions." }), error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsx(SurfaceCard, { children: _jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsxs("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: ["Open this page at ", _jsx("code", { children: "/plugins/ai-workflows" }), " or ", _jsx("code", { children: "/plugins/ai-workflows/:id" }), "."] }), _jsx("button", { type: "button", onClick: () => void refreshAll(), disabled: loading, className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: loading ? "Refreshing..." : "Refresh" })] }) }), _jsxs("div", { className: "grid grid-cols-1 gap-4 xl:grid-cols-2", children: [_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Create API Run" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3", children: [_jsx("input", { value: workflowKey, onChange: (event) => setWorkflowKey(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", placeholder: "Workflow key" }), _jsx("textarea", { value: inputJson, onChange: (event) => setInputJson(event.target.value), rows: 4, className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: idempotencyKey, onChange: (event) => setIdempotencyKey(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", placeholder: "Idempotency key (optional)" }), _jsx("button", { type: "button", onClick: () => void createRun().catch((createError) => {
                                            setError(createError instanceof Error ? createError.message : "Failed to create run");
                                        }), className: "w-fit rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Create Run" })] })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Trigger from Trello" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3", children: [_jsx("input", { value: trelloBoardId, onChange: (event) => setTrelloBoardId(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", placeholder: "Board ID" }), _jsx("input", { value: trelloCardId, onChange: (event) => setTrelloCardId(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", placeholder: "Card ID" }), _jsx("input", { value: trelloInstruction, onChange: (event) => setTrelloInstruction(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", placeholder: "Instruction" }), _jsx("button", { type: "button", onClick: () => void triggerTrello().catch((triggerError) => {
                                            setError(triggerError instanceof Error ? triggerError.message : "Failed to trigger Trello workflow");
                                        }), className: "w-fit rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Trigger Trello" })] })] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4 xl:grid-cols-3", children: [_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Recent Runs" }), _jsxs("div", { className: "mt-3 space-y-2", children: [runs.map((run) => (_jsxs("button", { type: "button", onClick: () => selectRun(run.id), className: `w-full rounded-lg border px-3 py-2 text-left text-sm transition ${run.id === selectedRunId
                                            ? "border-brand-400 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-900/20 dark:text-brand-100"
                                            : "border-ink-200 text-ink-700 hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"}`, children: [_jsx("p", { className: "font-semibold", children: run.workflowKey }), _jsx("p", { className: "text-xs", children: run.id }), _jsx("p", { className: "text-xs", children: run.status })] }, run.id))), runs.length === 0 ? _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No runs yet." }) : null] })] }), _jsxs(SurfaceCard, { className: "xl:col-span-2", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Run Detail" }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { type: "button", onClick: () => void replayRun().catch((replayError) => {
                                                    setError(replayError instanceof Error ? replayError.message : "Failed to replay run");
                                                }), disabled: !selectedRun, className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Replay" }), _jsx("button", { type: "button", onClick: () => void dispatchRun().catch((dispatchError) => {
                                                    setError(dispatchError instanceof Error ? dispatchError.message : "Failed to dispatch run");
                                                }), disabled: !selectedRun, className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Dispatch" })] })] }), detail ? (_jsxs("div", { className: "mt-3 space-y-4 text-sm", children: [_jsxs("div", { children: [_jsxs("p", { children: [_jsx("strong", { children: "Run:" }), " ", detail.run.id] }), _jsxs("p", { children: [_jsx("strong", { children: "Status:" }), " ", detail.run.status] }), _jsxs("p", { children: [_jsx("strong", { children: "Correlation:" }), " ", detail.run.correlationId] })] }), _jsxs("div", { children: [_jsx("h4", { className: "font-semibold", children: "Steps" }), _jsx("ul", { className: "mt-1 space-y-1", children: detail.steps.map((step) => (_jsxs("li", { className: "rounded border border-ink-200 px-2 py-1 dark:border-slate-700", children: [step.sequenceNo, ". ", step.stepName, " - ", step.status] }, step.id))) })] }), _jsxs("div", { children: [_jsx("h4", { className: "font-semibold", children: "Decisions" }), _jsx("ul", { className: "mt-1 space-y-1", children: detail.decisions.map((decision) => (_jsxs("li", { className: "rounded border border-ink-200 px-2 py-1 dark:border-slate-700", children: [decision.decisionType, " - ", decision.result, " - confidence: ", decision.confidence ?? "n/a"] }, decision.id))) })] }), _jsxs("div", { children: [_jsx("h4", { className: "font-semibold", children: "Dispatches" }), _jsxs("ul", { className: "mt-1 space-y-1", children: [detail.dispatches.map((dispatch) => (_jsxs("li", { className: "rounded border border-ink-200 px-2 py-1 dark:border-slate-700", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsxs("span", { children: [dispatch.targetSystem, " - ", dispatch.status, " - attempts ", dispatch.attempts, "/", dispatch.maxAttempts, dispatch.nextRetryAt ? ` - next retry ${dispatch.nextRetryAt}` : ""] }), dispatch.status === "failed" ? (_jsx("button", { type: "button", onClick: () => void retryDispatch(dispatch.id).catch((retryError) => {
                                                                            setError(retryError instanceof Error ? retryError.message : "Failed to retry dispatch");
                                                                        }), className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Retry" })) : null] }), dispatch.error ? _jsx("p", { className: "mt-1 text-xs text-rose-500", children: dispatch.error }) : null] }, dispatch.id))), detail.dispatches.length === 0 ? _jsx("li", { children: "No dispatches yet." }) : null] })] }), _jsxs("div", { children: [_jsx("h4", { className: "font-semibold", children: "Sources" }), _jsxs("ul", { className: "mt-1 space-y-1", children: [detail.sources.map((source) => (_jsxs("li", { className: "rounded border border-ink-200 px-2 py-1 dark:border-slate-700", children: [source.sourceType, ": ", source.sourceRef] }, source.id))), detail.sources.length === 0 ? _jsx("li", { children: "No sources." }) : null] })] })] })) : (_jsx("p", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: "Select a run to view details." }))] })] })] }));
};
