import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { Link } from "react-router-dom";
import { apiFetch } from "../auth/apiFetch";
import { getSession } from "../auth/session";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { TablePagination } from "../components/TablePagination";
const formatActivityAction = (action) => {
    if (action === "discovery.guardrail.override") {
        return "Discovery guardrail override set";
    }
    if (action === "discovery.guardrail.override_cleared") {
        return "Discovery guardrail override cleared";
    }
    return action;
};
const rangeStartIso = (range) => {
    const now = Date.now();
    const ms = range === "24h" ? 24 * 60 * 60 * 1000 : range === "7d" ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    return new Date(now - ms).toISOString();
};
export const DashboardPage = ({ activePlugins }) => {
    const { data: canLogs } = useCan({ resource: "logs", action: "list" });
    const { data: canAuditActivity } = useCan({ resource: "audit.activity", action: "list" });
    const { data: canWorkflows } = useCan({ resource: "workflows", action: "list" });
    const { data: canWebhooks } = useCan({ resource: "webhooks", action: "list" });
    const { data: canSessions } = useCan({ resource: "auth.sessions", action: "list" });
    const { data: canSettings } = useCan({ resource: "settings", action: "list" });
    const { data: canAdmin } = useCan({ resource: "admin", action: "list" });
    const { data: canRbac } = useCan({ resource: "rbac.roles", action: "list" });
    const [activity, setActivity] = useState([]);
    const [recentLogs, setRecentLogs] = useState([]);
    const [jobs, setJobs] = useState([]);
    const [deliveries, setDeliveries] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [activityPage, setActivityPage] = useState(1);
    const [modulesPage, setModulesPage] = useState(1);
    const [timeRange, setTimeRange] = useState("7d");
    const session = getSession();
    const viewStorageKey = `dashboard_view_mode_${session?.user.role ?? "user"}`;
    const [viewMode, setViewMode] = useState(() => {
        try {
            const value = window.localStorage.getItem(viewStorageKey);
            if (value === "operations" || value === "security" || value === "delivery") {
                return value;
            }
        }
        catch {
            // Ignore storage failures.
        }
        return "operations";
    });
    const fromIso = useMemo(() => rangeStartIso(timeRange), [timeRange]);
    const fromMs = useMemo(() => Date.parse(fromIso), [fromIso]);
    useEffect(() => {
        try {
            window.localStorage.setItem(viewStorageKey, viewMode);
        }
        catch {
            // Ignore storage failures.
        }
    }, [viewMode, viewStorageKey]);
    useEffect(() => {
        if (canLogs?.can) {
            void apiFetch(`${API_URL}/logs`)
                .then(async (response) => {
                if (!response.ok) {
                    setRecentLogs([]);
                    return;
                }
                const json = (await response.json());
                const logs = Array.isArray(json.data) ? json.data : [];
                setRecentLogs(logs.filter((entry) => Date.parse(entry.timestamp) >= fromMs).slice(0, 10));
            })
                .catch(() => setRecentLogs([]));
        }
        else {
            setRecentLogs([]);
        }
    }, [canLogs?.can, fromMs]);
    useEffect(() => {
        if (canAuditActivity?.can) {
            const query = new URLSearchParams({ limit: "40", from: fromIso });
            void apiFetch(`${API_URL}/audit/activity?${query.toString()}`)
                .then(async (response) => {
                if (!response.ok) {
                    setActivity([]);
                    return;
                }
                const json = (await response.json());
                setActivity(Array.isArray(json.data) ? json.data : []);
            })
                .catch(() => setActivity([]));
        }
        else {
            setActivity([]);
        }
    }, [canAuditActivity?.can, fromIso]);
    useEffect(() => {
        if (canWorkflows?.can) {
            void apiFetch(`${API_URL}/plugin/automations/jobs`)
                .then(async (response) => {
                if (!response.ok) {
                    setJobs([]);
                    return;
                }
                const json = (await response.json());
                setJobs(Array.isArray(json.data) ? json.data : []);
            })
                .catch(() => setJobs([]));
        }
        else {
            setJobs([]);
        }
    }, [canWorkflows?.can]);
    useEffect(() => {
        if (canWebhooks?.can) {
            void apiFetch(`${API_URL}/plugin/webhooks/deliveries?limit=100`)
                .then(async (response) => {
                if (!response.ok) {
                    setDeliveries([]);
                    return;
                }
                const json = (await response.json());
                const rows = Array.isArray(json.data) ? json.data : [];
                setDeliveries(rows.filter((delivery) => Date.parse(delivery.createdAt) >= fromMs));
            })
                .catch(() => setDeliveries([]));
        }
        else {
            setDeliveries([]);
        }
    }, [canWebhooks?.can, fromMs]);
    useEffect(() => {
        if (canSessions?.can) {
            void apiFetch(`${API_URL}/auth/sessions?limit=50`)
                .then(async (response) => {
                if (!response.ok) {
                    setSessions([]);
                    return;
                }
                const json = (await response.json());
                setSessions(Array.isArray(json.data) ? json.data : []);
            })
                .catch(() => setSessions([]));
        }
        else {
            setSessions([]);
        }
    }, [canSessions?.can]);
    const quickLinks = useMemo(() => [
        canSettings?.can ? { label: "Settings", path: "/settings" } : null,
        canAdmin?.can ? { label: "Admin", path: "/admin" } : null,
        canRbac?.can ? { label: "RBAC", path: "/admin/rbac" } : null,
        canLogs?.can ? { label: "Logs", path: "/logs" } : null,
        canAuditActivity?.can ? { label: "Activity Audit", path: "/settings/rbac/audit" } : null,
        canWebhooks?.can ? { label: "Webhooks", path: "/plugins/webhooks" } : null,
    ].filter((item) => Boolean(item)), [canAdmin?.can, canAuditActivity?.can, canLogs?.can, canRbac?.can, canSettings?.can, canWebhooks?.can]);
    const failedAutomations = useMemo(() => jobs.filter((job) => job.enabled && job.lastStatus === "failed").length, [jobs]);
    const webhookFailures = useMemo(() => deliveries.filter((delivery) => delivery.status === "failed" || delivery.status === "retrying").length, [deliveries]);
    const securityFailures = useMemo(() => activity.filter((entry) => entry.status === "failure").length, [activity]);
    const activeSessions = useMemo(() => sessions.filter((session) => session.revokedAt === null).length, [sessions]);
    const attentionItems = useMemo(() => {
        const items = [];
        if (failedAutomations > 0 && viewMode !== "security") {
            items.push({ label: "Failed automation jobs", value: failedAutomations, path: "/automations" });
        }
        if (webhookFailures > 0 && viewMode !== "security") {
            items.push({ label: "Webhook delivery failures/retries", value: webhookFailures, path: "/plugins/webhooks" });
        }
        if (securityFailures > 0 && viewMode !== "delivery") {
            items.push({ label: "Recent auth/admin failure events", value: securityFailures, path: "/admin" });
        }
        return items;
    }, [failedAutomations, securityFailures, viewMode, webhookFailures]);
    const rangeLabel = useMemo(() => (timeRange === "24h" ? "Last 24h" : timeRange === "7d" ? "Last 7d" : "Last 30d"), [timeRange]);
    const showAuditActivity = canAuditActivity?.can && activity.length > 0;
    const activityRowCount = showAuditActivity ? activity.length : recentLogs.length;
    const activityPageSize = 10;
    const activityTotalPages = Math.max(1, Math.ceil(activityRowCount / activityPageSize));
    const safeActivityPage = Math.min(activityPage, activityTotalPages);
    const activityStart = (safeActivityPage - 1) * activityPageSize;
    const pagedActivity = activity.slice(activityStart, activityStart + activityPageSize);
    const pagedRecentLogs = recentLogs.slice(activityStart, activityStart + activityPageSize);
    const modulesPageSize = 10;
    const modulesTotalPages = Math.max(1, Math.ceil(activePlugins.length / modulesPageSize));
    const safeModulesPage = Math.min(modulesPage, modulesTotalPages);
    const modulesStart = (safeModulesPage - 1) * modulesPageSize;
    const pagedModules = activePlugins.slice(modulesStart, modulesStart + modulesPageSize);
    useEffect(() => {
        setActivityPage(1);
    }, [canAuditActivity?.can, timeRange]);
    useEffect(() => {
        if (activityPage !== safeActivityPage) {
            setActivityPage(safeActivityPage);
        }
    }, [activityPage, safeActivityPage]);
    useEffect(() => {
        if (modulesPage !== safeModulesPage) {
            setModulesPage(safeModulesPage);
        }
    }, [modulesPage, safeModulesPage]);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Operations Home", subtitle: `Enterprise operations cockpit focused on risk, workload, and actions (${rangeLabel}).`, right: _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("div", { className: "inline-flex rounded-xl border border-surface-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900", children: ["24h", "7d", "30d"].map((range) => (_jsx("button", { type: "button", onClick: () => setTimeRange(range), className: [
                                    "rounded-lg px-2.5 py-1 text-xs font-semibold",
                                    timeRange === range
                                        ? "bg-brand-500 text-white"
                                        : "text-ink-600 hover:text-ink-900 dark:text-slate-300 dark:hover:text-white",
                                ].join(" "), children: range }, range))) }), _jsx("div", { className: "inline-flex rounded-xl border border-surface-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900", children: [
                                { key: "operations", label: "Operations" },
                                { key: "security", label: "Security" },
                                { key: "delivery", label: "Delivery" },
                            ].map((option) => (_jsx("button", { type: "button", onClick: () => setViewMode(option.key), className: [
                                    "rounded-lg px-2.5 py-1 text-xs font-semibold",
                                    viewMode === option.key
                                        ? "bg-brand-500 text-white"
                                        : "text-ink-600 hover:text-ink-900 dark:text-slate-300 dark:hover:text-white",
                                ].join(" "), children: option.label }, option.key))) })] }) }), _jsxs("div", { className: "grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Failed Automations" }), _jsx("p", { className: "mt-3 text-3xl font-bold text-ink-900 dark:text-white", children: canWorkflows?.can ? failedAutomations : "-" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Enabled jobs with last status failed" })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Webhook Failures" }), _jsx("p", { className: "mt-3 text-3xl font-bold text-ink-900 dark:text-white", children: canWebhooks?.can ? webhookFailures : "-" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Failed/retrying deliveries in selected range" })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Security/Admin Failures" }), _jsx("p", { className: "mt-3 text-3xl font-bold text-ink-900 dark:text-white", children: canAuditActivity?.can ? securityFailures : "-" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Failed auth/admin events in selected range" })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Active Sessions" }), _jsx("p", { className: "mt-3 text-3xl font-bold text-ink-900 dark:text-white", children: canSessions?.can ? activeSessions : "-" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Current non-revoked sessions" })] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-6 xl:grid-cols-3", children: [_jsxs(SurfaceCard, { className: "p-6 xl:col-span-2", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: viewMode === "security" ? "Security Queue" : viewMode === "delivery" ? "Delivery Queue" : "Attention Queue" }), attentionItems.length === 0 ? (_jsx("p", { className: "mt-4 text-sm text-ink-500 dark:text-slate-400", children: "No high-priority items right now." })) : (_jsx("div", { className: "mt-4 space-y-3", children: attentionItems.map((item) => (_jsxs(Link, { to: item.path, className: "flex items-center justify-between rounded-xl border border-surface-200 bg-white/70 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("span", { className: "font-semibold text-ink-900 dark:text-white", children: item.label }), _jsx("span", { className: "rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-900/50 dark:text-rose-200", children: item.value })] }, item.label))) }))] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Quick Actions" }), _jsxs("div", { className: "mt-4 flex flex-wrap gap-2", children: [quickLinks.map((item) => (_jsx(Link, { to: item.path, "data-testid": `dashboard-quick-action-${item.label.toLowerCase().replace(/\s+/g, "-")}`, className: "inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white", children: item.label }, `${item.label}:${item.path}`))), quickLinks.length === 0 ? (_jsx("p", { className: "text-sm text-ink-500 dark:text-slate-400", children: "No actions available for this role." })) : null] })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Recent Activity" }), _jsx(TablePagination, { className: "mt-3", totalItems: activityRowCount, page: safeActivityPage, pageSize: activityPageSize, onPageChange: setActivityPage }), _jsx("div", { className: "mt-4 overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Time" }), _jsx("th", { className: "px-3 py-2", children: "Type" }), _jsx("th", { className: "px-3 py-2", children: "Action/Path" }), _jsx("th", { className: "px-3 py-2", children: "Actor/Method" }), _jsx("th", { className: "px-3 py-2", children: "Status" })] }) }), _jsx("tbody", { children: showAuditActivity
                                        ? pagedActivity.map((entry) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3", children: new Date(entry.timestamp).toLocaleString() }), _jsx("td", { className: "px-3 py-3", children: entry.category }), _jsx("td", { className: "px-3 py-3", children: formatActivityAction(entry.action) }), _jsx("td", { className: "px-3 py-3", children: entry.actorEmail ?? "-" }), _jsx("td", { className: "px-3 py-3", children: _jsx("span", { className: entry.status === "failure"
                                                            ? "font-semibold text-rose-700 dark:text-rose-300"
                                                            : "font-semibold text-emerald-700 dark:text-emerald-300", children: entry.status }) })] }, entry.id)))
                                        : recentLogs.length > 0
                                            ? pagedRecentLogs.map((entry) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3", children: new Date(entry.timestamp).toLocaleString() }), _jsx("td", { className: "px-3 py-3", children: entry.direction }), _jsx("td", { className: "px-3 py-3", children: entry.path }), _jsx("td", { className: "px-3 py-3", children: entry.method }), _jsx("td", { className: "px-3 py-3", children: entry.statusCode ?? "-" })] }, entry.id)))
                                            : (_jsx("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: _jsx("td", { className: "px-3 py-4 text-ink-500 dark:text-slate-400", colSpan: 5, children: "No recent activity for your current access scope." }) })) })] }) })] }), viewMode !== "security" ? (_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Operational Modules" }), _jsx(TablePagination, { className: "mt-3", totalItems: activePlugins.length, page: safeModulesPage, pageSize: modulesPageSize, onPageChange: setModulesPage }), _jsx("div", { className: "mt-4 overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Plugin" }), _jsx("th", { className: "px-3 py-2", children: "Description" }), _jsx("th", { className: "px-3 py-2", children: "Resource" }), _jsx("th", { className: "px-3 py-2", children: "Route" })] }) }), _jsx("tbody", { children: activePlugins.length === 0 ? (_jsx("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: _jsx("td", { className: "px-3 py-4 text-ink-500 dark:text-slate-400", colSpan: 4, children: "No enabled modules." }) })) : (pagedModules.map((plugin) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3 font-semibold", children: plugin.name }), _jsx("td", { className: "px-3 py-3", children: plugin.description }), _jsx("td", { className: "px-3 py-3", children: plugin.resource?.name ?? "-" }), _jsx("td", { className: "px-3 py-3", children: _jsx(Link, { to: plugin.route.path, className: "font-semibold text-brand-600 dark:text-brand-300", children: plugin.route.path }) })] }, plugin.id)))) })] }) })] })) : null] }));
};
