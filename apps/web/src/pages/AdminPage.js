import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard, TinySparkBars } from "../components/Infographic";
const monthlyBars = [34, 44, 24, 53, 60, 16, 10, 76, 46, 65, 16, 34];
export const AdminPage = () => {
    const [health, setHealth] = useState(null);
    const [config, setConfig] = useState(null);
    useEffect(() => {
        void fetch(`${API_URL}/health`)
            .then((response) => response.json())
            .then((json) => setHealth(json))
            .catch(() => setHealth(null));
        void fetch(`${API_URL}/config/public`)
            .then((response) => response.json())
            .then((json) => setConfig(json))
            .catch(() => setConfig(null));
    }, []);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Item approvals in", subtitle: "Last year" }), _jsxs("div", { className: "grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]", children: [_jsxs(SurfaceCard, { className: "p-6 md:p-8", children: [_jsxs("div", { className: "mb-8 flex items-center gap-6 text-4xl font-semibold text-ink-500 dark:text-slate-300", children: [_jsx("span", { className: "text-ink-900 dark:text-white", children: "Item approvals in" }), _jsx("span", { children: "Last year" })] }), _jsxs("div", { className: "relative h-[470px]", children: [_jsx("div", { className: "mb-6 space-y-3", children: [90, 80, 70, 60, 50, 40, 30, 20, 10, 0].map((v) => (_jsxs("div", { className: "flex items-center gap-4", children: [_jsx("span", { className: "w-8 text-right text-sm text-ink-500 dark:text-slate-400", children: v }), _jsx("div", { className: "h-px w-full bg-slate-300/45 dark:bg-slate-700/80" })] }, v))) }), _jsx("div", { className: "grid grid-cols-12 items-end gap-4", children: monthlyBars.map((value, idx) => (_jsxs("div", { className: "flex flex-col items-center gap-2", children: [_jsx("div", { className: [
                                                        "w-full rounded-t-xl",
                                                        idx === 7 ? "bg-brand-500 shadow-float" : "bg-brand-200",
                                                    ].join(" "), style: { height: `${Math.max(12, value * 2.4)}px` } }), _jsx("span", { className: ["text-sm", idx === 7 ? "font-semibold text-brand-700" : "text-ink-500 dark:text-slate-400"].join(" "), children: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][idx] })] }, idx))) }), _jsx("div", { className: "absolute left-[56px] right-[150px] top-[118px] h-px border-t-2 border-dashed border-brand-400" })] })] }), _jsxs("div", { className: "space-y-6", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("div", { className: "mx-auto h-60 w-60 rounded-full border-[20px] border-slate-300 border-r-brand-500 border-t-brand-500 border-b-brand-500", children: _jsx("div", { className: "flex h-full items-center justify-center text-6xl font-bold text-ink-900 dark:text-white", children: "60%" }) }), _jsx("p", { className: "mt-6 text-5xl font-bold text-ink-900 dark:text-white", children: "Chart title here" }), _jsx("div", { className: "mt-6", children: _jsx(TinySparkBars, { dense: true, highlightedIndex: 16 }) }), _jsx("p", { className: "mt-4 text-5xl font-semibold text-ink-500 dark:text-slate-300", children: "August" })] }), _jsxs(SurfaceCard, { className: "p-6 text-sm text-ink-600 dark:text-slate-300", children: [_jsxs("p", { children: ["API status: ", health?.ok ? "ok" : "down"] }), _jsxs("p", { className: "mt-2", children: ["Config source: ", health?.configSource ?? "-"] }), _jsxs("p", { className: "mt-2", children: ["Database provider: ", health?.databaseProvider ?? "-"] }), _jsxs("p", { className: "mt-2", children: ["Direct auth: ", config?.authProviders.direct.enabled ? "enabled" : "disabled"] })] })] })] })] }));
};
