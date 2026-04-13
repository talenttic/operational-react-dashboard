import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCan } from "@refinedev/core";
import { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { WorkflowTimelinePanel } from "../../components/WorkflowTimelinePanel";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
import { useWorkflowTimeline } from "../../workflows/useWorkflowTimeline";
const queueStateOptions = ["queued", "running", "failed", "completed", "cancelled"];
export const QueueOpsPage = () => {
    const { data: canPauseQueues } = useCan({ resource: "queues", action: "pause" });
    const { data: canRetryQueues } = useCan({ resource: "queues", action: "retry" });
    const [meta, setMeta] = useState(null);
    const [health, setHealth] = useState([]);
    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [jobFilterState, setJobFilterState] = useState("");
    const [jobFilterQueue, setJobFilterQueue] = useState("");
    const [newJobQueue, setNewJobQueue] = useState("trello_ingest");
    const [newJobWorkflowId, setNewJobWorkflowId] = useState("wf-ui-demo");
    const [newJobStepName, setNewJobStepName] = useState("ingest_card");
    const [newJobState, setNewJobState] = useState("queued");
    const [selectedJobId, setSelectedJobId] = useState("");
    const [error, setError] = useState("");
    const [jobsPage, setJobsPage] = useState(1);
    const jobsPageSize = 20;
    const selectedJobEventsEndpoint = selectedJobId
        ? `${API_URL}/plugin/queue-ops/jobs/${encodeURIComponent(selectedJobId)}/events?limit=100`
        : null;
    const { events: selectedJobEvents, loading: eventsLoading, refresh: refreshSelectedJobEvents, } = useWorkflowTimeline({
        endpoint: selectedJobEventsEndpoint,
        onError: (message) => setError(message),
    });
    const queueNames = useMemo(() => Array.from(new Set(health.map((item) => item.queueName))).sort(), [health]);
    const loadHealth = async () => {
        const response = await apiFetch(`${API_URL}/plugin/queue-ops/health`);
        if (!response.ok) {
            throw new Error(`Failed to load queue health (${response.status})`);
        }
        const json = (await response.json());
        setHealth(json.data ?? []);
    };
    const loadMeta = async () => {
        const response = await apiFetch(`${API_URL}/plugin/queue-ops/meta`);
        if (!response.ok) {
            throw new Error(`Failed to load queue meta (${response.status})`);
        }
        const json = (await response.json());
        setMeta(json.data ?? null);
    };
    const loadJobs = async () => {
        const params = new URLSearchParams();
        if (jobFilterQueue) {
            params.set("queueName", jobFilterQueue);
        }
        if (jobFilterState) {
            params.set("state", jobFilterState);
        }
        params.set("limit", "100");
        const response = await apiFetch(`${API_URL}/plugin/queue-ops/jobs?${params.toString()}`);
        if (!response.ok) {
            throw new Error(`Failed to load queue jobs (${response.status})`);
        }
        const json = (await response.json());
        setJobs(json.data ?? []);
    };
    const refreshAll = async () => {
        setLoading(true);
        setError("");
        try {
            await Promise.all([loadMeta(), loadHealth(), loadJobs()]);
        }
        catch (refreshError) {
            setError(refreshError instanceof Error ? refreshError.message : "Failed to load queue operations data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void refreshAll();
    }, []);
    useEffect(() => {
        void loadJobs().catch((loadError) => {
            setError(loadError instanceof Error ? loadError.message : "Failed to load jobs");
        });
    }, [jobFilterQueue, jobFilterState]);
    useEffect(() => {
        setJobsPage(1);
    }, [jobFilterQueue, jobFilterState]);
    const jobsTotalPages = Math.max(1, Math.ceil(jobs.length / jobsPageSize));
    const safeJobsPage = Math.min(Math.max(jobsPage, 1), jobsTotalPages);
    const jobsStart = (safeJobsPage - 1) * jobsPageSize;
    const pagedJobs = jobs.slice(jobsStart, jobsStart + jobsPageSize);
    useEffect(() => {
        if (jobsPage !== safeJobsPage) {
            setJobsPage(safeJobsPage);
        }
    }, [jobsPage, safeJobsPage]);
    const toggleQueuePause = async (queueName, paused) => {
        const endpoint = paused ? "resume" : "pause";
        const response = await apiFetch(`${API_URL}/plugin/queue-ops/queues/${encodeURIComponent(queueName)}/${endpoint}`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(`Failed to ${endpoint} queue (${response.status})`);
        }
        await refreshAll();
    };
    const retryJob = async (id) => {
        const response = await apiFetch(`${API_URL}/plugin/queue-ops/jobs/${encodeURIComponent(id)}/retry`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(`Failed to retry job (${response.status})`);
        }
        if (selectedJobId === id) {
            await refreshSelectedJobEvents();
        }
        await refreshAll();
    };
    const createDemoJob = async () => {
        if (!newJobQueue || !newJobWorkflowId || !newJobStepName) {
            setError("Queue, workflow id, and step name are required.");
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/queue-ops/jobs`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                queueName: newJobQueue,
                workflowId: newJobWorkflowId,
                stepName: newJobStepName,
                state: newJobState,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to enqueue demo job (${response.status})`);
        }
        await refreshAll();
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsx(SectionHeader, { title: "Queue / Workflow Ops", subtitle: "Queue health, backlog visibility, pause/resume controls, and failed-job retry actions." }), error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsxs(SurfaceCard, { children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Manage queue execution controls while orchestrator and worker services process workflow steps." }), _jsx("button", { type: "button", onClick: () => void refreshAll(), disabled: loading, className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: loading ? "Refreshing..." : "Refresh" })] }), _jsxs("div", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: [_jsxs("p", { children: ["Provider: ", _jsx("strong", { children: meta?.provider ?? "unknown" }), meta ? ` · Redis configured: ${meta.redisConfigured ? "yes" : "no"}` : ""] }), _jsxs("p", { children: ["Open this page at ", _jsx("code", { children: "/plugins/queue-ops" }), "."] })] })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Enqueue Demo Job" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4", children: [_jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Queue", _jsx("select", { value: newJobQueue, onChange: (event) => setNewJobQueue(event.target.value), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900", children: (meta?.queueNames ?? queueNames).map((queueName) => (_jsx("option", { value: queueName, children: queueName }, queueName))) })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Workflow ID", _jsx("input", { value: newJobWorkflowId, onChange: (event) => setNewJobWorkflowId(event.target.value), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Step Name", _jsx("input", { value: newJobStepName, onChange: (event) => setNewJobStepName(event.target.value), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Initial State", _jsx("select", { value: newJobState, onChange: (event) => setNewJobState(event.target.value), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900", children: queueStateOptions.map((state) => (_jsx("option", { value: state, children: state }, state))) })] })] }), _jsxs("div", { className: "mt-3", children: [_jsx("button", { type: "button", onClick: () => void createDemoJob().catch((createError) => {
                                    setError(createError instanceof Error ? createError.message : "Failed to enqueue job");
                                }), disabled: !canRetryQueues?.can, className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Enqueue" }), !canRetryQueues?.can ? (_jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["You need ", _jsx("code", { children: "queues:retry" }), " permission to enqueue demo jobs."] })) : null] })] }), _jsx("div", { className: "grid grid-cols-1 gap-4 xl:grid-cols-2", children: health.map((item) => (_jsxs(SurfaceCard, { children: [_jsxs("div", { className: "flex items-start justify-between gap-3", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: item.queueName }), _jsxs("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: [item.paused ? "Paused" : "Running", " \u00B7 oldest queued: ", item.oldestQueuedAt ?? "n/a"] })] }), _jsx("button", { type: "button", onClick: () => void toggleQueuePause(item.queueName, item.paused), disabled: !canPauseQueues?.can, className: "rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: item.paused ? "Resume" : "Pause" })] }), _jsxs("div", { className: "mt-4 grid grid-cols-2 gap-2 text-sm", children: [_jsxs("p", { children: ["Queued: ", item.totals.queued] }), _jsxs("p", { children: ["Running: ", item.totals.running] }), _jsxs("p", { children: ["Failed: ", item.totals.failed] }), _jsxs("p", { children: ["Completed: ", item.totals.completed] })] })] }, item.queueName))) }), _jsxs(SurfaceCard, { children: [_jsxs("div", { className: "flex flex-wrap gap-3", children: [_jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Queue", _jsxs("select", { value: jobFilterQueue, onChange: (event) => setJobFilterQueue(event.target.value), className: "ml-2 rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "All" }), queueNames.map((queueName) => (_jsx("option", { value: queueName, children: queueName }, queueName)))] })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["State", _jsxs("select", { value: jobFilterState, onChange: (event) => setJobFilterState(event.target.value), className: "ml-2 rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "All" }), queueStateOptions.map((state) => (_jsx("option", { value: state, children: state }, state)))] })] })] }), _jsxs("div", { className: "mt-4 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 gap-2 text-xs text-ink-500 dark:text-slate-400", totalItems: jobs.length, page: safeJobsPage, pageSize: jobsPageSize, onPageChange: setJobsPage }), _jsxs("table", { className: "w-full min-w-[780px] border-collapse text-left text-sm", children: [_jsx("thead", { children: _jsxs("tr", { className: "border-b border-ink-200 dark:border-slate-700", children: [_jsx("th", { className: "py-2", children: "Queue" }), _jsx("th", { className: "py-2", children: "Workflow" }), _jsx("th", { className: "py-2", children: "Step" }), _jsx("th", { className: "py-2", children: "State" }), _jsx("th", { className: "py-2", children: "Lifecycle" }), _jsx("th", { className: "py-2", children: "Attempts" }), _jsx("th", { className: "py-2", children: "Updated" }), _jsx("th", { className: "py-2", children: "Action" })] }) }), _jsx("tbody", { children: pagedJobs.map((job) => (_jsxs("tr", { className: "border-b border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "py-2", children: job.queueName }), _jsx("td", { className: "py-2", children: job.workflowId }), _jsx("td", { className: "py-2", children: job.stepName }), _jsx("td", { className: "py-2", children: job.state }), _jsx("td", { className: "py-2", children: _jsx("span", { className: job.lifecycleState === "dead_letter"
                                                            ? "rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                                                            : job.lifecycleState === "retrying"
                                                                ? "rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                                                                : "rounded-full border border-ink-200 bg-ink-50 px-2 py-0.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", "data-testid": "queue-job-lifecycle", children: job.lifecycleState }) }), _jsxs("td", { className: "py-2", children: [job.attempts, "/", job.maxAttempts, job.lifecycleState === "dead_letter" ? (_jsx("p", { className: "mt-0.5 text-[11px] text-rose-600 dark:text-rose-300", children: "retry limit reached" })) : null] }), _jsx("td", { className: "py-2", children: job.updatedAt }), _jsx("td", { className: "py-2", children: job.state === "failed" ? (_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("button", { type: "button", onClick: () => void retryJob(job.id), disabled: !canRetryQueues?.can, className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Retry" }), _jsx("button", { type: "button", onClick: () => setSelectedJobId(job.id), className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", "data-testid": "queue-job-events-open", children: "Events" })] })) : (_jsx("button", { type: "button", onClick: () => setSelectedJobId(job.id), className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", "data-testid": "queue-job-events-open", children: "Events" })) })] }, job.id))) })] })] })] }), selectedJobId ? (_jsxs(SurfaceCard, { "data-testid": "queue-job-events-panel", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Queue Job Events" }), _jsx("div", { className: "flex items-center gap-2", children: _jsx("button", { type: "button", onClick: () => {
                                        setSelectedJobId("");
                                    }, className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Close" }) })] }), _jsxs("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: ["job: ", selectedJobId] }), _jsx(WorkflowTimelinePanel, { title: "Queue Job Events", events: selectedJobEvents, loading: eventsLoading, onRefresh: refreshSelectedJobEvents, testId: "queue-job-events-timeline", refreshTestId: "queue-job-events-refresh", emptyText: "No queue job events recorded yet." })] })) : null] }));
};
