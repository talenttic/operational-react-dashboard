import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
export const AutomationsPage = () => {
    const [jobs, setJobs] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRunningId, setIsRunningId] = useState(null);
    const [error, setError] = useState("");
    const [lastRunId, setLastRunId] = useState("");
    const [jobsPage, setJobsPage] = useState(1);
    const jobsPageSize = 12;
    const { data: canRun } = useCan({ resource: "workflows", action: "create" });
    const loadJobs = useCallback(async () => {
        setIsLoading(true);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/automations/jobs`);
            if (!response.ok) {
                throw new Error(`Failed to load automations (${response.status})`);
            }
            const json = (await response.json());
            setJobs(Array.isArray(json.data) ? json.data : []);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load automations");
        }
        finally {
            setIsLoading(false);
        }
    }, []);
    useEffect(() => {
        void loadJobs();
    }, [loadJobs]);
    useEffect(() => {
        setJobsPage(1);
    }, [jobs.length]);
    const jobsTotalPages = Math.max(1, Math.ceil(jobs.length / jobsPageSize));
    const safeJobsPage = Math.min(Math.max(jobsPage, 1), jobsTotalPages);
    const jobsStart = (safeJobsPage - 1) * jobsPageSize;
    const pagedJobs = jobs.slice(jobsStart, jobsStart + jobsPageSize);
    const runJob = async (jobId) => {
        setIsRunningId(jobId);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/automations/jobs/${jobId}/run`, {
                method: "POST",
            });
            if (!response.ok) {
                throw new Error(`Failed to run automation (${response.status})`);
            }
            const json = (await response.json());
            setLastRunId(json.data.runId);
            await loadJobs();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to run automation");
        }
        finally {
            setIsRunningId(null);
        }
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Automations", subtitle: "Custom module example loaded from apps/web/src/custom and apps/api/src/custom." }), _jsxs(SurfaceCard, { className: "p-6", children: [isLoading ? _jsx("p", { className: "text-sm text-ink-500", children: "Loading automations..." }) : null, error ? _jsx("p", { className: "text-sm font-medium text-red-600", children: error }) : null, lastRunId ? _jsxs("p", { className: "text-sm text-brand-700", children: ["Last run id: ", lastRunId] }) : null, !isLoading ? (_jsxs("div", { className: "mt-4 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: jobs.length, page: safeJobsPage, pageSize: jobsPageSize, onPageChange: setJobsPage }), _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Job" }), _jsx("th", { className: "px-3 py-2", children: "Schedule" }), _jsx("th", { className: "px-3 py-2", children: "Enabled" }), _jsx("th", { className: "px-3 py-2", children: "Last status" }), _jsx("th", { className: "px-3 py-2", children: "Last run" }), _jsx("th", { className: "px-3 py-2", children: "Action" })] }) }), _jsx("tbody", { children: pagedJobs.map((job) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3 font-semibold", children: job.name }), _jsx("td", { className: "px-3 py-3", children: job.schedule }), _jsx("td", { className: "px-3 py-3", children: job.enabled ? "yes" : "no" }), _jsx("td", { className: "px-3 py-3", children: job.lastStatus }), _jsx("td", { className: "px-3 py-3", children: job.lastRunAt ?? "-" }), _jsx("td", { className: "px-3 py-3", children: _jsx("button", { type: "button", className: "rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60", onClick: () => void runJob(job.id), disabled: !canRun?.can || isRunningId === job.id, children: isRunningId === job.id ? "Running..." : "Run" }) })] }, job.id))) })] })] })) : null] })] }));
};
