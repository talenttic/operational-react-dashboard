import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { buildWorkflowProvider } from "../workflows/workflowProvider";
import { useLogStore } from "../logging/LogStore";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
export const WorkflowPage = () => {
    const { pushLog } = useLogStore();
    const workflowProvider = useMemo(() => buildWorkflowProvider(pushLog), [pushLog]);
    const [runs, setRuns] = useState([]);
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState("");
    const runWorkflow = async () => {
        setIsRunning(true);
        setError("");
        try {
            const result = await workflowProvider.execute({
                workflowId: "summarize-contract",
                input: { prompt: "Summarize this document" },
            });
            setRuns((prev) => [
                {
                    runId: result.runId,
                    workflowId: "summarize-contract",
                    startedAt: new Date().toISOString(),
                },
                ...prev,
            ]);
        }
        catch {
            setError("Failed to execute workflow.");
        }
        finally {
            setIsRunning(false);
        }
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Workflow Runs", subtitle: "Minimal operations view for manually executing and tracking workflow runs.", right: _jsx("button", { type: "button", onClick: runWorkflow, disabled: isRunning, className: "rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-60", children: isRunning ? "Running..." : "Run Workflow" }) }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-3", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Default Workflow" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "`summarize-contract`" })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Total Runs" }), _jsx("p", { className: "mt-2 text-3xl font-bold text-ink-900 dark:text-white", children: runs.length })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Last Run" }), _jsx("p", { className: "mt-2 break-all text-sm text-ink-700 dark:text-slate-200", children: runs[0]?.runId ?? "No runs yet" })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Recent Runs" }), error ? _jsx("p", { className: "mt-3 text-sm font-semibold text-rose-700 dark:text-rose-300", children: error }) : null, _jsx("div", { className: "mt-4 overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Time" }), _jsx("th", { className: "px-3 py-2", children: "Workflow" }), _jsx("th", { className: "px-3 py-2", children: "Run ID" })] }) }), _jsx("tbody", { children: runs.length === 0 ? (_jsx("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: _jsx("td", { className: "px-3 py-4 text-ink-500 dark:text-slate-400", colSpan: 3, children: "No workflow runs yet. Use the \"Run Workflow\" button to start." }) })) : (runs.slice(0, 12).map((run) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3", children: new Date(run.startedAt).toLocaleString() }), _jsx("td", { className: "px-3 py-3", children: run.workflowId }), _jsx("td", { className: "px-3 py-3 break-all", children: run.runId })] }, run.runId)))) })] }) })] })] }));
};
