import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";
const CronjobsContent = ({ initialTab = "jobs" }) => {
    const [jobs, setJobs] = useState([]);
    const [runs, setRuns] = useState([]);
    const [jobsPage, setJobsPage] = useState(1);
    const [runsPage, setRunsPage] = useState(1);
    const [activeTab, setActiveTab] = useState(initialTab);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [name, setName] = useState("Daily integration health");
    const [targetPath, setTargetPath] = useState("/plugin/integrations/connectors");
    const [scheduleType, setScheduleType] = useState("cron");
    const [cronExpression, setCronExpression] = useState("*/15 * * * *");
    const [intervalMinutes, setIntervalMinutes] = useState("30");
    const [timezone, setTimezone] = useState("UTC");
    const loadData = async () => {
        setLoading(true);
        setError("");
        try {
            const [jobsResponse, runsResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/cronjobs/jobs`),
                apiFetch(`${API_URL}/plugin/cronjobs/runs`),
            ]);
            if (!jobsResponse.ok) {
                throw new Error(`Failed to load cron jobs (${jobsResponse.status})`);
            }
            if (!runsResponse.ok) {
                throw new Error(`Failed to load cron runs (${runsResponse.status})`);
            }
            const jobsJson = (await jobsResponse.json());
            const runsJson = (await runsResponse.json());
            setJobs(jobsJson.data ?? []);
            setRuns(runsJson.data ?? []);
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load cronjobs data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void loadData();
    }, []);
    const jobsPageSize = 10;
    const runsPageSize = 15;
    const jobsTotalPages = Math.max(1, Math.ceil(jobs.length / jobsPageSize));
    const safeJobsPage = Math.min(jobsPage, jobsTotalPages);
    const jobsStart = (safeJobsPage - 1) * jobsPageSize;
    const pagedJobs = jobs.slice(jobsStart, jobsStart + jobsPageSize);
    const runsTotalPages = Math.max(1, Math.ceil(runs.length / runsPageSize));
    const safeRunsPage = Math.min(runsPage, runsTotalPages);
    const runsStart = (safeRunsPage - 1) * runsPageSize;
    const pagedRuns = runs.slice(runsStart, runsStart + runsPageSize);
    useEffect(() => {
        if (jobsPage !== safeJobsPage) {
            setJobsPage(safeJobsPage);
        }
    }, [jobsPage, safeJobsPage]);
    useEffect(() => {
        if (runsPage !== safeRunsPage) {
            setRunsPage(safeRunsPage);
        }
    }, [runsPage, safeRunsPage]);
    const createJob = async () => {
        const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name,
                targetPath,
                scheduleType,
                cronExpression: scheduleType === "cron" ? cronExpression : undefined,
                intervalMinutes: scheduleType === "interval" ? Number(intervalMinutes) : undefined,
                timezone,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to create cron job (${response.status})`);
        }
        await loadData();
    };
    const runJob = async (jobId) => {
        const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}/run`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fireWindow: new Date().toISOString().slice(0, 16) }),
        });
        if (!response.ok) {
            throw new Error(`Failed to run job (${response.status})`);
        }
        await loadData();
    };
    const toggleJob = async (job) => {
        const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs/${encodeURIComponent(job.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                enabled: !job.enabled,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to update cron job (${response.status})`);
        }
        await loadData();
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsx(SectionHeader, { title: "Cronjob Orchestrator", subtitle: "Recurring job scheduler with run history, retry/dead-letter tracking, and manual execution." }), error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsxs(SurfaceCard, { children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("div", { className: "text-sm text-ink-600 dark:text-slate-300", children: _jsxs("p", { children: ["Routes: ", _jsx("code", { children: "/plugins/cronjobs" }), " and ", _jsx("code", { children: "/plugins/cronjobs/runs" })] }) }), _jsx("button", { type: "button", onClick: () => void loadData(), disabled: loading, className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: loading ? "Refreshing..." : "Refresh" })] }), _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", onClick: () => setActiveTab("jobs"), className: `rounded-md border px-2 py-1 text-xs font-medium ${activeTab === "jobs"
                                    ? "border-ink-700 bg-ink-700 text-white"
                                    : "border-ink-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"}`, children: "Jobs" }), _jsx("button", { type: "button", onClick: () => setActiveTab("runs"), className: `rounded-md border px-2 py-1 text-xs font-medium ${activeTab === "runs"
                                    ? "border-ink-700 bg-ink-700 text-white"
                                    : "border-ink-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"}`, children: "Runs" })] })] }), activeTab === "jobs" ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Create Cron Job" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("input", { value: name, onChange: (event) => setName(event.target.value), placeholder: "Name", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: targetPath, onChange: (event) => setTargetPath(event.target.value), placeholder: "/plugin/...", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { value: scheduleType, onChange: (event) => setScheduleType(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "cron", children: "cron" }), _jsx("option", { value: "interval", children: "interval" })] }), _jsx("input", { value: timezone, onChange: (event) => setTimezone(event.target.value), placeholder: "UTC", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), scheduleType === "cron" ? (_jsx("input", { value: cronExpression, onChange: (event) => setCronExpression(event.target.value), placeholder: "*/15 * * * *", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 md:col-span-2" })) : (_jsx("input", { value: intervalMinutes, onChange: (event) => setIntervalMinutes(event.target.value), placeholder: "Interval minutes", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 md:col-span-2" }))] }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", onClick: () => void createJob().catch((createError) => {
                                        setError(createError instanceof Error ? createError.message : "Failed to create job");
                                    }), className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Create Job" }) })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Jobs" }), _jsx(TablePagination, { className: "mt-3 text-xs text-ink-500 dark:text-slate-400", totalItems: jobs.length, page: safeJobsPage, pageSize: jobsPageSize, onPageChange: setJobsPage }), _jsx("div", { className: "mt-3 overflow-x-auto", children: _jsxs("table", { className: "w-full min-w-[1020px] text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Name" }), _jsx("th", { className: "px-2 py-2", children: "Schedule" }), _jsx("th", { className: "px-2 py-2", children: "Enabled" }), _jsx("th", { className: "px-2 py-2", children: "Next" }), _jsx("th", { className: "px-2 py-2", children: "Last" }), _jsx("th", { className: "px-2 py-2", children: "Retries" }), _jsx("th", { className: "px-2 py-2", children: "Actions" })] }) }), _jsx("tbody", { children: pagedJobs.map((job) => (_jsxs("tr", { className: "border-t border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: job.name }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: job.scheduleType === "cron" ? job.cronExpression : `every ${job.intervalMinutes}m` }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: job.enabled ? "yes" : "no" }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: job.nextRunAt ?? "n/a" }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: job.lastRunAt ?? "n/a" }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: job.retryLimit }), _jsx("td", { className: "px-2 py-2", children: _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void runJob(job.id).catch((runError) => {
                                                                        setError(runError instanceof Error ? runError.message : "Failed to run job");
                                                                    }), className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Run" }), _jsx("button", { type: "button", onClick: () => void toggleJob(job).catch((toggleError) => {
                                                                        setError(toggleError instanceof Error ? toggleError.message : "Failed to update job");
                                                                    }), className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: job.enabled ? "Disable" : "Enable" })] }) })] }, job.id))) })] }) })] })] })) : (_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Run History" }), _jsx(TablePagination, { className: "mt-3 text-xs text-ink-500 dark:text-slate-400", totalItems: runs.length, page: safeRunsPage, pageSize: runsPageSize, onPageChange: setRunsPage }), _jsx("div", { className: "mt-3 overflow-x-auto", children: _jsxs("table", { className: "w-full min-w-[980px] text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Run ID" }), _jsx("th", { className: "px-2 py-2", children: "Job" }), _jsx("th", { className: "px-2 py-2", children: "Status" }), _jsx("th", { className: "px-2 py-2", children: "Attempts" }), _jsx("th", { className: "px-2 py-2", children: "Idempotency" }), _jsx("th", { className: "px-2 py-2", children: "Error" })] }) }), _jsx("tbody", { children: pagedRuns.map((run) => (_jsxs("tr", { className: "border-t border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: run.id }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: run.jobId }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: run.status }), _jsxs("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: [run.attempts, "/", run.maxAttempts] }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: run.idempotencyKey }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: run.error ?? "n/a" })] }, run.id))) })] }) })] }))] }));
};
export const CronjobsPage = () => _jsx(CronjobsContent, { initialTab: "jobs" });
export const CronjobRunsPage = () => _jsx(CronjobsContent, { initialTab: "runs" });
