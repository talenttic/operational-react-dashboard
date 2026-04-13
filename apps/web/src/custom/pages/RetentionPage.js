import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
export const RetentionPage = () => {
    const { data: canList } = useCan({ resource: "retention", action: "list" });
    const { data: canUpdate } = useCan({ resource: "retention", action: "update" });
    const { data: canRun } = useCan({ resource: "retention", action: "run" });
    const [policies, setPolicies] = useState([]);
    const [jobs, setJobs] = useState([]);
    const [error, setError] = useState("");
    const [result, setResult] = useState("");
    const load = useCallback(async () => {
        setError("");
        const response = await apiFetch(`${API_URL}/plugin/retention/policies`);
        if (!response.ok) {
            setError(`Failed to load policies (${response.status})`);
            return;
        }
        const payload = (await response.json());
        setPolicies(Array.isArray(payload.data) ? payload.data : []);
        const jobsResponse = await apiFetch(`${API_URL}/plugin/retention/jobs?limit=10`);
        if (jobsResponse.ok) {
            const jobsPayload = (await jobsResponse.json());
            setJobs(Array.isArray(jobsPayload.data) ? jobsPayload.data : []);
        }
        else {
            setJobs([]);
        }
    }, []);
    useEffect(() => {
        if (canList?.can) {
            void load();
        }
    }, [canList?.can, load]);
    const updatePolicy = async (dataset, retentionDays) => {
        setError("");
        const response = await apiFetch(`${API_URL}/plugin/retention/policies/${encodeURIComponent(dataset)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ retentionDays }),
        });
        if (!response.ok) {
            setError(`Failed to update policy (${response.status})`);
            return;
        }
        await load();
    };
    const run = async (mode) => {
        setError("");
        setResult("");
        const response = await apiFetch(`${API_URL}/plugin/retention/purge/${mode === "dry-run" ? "dry-run" : "run"}`, { method: "POST" });
        if (!response.ok) {
            setError(`Failed to execute ${mode} (${response.status})`);
            return;
        }
        const payload = (await response.json());
        const data = payload.data;
        if (data) {
            setResult(`${mode === "dry-run" ? "Dry-run" : "Run"}: app_logs=${data.appLogsRemoved}, export_events=${data.exportEventsRemoved}`);
        }
        await load();
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Retention Lifecycle", subtitle: "Manage retention policies and execute dry-run/manual purge." }), !canList?.can ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-red-600", children: "Missing permission: retention:list" }) })) : null, canList?.can ? (_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Dataset" }), _jsx("th", { className: "px-2 py-2", children: "Retention Days" }), _jsx("th", { className: "px-2 py-2", children: "Updated" })] }) }), _jsx("tbody", { children: policies.map((policy) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2", children: policy.dataset }), _jsx("td", { className: "px-2 py-2", children: _jsx("input", { type: "number", min: 1, value: policy.retentionDays, disabled: !canUpdate?.can, onChange: (event) => void updatePolicy(policy.dataset, Number(event.target.value) || policy.retentionDays), className: "w-28 rounded-xl border border-surface-200 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900" }) }), _jsx("td", { className: "px-2 py-2", children: policy.updatedAt })] }, policy.id))) })] }) }), _jsxs("div", { className: "mt-4 flex items-center gap-3", children: [_jsx("button", { type: "button", onClick: () => void run("dry-run"), disabled: !canRun?.can, className: "rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60", children: "Dry Run" }), _jsx("button", { type: "button", onClick: () => void run("run"), disabled: !canRun?.can, className: "rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Run Purge" }), result ? _jsx("p", { className: "text-sm text-brand-700", children: result }) : null, error ? _jsx("p", { className: "text-sm text-red-600", children: error }) : null] })] })) : null, canList?.can ? (_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Recent Purge Jobs" }), _jsx("div", { className: "mt-3 overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Mode" }), _jsx("th", { className: "px-2 py-2", children: "app_logs removed" }), _jsx("th", { className: "px-2 py-2", children: "export_events removed" }), _jsx("th", { className: "px-2 py-2", children: "Status" }), _jsx("th", { className: "px-2 py-2", children: "Created" })] }) }), _jsx("tbody", { children: jobs.map((job) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2", children: job.mode }), _jsx("td", { className: "px-2 py-2", children: job.appLogsRemoved }), _jsx("td", { className: "px-2 py-2", children: job.exportEventsRemoved }), _jsx("td", { className: "px-2 py-2", children: job.status }), _jsx("td", { className: "px-2 py-2", children: job.createdAt })] }, job.id))) })] }) })] })) : null] }));
};
