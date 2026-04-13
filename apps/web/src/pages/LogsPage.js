import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useLogStore } from "../logging/LogStore";
import { useCan } from "@refinedev/core";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { apiFetch } from "../auth/apiFetch";
import { TablePagination } from "../components/TablePagination";
import { buildLogDrilldownRows } from "./logsDrilldown";
const rangeStartIso = (range) => {
    const now = Date.now();
    const ms = range === "24h" ? 24 * 60 * 60 * 1000 : range === "7d" ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    return new Date(now - ms).toISOString();
};
export const LogsPage = () => {
    const { logs, clearLogs } = useLogStore();
    const { data: canUpdateLoggingSettings } = useCan({ resource: "logs.settings", action: "update" });
    const { data: canListGlobalExports } = useCan({ resource: "logs.exports", action: "list" });
    const [apiLogs, setApiLogs] = useState([]);
    const [loggingSettings, setLoggingSettings] = useState(null);
    const [settingsDraft, setSettingsDraft] = useState(null);
    const [settingsError, setSettingsError] = useState("");
    const [savingSettings, setSavingSettings] = useState(false);
    const [retentionPreview, setRetentionPreview] = useState(null);
    const [retentionPreviewLoading, setRetentionPreviewLoading] = useState(false);
    const [savedViews, setSavedViews] = useState([]);
    const [newSavedViewName, setNewSavedViewName] = useState("");
    const [savedViewError, setSavedViewError] = useState("");
    const [savingView, setSavingView] = useState(false);
    const [selectedSavedViewId, setSelectedSavedViewId] = useState("");
    const [exportingFormat, setExportingFormat] = useState("");
    const [exportHistory, setExportHistory] = useState([]);
    const [globalExportHistory, setGlobalExportHistory] = useState([]);
    const [globalExportOwnerFilter, setGlobalExportOwnerFilter] = useState("");
    const [globalExportFormatFilter, setGlobalExportFormatFilter] = useState("all");
    const [exportHistoryPage, setExportHistoryPage] = useState(1);
    const [globalExportHistoryPage, setGlobalExportHistoryPage] = useState(1);
    const [timeRange, setTimeRange] = useState("24h");
    const [sourceFilter, setSourceFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [levelFilter, setLevelFilter] = useState("all");
    const [methodFilter, setMethodFilter] = useState("");
    const [pathFilter, setPathFilter] = useState("");
    const [actorFilter, setActorFilter] = useState("");
    const [textQuery, setTextQuery] = useState("");
    const [correlationFilter, setCorrelationFilter] = useState("");
    const [traceFilter, setTraceFilter] = useState("");
    const [drilldownTarget, setDrilldownTarget] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(50);
    const buildApiQueryParams = (limit) => {
        const query = new URLSearchParams();
        query.set("limit", String(limit));
        query.set("from", rangeStartIso(timeRange));
        if (statusFilter === "error") {
            query.set("statusMin", "400");
        }
        else if (statusFilter === "success") {
            query.set("statusMin", "200");
            query.set("statusMax", "399");
        }
        if (levelFilter !== "all") {
            query.set("level", levelFilter);
        }
        if (methodFilter.trim()) {
            query.set("method", methodFilter.trim().toUpperCase());
        }
        if (pathFilter.trim()) {
            query.set("path", pathFilter.trim());
        }
        if (actorFilter.trim()) {
            query.set("actor", actorFilter.trim());
        }
        if (textQuery.trim()) {
            query.set("query", textQuery.trim());
        }
        if (correlationFilter.trim()) {
            query.set("correlationId", correlationFilter.trim());
        }
        if (traceFilter.trim()) {
            query.set("traceId", traceFilter.trim());
        }
        return query;
    };
    useEffect(() => {
        let active = true;
        const pullLogs = async () => {
            try {
                const query = buildApiQueryParams(300);
                const response = await apiFetch(`${API_URL}/logs?${query.toString()}`);
                if (!response.ok) {
                    return;
                }
                const json = (await response.json());
                if (!active) {
                    return;
                }
                const mapped = json.data.map((entry) => ({
                    id: `api-${entry.id}`,
                    timestamp: entry.timestamp,
                    direction: entry.direction,
                    source: entry.source || "api",
                    level: entry.level,
                    event: `${entry.method} ${entry.path} ${entry.message ? `· ${entry.message}` : ""}`.trim(),
                    actor: entry.actorEmail ?? "-",
                    statusCode: entry.statusCode,
                    correlationId: entry.correlationId,
                    traceId: entry.traceId,
                    payload: entry.payload,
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
    }, [
        actorFilter,
        correlationFilter,
        levelFilter,
        methodFilter,
        pathFilter,
        statusFilter,
        textQuery,
        timeRange,
        traceFilter,
    ]);
    useEffect(() => {
        let active = true;
        const pullSettings = async () => {
            try {
                const response = await apiFetch(`${API_URL}/plugin/logging/settings`);
                if (!response.ok) {
                    return;
                }
                const payload = (await response.json());
                if (!active || !payload.data) {
                    return;
                }
                setLoggingSettings(payload.data);
                setSettingsDraft(payload.data);
            }
            catch {
                // Ignore if endpoint unavailable.
            }
        };
        void pullSettings();
        return () => {
            active = false;
        };
    }, []);
    useEffect(() => {
        if (!canUpdateLoggingSettings?.can || !settingsDraft) {
            setRetentionPreview(null);
            return;
        }
        const timeout = setTimeout(() => {
            setRetentionPreviewLoading(true);
            const query = new URLSearchParams({
                retentionDays: String(Math.max(1, settingsDraft.retentionDays)),
                exportRetentionDays: String(Math.max(1, settingsDraft.exportRetentionDays)),
            });
            void apiFetch(`${API_URL}/plugin/logging/retention-preview?${query.toString()}`)
                .then(async (response) => {
                if (!response.ok) {
                    return;
                }
                const payload = (await response.json());
                if (payload.data) {
                    setRetentionPreview(payload.data);
                }
            })
                .finally(() => setRetentionPreviewLoading(false));
        }, 250);
        return () => clearTimeout(timeout);
    }, [canUpdateLoggingSettings?.can, settingsDraft]);
    const loadSavedViews = async () => {
        try {
            const response = await apiFetch(`${API_URL}/plugin/logging/saved-views`);
            if (!response.ok) {
                return;
            }
            const payload = (await response.json());
            setSavedViews(Array.isArray(payload.data) ? payload.data : []);
        }
        catch {
            // Ignore when endpoint is unavailable.
        }
    };
    useEffect(() => {
        void loadSavedViews();
    }, []);
    const loadExportHistory = async () => {
        try {
            const response = await apiFetch(`${API_URL}/plugin/logging/exports?limit=200`);
            if (!response.ok) {
                return;
            }
            const payload = (await response.json());
            setExportHistory(Array.isArray(payload.data) ? payload.data : []);
        }
        catch {
            // Ignore when endpoint is unavailable.
        }
    };
    useEffect(() => {
        void loadExportHistory();
    }, []);
    const loadGlobalExportHistory = async () => {
        if (!canListGlobalExports?.can) {
            setGlobalExportHistory([]);
            return;
        }
        try {
            const query = new URLSearchParams({ limit: "50" });
            query.set("limit", "200");
            if (globalExportOwnerFilter.trim()) {
                query.set("owner", globalExportOwnerFilter.trim());
            }
            if (globalExportFormatFilter !== "all") {
                query.set("format", globalExportFormatFilter);
            }
            const response = await apiFetch(`${API_URL}/plugin/logging/exports/all?${query.toString()}`);
            if (!response.ok) {
                return;
            }
            const payload = (await response.json());
            setGlobalExportHistory(Array.isArray(payload.data) ? payload.data : []);
        }
        catch {
            // Ignore when endpoint is unavailable.
        }
    };
    useEffect(() => {
        void loadGlobalExportHistory();
    }, [canListGlobalExports?.can, globalExportFormatFilter, globalExportOwnerFilter]);
    useEffect(() => {
        setExportHistoryPage(1);
    }, [exportHistory.length]);
    useEffect(() => {
        setGlobalExportHistoryPage(1);
    }, [globalExportFormatFilter, globalExportHistory.length, globalExportOwnerFilter]);
    const snapshotFilters = () => ({
        timeRange,
        sourceFilter,
        statusFilter,
        levelFilter,
        methodFilter,
        pathFilter,
        actorFilter,
        textQuery,
        correlationFilter,
        traceFilter,
    });
    const applyFilterSnapshot = (filters) => {
        if (filters.timeRange === "24h" || filters.timeRange === "7d" || filters.timeRange === "30d") {
            setTimeRange(filters.timeRange);
        }
        if (filters.sourceFilter === "all" || filters.sourceFilter === "api" || filters.sourceFilter === "ui") {
            setSourceFilter(filters.sourceFilter);
        }
        if (filters.statusFilter === "all" || filters.statusFilter === "success" || filters.statusFilter === "error") {
            setStatusFilter(filters.statusFilter);
        }
        if (filters.levelFilter === "all" ||
            filters.levelFilter === "debug" ||
            filters.levelFilter === "info" ||
            filters.levelFilter === "warn" ||
            filters.levelFilter === "error") {
            setLevelFilter(filters.levelFilter);
        }
        setMethodFilter(filters.methodFilter ?? "");
        setPathFilter(filters.pathFilter ?? "");
        setActorFilter(filters.actorFilter ?? "");
        setTextQuery(filters.textQuery ?? "");
        setCorrelationFilter(filters.correlationFilter ?? "");
        setTraceFilter(filters.traceFilter ?? "");
    };
    const createSavedView = async () => {
        const name = newSavedViewName.trim();
        if (!name) {
            setSavedViewError("Enter a name for the saved view.");
            return;
        }
        setSavingView(true);
        setSavedViewError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/logging/saved-views`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    filters: snapshotFilters(),
                }),
            });
            if (!response.ok) {
                const errorText = await response.text();
                setSavedViewError(errorText || "Unable to save view.");
                return;
            }
            setNewSavedViewName("");
            await loadSavedViews();
        }
        catch {
            setSavedViewError("Unable to save view.");
        }
        finally {
            setSavingView(false);
        }
    };
    const removeSavedView = async () => {
        if (!selectedSavedViewId) {
            return;
        }
        setSavingView(true);
        setSavedViewError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/logging/saved-views/${encodeURIComponent(selectedSavedViewId)}`, { method: "DELETE" });
            if (!response.ok) {
                const errorText = await response.text();
                setSavedViewError(errorText || "Unable to delete view.");
                return;
            }
            setSelectedSavedViewId("");
            await loadSavedViews();
        }
        catch {
            setSavedViewError("Unable to delete view.");
        }
        finally {
            setSavingView(false);
        }
    };
    const saveSettings = async () => {
        if (!settingsDraft || !canUpdateLoggingSettings?.can) {
            return;
        }
        setSavingSettings(true);
        setSettingsError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/logging/settings`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(settingsDraft),
            });
            if (!response.ok) {
                const errorText = await response.text();
                setSettingsError(errorText || "Unable to save logging settings.");
                return;
            }
            const payload = (await response.json());
            if (payload.data) {
                setLoggingSettings(payload.data);
                setSettingsDraft(payload.data);
            }
        }
        catch {
            setSettingsError("Unable to save logging settings.");
        }
        finally {
            setSavingSettings(false);
        }
    };
    const exportApiLogs = async (format) => {
        setExportingFormat(format);
        try {
            const query = buildApiQueryParams(5000);
            query.set("format", format);
            const response = await apiFetch(`${API_URL}/plugin/logging/export?${query.toString()}`);
            if (!response.ok) {
                return;
            }
            const blob = await response.blob();
            const objectUrl = window.URL.createObjectURL(blob);
            const disposition = response.headers.get("content-disposition") ?? "";
            const filenameMatch = disposition.match(/filename=\"?([^"]+)\"?/i);
            const filename = filenameMatch?.[1] ?? `app-logs.${format}`;
            const anchor = document.createElement("a");
            anchor.href = objectUrl;
            anchor.download = filename;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.URL.revokeObjectURL(objectUrl);
            await loadExportHistory();
        }
        finally {
            setExportingFormat("");
        }
    };
    const uiRows = useMemo(() => {
        const fromMs = Date.parse(rangeStartIso(timeRange));
        return logs
            .filter((log) => Date.parse(log.timestamp) >= fromMs)
            .map((log) => ({
            id: `ui-${log.id}`,
            timestamp: log.timestamp,
            source: log.source,
            direction: log.direction,
            level: log.status === "error" ? "error" : "info",
            event: log.event,
            actor: "-",
            statusCode: null,
            correlationId: log.correlationId,
            traceId: undefined,
            payload: log.payload,
        }));
    }, [logs, timeRange]);
    const combinedLogs = useMemo(() => {
        const base = sourceFilter === "api" ? apiLogs : sourceFilter === "ui" ? uiRows : [...uiRows, ...apiLogs];
        return base
            .filter((log) => {
            if (statusFilter === "error") {
                return log.level === "error" || log.level === "warn" || (log.statusCode !== null && log.statusCode >= 400);
            }
            if (statusFilter === "success") {
                return (log.statusCode === null || log.statusCode < 400) && log.level !== "error";
            }
            return true;
        })
            .filter((log) => (textQuery.trim() ? JSON.stringify(log).toLowerCase().includes(textQuery.trim().toLowerCase()) : true))
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [apiLogs, sourceFilter, statusFilter, textQuery, uiRows]);
    const allLoadedLogs = useMemo(() => [...uiRows, ...apiLogs], [apiLogs, uiRows]);
    const drilldownRows = useMemo(() => buildLogDrilldownRows(allLoadedLogs, drilldownTarget), [allLoadedLogs, drilldownTarget]);
    useEffect(() => {
        setCurrentPage(1);
    }, [
        timeRange,
        sourceFilter,
        statusFilter,
        levelFilter,
        methodFilter,
        pathFilter,
        actorFilter,
        textQuery,
        correlationFilter,
        traceFilter,
    ]);
    const totalPages = Math.max(1, Math.ceil(combinedLogs.length / pageSize));
    const safePage = Math.min(Math.max(currentPage, 1), totalPages);
    const pageStart = (safePage - 1) * pageSize;
    const pagedLogs = combinedLogs.slice(pageStart, pageStart + pageSize);
    const exportHistoryPageSize = 10;
    const exportHistoryTotalPages = Math.max(1, Math.ceil(exportHistory.length / exportHistoryPageSize));
    const safeExportHistoryPage = Math.min(Math.max(exportHistoryPage, 1), exportHistoryTotalPages);
    const exportHistoryPageStart = (safeExportHistoryPage - 1) * exportHistoryPageSize;
    const pagedExportHistory = exportHistory.slice(exportHistoryPageStart, exportHistoryPageStart + exportHistoryPageSize);
    const globalExportHistoryPageSize = 10;
    const globalExportHistoryTotalPages = Math.max(1, Math.ceil(globalExportHistory.length / globalExportHistoryPageSize));
    const safeGlobalExportHistoryPage = Math.min(Math.max(globalExportHistoryPage, 1), globalExportHistoryTotalPages);
    const globalExportHistoryPageStart = (safeGlobalExportHistoryPage - 1) * globalExportHistoryPageSize;
    const pagedGlobalExportHistory = globalExportHistory.slice(globalExportHistoryPageStart, globalExportHistoryPageStart + globalExportHistoryPageSize);
    useEffect(() => {
        if (currentPage !== safePage) {
            setCurrentPage(safePage);
        }
    }, [currentPage, safePage]);
    useEffect(() => {
        if (exportHistoryPage !== safeExportHistoryPage) {
            setExportHistoryPage(safeExportHistoryPage);
        }
    }, [exportHistoryPage, safeExportHistoryPage]);
    useEffect(() => {
        if (globalExportHistoryPage !== safeGlobalExportHistoryPage) {
            setGlobalExportHistoryPage(safeGlobalExportHistoryPage);
        }
    }, [globalExportHistoryPage, safeGlobalExportHistoryPage]);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Logging Center", subtitle: "Comprehensive frontend + backend logs with filterable operational context.", right: _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("button", { type: "button", onClick: () => void exportApiLogs("csv"), disabled: exportingFormat !== "", className: "rounded-2xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:cursor-not-allowed disabled:opacity-60", children: exportingFormat === "csv" ? "Exporting..." : "Export CSV" }), _jsx("button", { type: "button", onClick: () => void exportApiLogs("json"), disabled: exportingFormat !== "", className: "rounded-2xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:cursor-not-allowed disabled:opacity-60", children: exportingFormat === "json" ? "Exporting..." : "Export JSON" }), _jsx("button", { type: "button", onClick: clearLogs, className: "rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float", children: "Clear Frontend Logs" })] }) }), _jsxs(SurfaceCard, { className: "p-4 md:p-6", children: [_jsxs("div", { className: "mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Export History" }), _jsx("button", { type: "button", onClick: () => void loadExportHistory(), className: "rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Refresh" })] }), _jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-2 text-xs text-ink-500 dark:text-slate-400", totalItems: exportHistory.length, page: safeExportHistoryPage, pageSize: exportHistoryPageSize, onPageChange: setExportHistoryPage }), _jsxs("table", { className: "min-w-full text-left text-xs", children: [_jsx("thead", { className: "text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1", children: "Time" }), _jsx("th", { className: "px-2 py-1", children: "Format" }), _jsx("th", { className: "px-2 py-1", children: "Rows" })] }) }), _jsxs("tbody", { children: [exportHistory.length === 0 ? (_jsx("tr", { children: _jsx("td", { colSpan: 3, className: "px-2 py-2 text-ink-500 dark:text-slate-400", children: "No exports yet." }) })) : null, pagedExportHistory.map((entry) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: new Date(entry.createdAt).toLocaleString() }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: entry.format }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: entry.rowCount })] }, entry.id)))] })] })] })] }), canListGlobalExports?.can ? (_jsxs("div", { className: "mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Global Export History" }), _jsx("button", { type: "button", onClick: () => void loadGlobalExportHistory(), className: "rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Refresh" })] }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px]", children: [_jsx("input", { value: globalExportOwnerFilter, onChange: (event) => setGlobalExportOwnerFilter(event.target.value), placeholder: "Filter owner (email/user id)", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { value: globalExportFormatFilter, onChange: (event) => setGlobalExportFormatFilter(event.target.value), className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "all", children: "all formats" }), _jsx("option", { value: "csv", children: "csv" }), _jsx("option", { value: "json", children: "json" })] })] }), _jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-2 text-xs text-ink-500 dark:text-slate-400", totalItems: globalExportHistory.length, page: safeGlobalExportHistoryPage, pageSize: globalExportHistoryPageSize, onPageChange: setGlobalExportHistoryPage }), _jsxs("table", { className: "min-w-full text-left text-xs", children: [_jsx("thead", { className: "text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1", children: "Time" }), _jsx("th", { className: "px-2 py-1", children: "Owner" }), _jsx("th", { className: "px-2 py-1", children: "Format" }), _jsx("th", { className: "px-2 py-1", children: "Rows" })] }) }), _jsxs("tbody", { children: [globalExportHistory.length === 0 ? (_jsx("tr", { children: _jsx("td", { colSpan: 4, className: "px-2 py-2 text-ink-500 dark:text-slate-400", children: "No global export events found." }) })) : null, pagedGlobalExportHistory.map((entry) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: new Date(entry.createdAt).toLocaleString() }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: entry.ownerEmail ?? entry.ownerUserId }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: entry.format }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: entry.rowCount })] }, entry.id)))] })] })] })] })) : null, _jsxs("div", { className: "mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Saved Views" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_auto]", children: [_jsxs("select", { value: selectedSavedViewId, onChange: (event) => {
                                            const nextId = event.target.value;
                                            setSelectedSavedViewId(nextId);
                                            const view = savedViews.find((item) => item.id === nextId);
                                            if (view) {
                                                applyFilterSnapshot(view.filters);
                                            }
                                        }, className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "Select saved view" }), savedViews.map((view) => (_jsx("option", { value: view.id, children: view.name }, view.id)))] }), _jsx("button", { type: "button", onClick: () => void removeSavedView(), disabled: !selectedSavedViewId || savingView, className: "rounded-xl border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:cursor-not-allowed disabled:opacity-60", children: "Delete" }), _jsx("button", { type: "button", onClick: () => void loadSavedViews(), className: "rounded-xl border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Refresh" })] }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]", children: [_jsx("input", { value: newSavedViewName, onChange: (event) => setNewSavedViewName(event.target.value), placeholder: "New saved view name", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { type: "button", onClick: () => void createSavedView(), disabled: savingView, className: "rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60", children: savingView ? "Saving..." : "Save Current Filters" })] }), savedViewError ? _jsx("p", { className: "mt-2 text-xs text-rose-600 dark:text-rose-300", children: savedViewError }) : null] }), _jsxs("div", { className: "mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Log Settings" }), canUpdateLoggingSettings?.can ? (_jsx("button", { type: "button", onClick: () => void saveSettings(), disabled: !settingsDraft || savingSettings, className: "rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60", children: savingSettings ? "Saving..." : "Save" })) : null] }), settingsDraft ? (_jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-5", children: [_jsxs("label", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Retention (days)", _jsx("input", { type: "number", min: 1, value: settingsDraft.retentionDays, disabled: !canUpdateLoggingSettings?.can, onChange: (event) => setSettingsDraft((prev) => prev ? { ...prev, retentionDays: Number(event.target.value) || 1 } : prev), className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Export Retention (days)", _jsx("input", { type: "number", min: 1, value: settingsDraft.exportRetentionDays, disabled: !canUpdateLoggingSettings?.can, onChange: (event) => setSettingsDraft((prev) => prev ? { ...prev, exportRetentionDays: Number(event.target.value) || 1 } : prev), className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Purge Interval (min)", _jsx("input", { type: "number", min: 1, value: settingsDraft.purgeIntervalMinutes, disabled: !canUpdateLoggingSettings?.can, onChange: (event) => setSettingsDraft((prev) => prev ? { ...prev, purgeIntervalMinutes: Number(event.target.value) || 1 } : prev), className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "inline-flex items-center gap-2 rounded-xl border border-surface-200 px-3 py-2 text-sm text-ink-700 dark:border-slate-700 dark:text-slate-200", children: [_jsx("input", { type: "checkbox", checked: settingsDraft.purgeEnabled, disabled: !canUpdateLoggingSettings?.can, onChange: (event) => setSettingsDraft((prev) => prev ? { ...prev, purgeEnabled: event.target.checked } : prev) }), "Purge Enabled"] }), _jsxs("label", { className: "inline-flex items-center gap-2 rounded-xl border border-surface-200 px-3 py-2 text-sm text-ink-700 dark:border-slate-700 dark:text-slate-200", children: [_jsx("input", { type: "checkbox", checked: settingsDraft.redactionEnabled, disabled: !canUpdateLoggingSettings?.can, onChange: (event) => setSettingsDraft((prev) => prev ? { ...prev, redactionEnabled: event.target.checked } : prev) }), "Redaction Enabled"] })] })) : (_jsx("p", { className: "mt-3 text-sm text-ink-500 dark:text-slate-400", children: "Loading log settings..." })), !canUpdateLoggingSettings?.can ? (_jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: "Read-only: missing permission `logs.settings:update`." })) : null, settingsError ? _jsx("p", { className: "mt-2 text-xs text-rose-600 dark:text-rose-300", children: settingsError }) : null, canUpdateLoggingSettings?.can ? (_jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: retentionPreviewLoading
                                    ? "Calculating retention impact..."
                                    : retentionPreview
                                        ? `Estimated purge now: ${retentionPreview.appLogsOlderThanRetention} logs + ${retentionPreview.exportEventsOlderThanRetention} export events.`
                                        : "Retention impact preview unavailable." })) : null, loggingSettings ? (_jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Active retention: logs ", loggingSettings.retentionDays, "d, exports ", loggingSettings.exportRetentionDays, "d, purge every", " ", loggingSettings.purgeIntervalMinutes, "m."] })) : null] }), _jsxs("div", { className: "grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4", children: [_jsxs("label", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Range", _jsxs("select", { value: timeRange, onChange: (event) => setTimeRange(event.target.value), className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "24h", children: "24h" }), _jsx("option", { value: "7d", children: "7d" }), _jsx("option", { value: "30d", children: "30d" })] })] }), _jsxs("label", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Source", _jsxs("select", { value: sourceFilter, onChange: (event) => setSourceFilter(event.target.value), className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "all", children: "all" }), _jsx("option", { value: "api", children: "api" }), _jsx("option", { value: "ui", children: "ui" })] })] }), _jsxs("label", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Status", _jsxs("select", { value: statusFilter, onChange: (event) => setStatusFilter(event.target.value), className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "all", children: "all" }), _jsx("option", { value: "success", children: "success" }), _jsx("option", { value: "error", children: "error/warn" })] })] }), _jsxs("label", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Level", _jsxs("select", { value: levelFilter, onChange: (event) => setLevelFilter(event.target.value), className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "all", children: "all" }), _jsx("option", { value: "debug", children: "debug" }), _jsx("option", { value: "info", children: "info" }), _jsx("option", { value: "warn", children: "warn" }), _jsx("option", { value: "error", children: "error" })] })] }), _jsx("input", { value: methodFilter, onChange: (event) => setMethodFilter(event.target.value), placeholder: "Method (GET/POST)", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: pathFilter, onChange: (event) => setPathFilter(event.target.value), placeholder: "Path contains", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: actorFilter, onChange: (event) => setActorFilter(event.target.value), placeholder: "Actor email/user", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: textQuery, onChange: (event) => setTextQuery(event.target.value), placeholder: "Search text", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: correlationFilter, onChange: (event) => setCorrelationFilter(event.target.value), placeholder: "Correlation ID", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: traceFilter, onChange: (event) => setTraceFilter(event.target.value), placeholder: "Trace ID", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("div", { className: "overflow-x-auto", children: [drilldownTarget ? (_jsxs("div", { className: "mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: drilldownTarget.kind === "correlation" ? "Correlation Drilldown" : "Trace Drilldown" }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("button", { type: "button", onClick: () => {
                                                            if (drilldownTarget.kind === "correlation") {
                                                                setCorrelationFilter(drilldownTarget.value);
                                                            }
                                                            else {
                                                                setTraceFilter(drilldownTarget.value);
                                                            }
                                                        }, className: "rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Apply as Filter" }), _jsx("button", { type: "button", onClick: () => setDrilldownTarget(null), className: "rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Close" })] })] }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: [drilldownTarget.kind, ": ", _jsx("span", { className: "font-semibold", children: drilldownTarget.value }), " \u00B7", " ", drilldownRows.length, " related entries"] }), _jsx("div", { className: "mt-3 max-h-72 overflow-auto rounded-xl border border-surface-200 dark:border-slate-700", children: _jsxs("table", { className: "min-w-full text-left text-xs", children: [_jsx("thead", { className: "text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1", children: "Time" }), _jsx("th", { className: "px-2 py-1", children: "Direction" }), _jsx("th", { className: "px-2 py-1", children: "Source" }), _jsx("th", { className: "px-2 py-1", children: "Event" }), _jsx("th", { className: "px-2 py-1", children: "HTTP" }), _jsx("th", { className: "px-2 py-1", children: "Payload" })] }) }), _jsxs("tbody", { children: [drilldownRows.length === 0 ? (_jsx("tr", { children: _jsx("td", { colSpan: 6, className: "px-2 py-2 text-ink-500 dark:text-slate-400", children: "No related entries found in current in-memory log window." }) })) : null, drilldownRows.map((log) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: new Date(log.timestamp).toLocaleString() }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: log.direction }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: log.source }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: log.event }), _jsx("td", { className: "px-2 py-1.5 text-ink-700 dark:text-slate-200", children: log.statusCode ?? "-" }), _jsx("td", { className: "px-2 py-1.5", children: _jsx("pre", { className: "max-w-[420px] overflow-auto rounded-xl bg-white/60 p-2 text-xs text-ink-700 dark:bg-slate-950/50 dark:text-slate-200", children: log.payload ? JSON.stringify(log.payload, null, 2) : "-" }) })] }, `drill-${log.id}`)))] })] }) })] })) : null, _jsxs("div", { className: "mb-3 flex flex-wrap items-center justify-between gap-2", children: [_jsx(TablePagination, { className: "text-xs text-ink-500 dark:text-slate-400", totalItems: combinedLogs.length, page: safePage, pageSize: pageSize, onPageChange: setCurrentPage }), _jsx("div", { className: "flex items-center gap-2", children: _jsxs("label", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Per page", _jsxs("select", { value: pageSize, onChange: (event) => setPageSize(Number(event.target.value)), className: "ml-2 rounded-md border border-surface-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: 25, children: "25" }), _jsx("option", { value: 50, children: "50" }), _jsx("option", { value: 100, children: "100" })] })] }) })] }), _jsxs("table", { className: "min-w-full text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Time" }), _jsx("th", { className: "px-3 py-2", children: "Level" }), _jsx("th", { className: "px-3 py-2", children: "Direction" }), _jsx("th", { className: "px-3 py-2", children: "Source" }), _jsx("th", { className: "px-3 py-2", children: "Event" }), _jsx("th", { className: "px-3 py-2", children: "Actor" }), _jsx("th", { className: "px-3 py-2", children: "HTTP" }), _jsx("th", { className: "px-3 py-2", children: "Correlation" }), _jsx("th", { className: "px-3 py-2", children: "Trace" }), _jsx("th", { className: "px-3 py-2", children: "Payload" })] }) }), _jsxs("tbody", { children: [combinedLogs.length === 0 ? (_jsx("tr", { className: "border-t border-surface-200 align-top dark:border-slate-800", children: _jsx("td", { className: "px-3 py-4 text-ink-500 dark:text-slate-400", colSpan: 10, children: "No logs found for current filters." }) })) : null, pagedLogs.map((log) => (_jsxs("tr", { className: "border-t border-surface-200 align-top dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3 whitespace-nowrap text-ink-700 dark:text-slate-200", children: new Date(log.timestamp).toLocaleTimeString() }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.level }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.direction }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.source }), _jsx("td", { className: "px-3 py-3 font-semibold text-ink-900 dark:text-white", children: log.event }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.actor }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.statusCode ?? "-" }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.correlationId ? (_jsx("button", { type: "button", onClick: () => setDrilldownTarget({ kind: "correlation", value: log.correlationId ?? "" }), className: "rounded-md border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 hover:bg-surface-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: log.correlationId })) : ("-") }), _jsx("td", { className: "px-3 py-3 text-ink-700 dark:text-slate-200", children: log.traceId ? (_jsx("button", { type: "button", onClick: () => setDrilldownTarget({ kind: "trace", value: log.traceId ?? "" }), className: "rounded-md border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 hover:bg-surface-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: log.traceId })) : ("-") }), _jsx("td", { className: "px-3 py-3", children: _jsx("pre", { className: "max-w-[420px] overflow-auto rounded-xl bg-white/60 p-2 text-xs text-ink-700 dark:bg-slate-950/50 dark:text-slate-200", children: log.payload ? JSON.stringify(log.payload, null, 2) : "-" }) })] }, log.id)))] })] })] })] })] }));
};
