import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { buildWorkflowProvider } from "../workflows/workflowProvider";
import { useLogStore } from "../logging/LogStore";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
export const WorkflowPage = () => {
    const { pushLog } = useLogStore();
    const workflowProvider = useMemo(() => buildWorkflowProvider(pushLog), [pushLog]);
    const [lastRunId, setLastRunId] = useState("");
    const [isRunning, setIsRunning] = useState(false);
    const runWorkflow = async () => {
        setIsRunning(true);
        try {
            const result = await workflowProvider.execute({
                workflowId: "summarize-contract",
                input: { prompt: "Summarize this document" },
            });
            setLastRunId(result.runId);
        }
        finally {
            setIsRunning(false);
        }
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Item performance", subtitle: "Last year", right: _jsx("button", { type: "button", onClick: runWorkflow, disabled: isRunning, className: "rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-60", children: isRunning ? "Running..." : "Run Workflow" }) }), _jsxs(SurfaceCard, { className: "p-6 md:p-8", children: [_jsxs("div", { className: "mb-6 flex items-center gap-6 text-4xl font-semibold text-ink-500 dark:text-slate-300", children: [_jsx("span", { className: "text-ink-900 dark:text-white", children: "Item performance" }), _jsx("span", { children: "Last year" }), _jsx("svg", { viewBox: "0 0 24 24", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M6.47 8.47a.75.75 0 0 1 1.06 0L12 12.94l4.47-4.47a.75.75 0 1 1 1.06 1.06l-5 5a.75.75 0 0 1-1.06 0l-5-5a.75.75 0 0 1 0-1.06Z" }) })] }), _jsx("div", { className: "relative h-[420px] overflow-hidden rounded-2xl bg-white/60 px-4 pt-5 dark:bg-slate-950/40", children: _jsxs("svg", { viewBox: "0 0 1200 420", className: "h-full w-full", children: [Array.from({ length: 9 }).map((_, i) => (_jsx("line", { x1: "40", x2: "1160", y1: 35 + i * 42, y2: 35 + i * 42, stroke: "rgba(130,144,170,0.25)" }, i))), _jsx("path", { d: "M40 330 C180 260, 220 180, 350 90 C420 42, 470 170, 520 220 C560 270, 620 260, 660 220 C700 180, 740 260, 810 220 C880 180, 870 40, 950 40 C1010 40, 1030 170, 1080 220 C1120 260, 1150 260, 1180 190", fill: "none", stroke: "#6372e6", strokeWidth: "4" }), _jsx("line", { x1: "900", x2: "900", y1: "20", y2: "370", stroke: "#6372e6", strokeDasharray: "7 8" }), _jsx("line", { x1: "20", x2: "900", y1: "40", y2: "40", stroke: "#6372e6", strokeDasharray: "7 8" }), _jsx("circle", { cx: "900", cy: "40", r: "8", fill: "#6372e6" }), _jsx("circle", { cx: "900", cy: "40", r: "16", fill: "rgba(99,114,230,0.18)" }), _jsxs("g", { children: [_jsx("rect", { x: "860", y: "-6", width: "82", height: "40", rx: "12", fill: "#4b59be" }), _jsx("text", { x: "901", y: "20", textAnchor: "middle", fill: "#ffffff", fontSize: "17", fontWeight: "600", children: "95%" })] })] }) }), lastRunId ? (_jsxs("p", { className: "mt-4 text-sm font-medium text-brand-700 dark:text-brand-300", children: ["Last run id: ", lastRunId] })) : null] })] }));
};
