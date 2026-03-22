import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useLogStore } from "../logging/LogStore";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
export const LogsPage = () => {
    const { logs, clearLogs } = useLogStore();
    const [apiLogs, setApiLogs] = useState([]);
    useEffect(() => {
        let active = true;
        const pullLogs = async () => {
            try {
                const response = await fetch(`${API_URL}/logs`);
                const json = (await response.json());
                if (!active) {
                    return;
                }
                const mapped = json.data.map((entry) => ({
                    id: `api-${entry.id}`,
                    timestamp: entry.timestamp,
                    direction: entry.direction,
                    source: "api",
                    event: `${entry.method} ${entry.path}`,
                    correlationId: entry.correlationId,
                    payload: entry.payload,
                    status: entry.statusCode && entry.statusCode >= 400 ? "error" : "ok",
                }));
                setApiLogs(mapped);
            }
            catch {
                // Backend may not be running yet.
            }
        };
        void pullLogs();
        const interval = setInterval(() => {
            void pullLogs();
        }, 3000);
        return () => {
            active = false;
            clearInterval(interval);
        };
    }, []);
    const combinedLogs = useMemo(() => {
        return [...logs, ...apiLogs].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [logs, apiLogs]);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "In/Out logs", subtitle: "Frontend and backend incoming/outgoing events in one timeline.", right: _jsx("button", { type: "button", onClick: clearLogs, className: "rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float", children: "Clear Frontend Logs" }) }), _jsx(SurfaceCard, { className: "p-4 md:p-6", children: _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Time" }), _jsx("th", { className: "px-3 py-2", children: "Direction" }), _jsx("th", { className: "px-3 py-2", children: "Source" }), _jsx("th", { className: "px-3 py-2", children: "Event" }), _jsx("th", { className: "px-3 py-2", children: "Status" }), _jsx("th", { className: "px-3 py-2", children: "Payload" })] }) }), _jsx("tbody", { children: combinedLogs.map((log) => (_jsxs("tr", { className: "border-t border-surface-200 align-top dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3 whitespace-nowrap text-ink-700 dark:text-slate-200", children: new Date(log.timestamp).toLocaleTimeString() }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.direction }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.source }), _jsx("td", { className: "px-3 py-3 font-semibold text-ink-900 dark:text-white", children: log.event }), _jsx("td", { className: "px-3 py-3", children: _jsx("span", { className: [
                                                    "rounded-full px-2 py-0.5 text-xs font-semibold",
                                                    log.status === "error"
                                                        ? "bg-rose-100 text-rose-700 dark:bg-rose-900/35 dark:text-rose-200"
                                                        : "bg-brand-100 text-brand-700 dark:bg-brand-500/25 dark:text-brand-100",
                                                ].join(" "), children: log.status ?? "-" }) }), _jsx("td", { className: "px-3 py-3", children: _jsx("pre", { className: "max-w-[420px] overflow-auto rounded-xl bg-white/60 p-2 text-xs text-ink-700 dark:bg-slate-950/50 dark:text-slate-200", children: log.payload ? JSON.stringify(log.payload, null, 2) : "-" }) })] }, log.id))) })] }) }) })] }));
};
