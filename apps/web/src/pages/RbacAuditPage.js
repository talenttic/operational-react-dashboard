import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { TablePagination } from "../components/TablePagination";
const inputClass = "w-full rounded-xl border-surface-200 bg-white text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
const buttonClass = "rounded-2xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
const readError = async (response) => {
    const fallback = `${response.status} ${response.statusText}`.trim();
    const body = (await response.json().catch(() => ({})));
    return body.error ?? fallback;
};
export const RbacAuditPage = () => {
    const [entries, setEntries] = useState([]);
    const [entriesPage, setEntriesPage] = useState(1);
    const [limit, setLimit] = useState("100");
    const [actionFilter, setActionFilter] = useState("");
    const [actorFilter, setActorFilter] = useState("");
    const [entityFilter, setEntityFilter] = useState("");
    const [fromDateTime, setFromDateTime] = useState("");
    const [toDateTime, setToDateTime] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const loadAudit = async () => {
        setLoading(true);
        setError("");
        setMessage("");
        const normalizedLimit = Number.isFinite(Number(limit)) ? Number(limit) : 100;
        const query = new URLSearchParams();
        query.set("limit", String(normalizedLimit));
        if (actionFilter.trim()) {
            query.set("action", actionFilter.trim());
        }
        if (actorFilter.trim()) {
            query.set("actor", actorFilter.trim());
        }
        if (entityFilter.trim()) {
            query.set("entity", entityFilter.trim());
        }
        if (fromDateTime) {
            query.set("from", fromDateTime);
        }
        if (toDateTime) {
            query.set("to", toDateTime);
        }
        const response = await apiFetch(`${API_URL}/rbac/audit?${query.toString()}`);
        if (!response.ok) {
            setError(await readError(response));
            setLoading(false);
            return;
        }
        const payload = (await response.json());
        setEntries(Array.isArray(payload.data) ? payload.data : []);
        setMessage("Audit log refreshed.");
        setLoading(false);
    };
    useEffect(() => {
        void loadAudit();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const filteredEntries = useMemo(() => {
        const actionQuery = actionFilter.trim().toLowerCase();
        const actorQuery = actorFilter.trim().toLowerCase();
        const entityQuery = entityFilter.trim().toLowerCase();
        const fromEpoch = fromDateTime ? new Date(fromDateTime).getTime() : null;
        const toEpoch = toDateTime ? new Date(toDateTime).getTime() : null;
        return entries.filter((entry) => {
            const matchesAction = actionQuery ? entry.action.toLowerCase().includes(actionQuery) : true;
            const matchesActor = actorQuery
                ? entry.actorEmail.toLowerCase().includes(actorQuery) ||
                    entry.actorUserId.toLowerCase().includes(actorQuery)
                : true;
            const matchesEntity = entityQuery
                ? entry.entityType.toLowerCase().includes(entityQuery) ||
                    entry.entityId.toLowerCase().includes(entityQuery)
                : true;
            const entryEpoch = new Date(entry.timestamp).getTime();
            const matchesFrom = fromEpoch !== null ? entryEpoch >= fromEpoch : true;
            const matchesTo = toEpoch !== null ? entryEpoch <= toEpoch : true;
            return matchesAction && matchesActor && matchesEntity && matchesFrom && matchesTo;
        });
    }, [actionFilter, actorFilter, entityFilter, fromDateTime, toDateTime, entries]);
    const actionChipItems = useMemo(() => {
        const counts = new Map();
        for (const entry of entries) {
            counts.set(entry.action, (counts.get(entry.action) ?? 0) + 1);
        }
        return Array.from(counts.entries())
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([action, count]) => ({ action, count }));
    }, [entries]);
    const entriesPageSize = 20;
    const entriesTotalPages = Math.max(1, Math.ceil(filteredEntries.length / entriesPageSize));
    const safeEntriesPage = Math.min(entriesPage, entriesTotalPages);
    const entriesStart = (safeEntriesPage - 1) * entriesPageSize;
    const pagedEntries = filteredEntries.slice(entriesStart, entriesStart + entriesPageSize);
    useEffect(() => {
        setEntriesPage(1);
    }, [actionFilter, actorFilter, entityFilter, fromDateTime, toDateTime]);
    useEffect(() => {
        if (entriesPage !== safeEntriesPage) {
            setEntriesPage(safeEntriesPage);
        }
    }, [entriesPage, safeEntriesPage]);
    const clearFilters = () => {
        setActionFilter("");
        setActorFilter("");
        setEntityFilter("");
        setFromDateTime("");
        setToDateTime("");
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "RBAC Audit Log", subtitle: "Review who changed roles, permissions, assignments, and file grants." }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx(Link, { to: "/admin/rbac", className: buttonClass, children: "RBAC workspace" }), _jsx("button", { type: "button", className: buttonClass, onClick: () => void loadAudit(), disabled: loading, children: loading ? "Refreshing..." : "Refresh" })] }), _jsxs(SurfaceCard, { className: "space-y-4 p-5", children: [_jsx("h2", { className: "text-lg font-bold text-ink-900 dark:text-white", children: "Filters" }), _jsxs("div", { className: "grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-6", children: [_jsx("input", { className: inputClass, value: actionFilter, onChange: (event) => setActionFilter(event.target.value), placeholder: "Action (e.g. rbac.role.update)" }), _jsx("input", { className: inputClass, value: actorFilter, onChange: (event) => setActorFilter(event.target.value), placeholder: "Actor email or user id" }), _jsx("input", { className: inputClass, value: entityFilter, onChange: (event) => setEntityFilter(event.target.value), placeholder: "Entity type or id" }), _jsx("input", { className: inputClass, type: "datetime-local", value: fromDateTime, onChange: (event) => setFromDateTime(event.target.value), placeholder: "From" }), _jsx("input", { className: inputClass, type: "datetime-local", value: toDateTime, onChange: (event) => setToDateTime(event.target.value), placeholder: "To" }), _jsx("input", { className: inputClass, value: limit, onChange: (event) => setLimit(event.target.value), placeholder: "Limit (max 500)" })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("button", { type: "button", className: buttonClass, onClick: clearFilters, children: "Clear filters" }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Showing ", filteredEntries.length, " of ", entries.length, " entries"] })] }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => setActionFilter(""), className: [
                                    "rounded-full px-3 py-1 text-xs font-semibold transition",
                                    !actionFilter
                                        ? "bg-brand-500 text-white"
                                        : "border border-surface-200 bg-white text-ink-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                ].join(" "), children: "All actions" }), actionChipItems.map((item) => (_jsxs("button", { type: "button", onClick: () => setActionFilter(item.action), className: [
                                    "rounded-full px-3 py-1 text-xs font-semibold transition",
                                    actionFilter === item.action
                                        ? "bg-brand-500 text-white"
                                        : "border border-surface-200 bg-white text-ink-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                ].join(" "), title: `Filter action: ${item.action}`, children: [item.action, " (", item.count, ")"] }, item.action)))] })] }), error ? (_jsx(SurfaceCard, { className: "border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200", children: error })) : null, message ? (_jsx(SurfaceCard, { className: "border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", children: message })) : null, _jsxs(SurfaceCard, { className: "space-y-4 p-5", children: [_jsx("h2", { className: "text-lg font-bold text-ink-900 dark:text-white", children: "Entries" }), _jsx(TablePagination, { totalItems: filteredEntries.length, page: safeEntriesPage, pageSize: entriesPageSize, onPageChange: setEntriesPage }), _jsx("div", { className: "max-h-[560px] overflow-y-auto rounded-xl border border-surface-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/30", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "sticky top-0 bg-surface-100 text-xs uppercase tracking-wide text-ink-500 dark:bg-slate-900 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Timestamp" }), _jsx("th", { className: "px-3 py-2", children: "Actor" }), _jsx("th", { className: "px-3 py-2", children: "Action" }), _jsx("th", { className: "px-3 py-2", children: "Entity" }), _jsx("th", { className: "px-3 py-2", children: "IP" })] }) }), _jsxs("tbody", { children: [pagedEntries.map((entry) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-2 whitespace-nowrap", children: new Date(entry.timestamp).toLocaleString() }), _jsxs("td", { className: "px-3 py-2", children: [_jsx("p", { children: entry.actorEmail }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: [entry.actorUserId, " (", entry.actorRole, ")"] })] }), _jsx("td", { className: "px-3 py-2", children: entry.action }), _jsxs("td", { className: "px-3 py-2", children: [_jsx("p", { children: entry.entityType }), _jsx("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: entry.entityId })] }), _jsx("td", { className: "px-3 py-2", children: entry.sourceIp || "-" })] }, entry.id))), filteredEntries.length === 0 ? (_jsx("tr", { children: _jsx("td", { colSpan: 5, className: "px-3 py-4 text-center text-ink-500 dark:text-slate-400", children: "No audit entries match the current filters." }) })) : null] })] }) })] })] }));
};
