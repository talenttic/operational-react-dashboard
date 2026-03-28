import { useEffect, useMemo, useState } from "react";
import { useLogStore } from "../logging/LogStore";
import { AppLogEvent } from "@shared/logging";
import { useCan } from "@refinedev/core";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { apiFetch } from "../auth/apiFetch";
import { TablePagination } from "../components/TablePagination";
import { buildLogDrilldownRows, type LogDrilldownTarget } from "./logsDrilldown";

interface ApiLogsResponse {
  data: Array<{
    id: string;
    timestamp: string;
    level: "debug" | "info" | "warn" | "error";
    direction: "in" | "out" | "internal";
    source: string;
    path: string;
    method: string;
    statusCode: number | null;
    correlationId: string;
    traceId: string;
    actorEmail: string | null;
    message: string;
    payload?: unknown;
  }>;
}

interface LoggingSettings {
  retentionDays: number;
  exportRetentionDays: number;
  purgeIntervalMinutes: number;
  purgeEnabled: boolean;
  redactionEnabled: boolean;
}

interface RetentionPreview {
  retentionDays: number;
  exportRetentionDays: number;
  appLogsOlderThanRetention: number;
  exportEventsOlderThanRetention: number;
  evaluatedAt: string;
}

interface SavedLogView {
  id: string;
  name: string;
  filters: Record<string, string>;
}

interface LogExportEvent {
  id: string;
  format: "csv" | "json";
  rowCount: number;
  createdAt: string;
}

type TimeRange = "24h" | "7d" | "30d";
type StatusFilter = "all" | "success" | "error";
type LevelFilter = "all" | "debug" | "info" | "warn" | "error";
type SourceFilter = "all" | "api" | "ui";

interface UnifiedLogRow {
  id: string;
  timestamp: string;
  source: string;
  direction: string;
  level: string;
  event: string;
  actor: string;
  statusCode: number | null;
  correlationId?: string;
  traceId?: string;
  payload?: unknown;
}

interface LogFilterSnapshot {
  timeRange: TimeRange;
  sourceFilter: SourceFilter;
  statusFilter: StatusFilter;
  levelFilter: LevelFilter;
  methodFilter: string;
  pathFilter: string;
  actorFilter: string;
  textQuery: string;
  correlationFilter: string;
  traceFilter: string;
}

const rangeStartIso = (range: TimeRange): string => {
  const now = Date.now();
  const ms =
    range === "24h" ? 24 * 60 * 60 * 1000 : range === "7d" ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
  return new Date(now - ms).toISOString();
};

export const LogsPage = () => {
  const { logs, clearLogs } = useLogStore();
  const { data: canUpdateLoggingSettings } = useCan({ resource: "logs.settings", action: "update" });
  const { data: canListGlobalExports } = useCan({ resource: "logs.exports", action: "list" });
  const [apiLogs, setApiLogs] = useState<UnifiedLogRow[]>([]);
  const [loggingSettings, setLoggingSettings] = useState<LoggingSettings | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<LoggingSettings | null>(null);
  const [settingsError, setSettingsError] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [retentionPreview, setRetentionPreview] = useState<RetentionPreview | null>(null);
  const [retentionPreviewLoading, setRetentionPreviewLoading] = useState(false);
  const [savedViews, setSavedViews] = useState<SavedLogView[]>([]);
  const [newSavedViewName, setNewSavedViewName] = useState("");
  const [savedViewError, setSavedViewError] = useState("");
  const [savingView, setSavingView] = useState(false);
  const [selectedSavedViewId, setSelectedSavedViewId] = useState("");
  const [exportingFormat, setExportingFormat] = useState<"" | "csv" | "json">("");
  const [exportHistory, setExportHistory] = useState<LogExportEvent[]>([]);
  const [globalExportHistory, setGlobalExportHistory] = useState<
    Array<LogExportEvent & { ownerEmail: string | null; ownerUserId: string }>
  >([]);
  const [globalExportOwnerFilter, setGlobalExportOwnerFilter] = useState("");
  const [globalExportFormatFilter, setGlobalExportFormatFilter] = useState<"all" | "csv" | "json">("all");
  const [exportHistoryPage, setExportHistoryPage] = useState(1);
  const [globalExportHistoryPage, setGlobalExportHistoryPage] = useState(1);
  const [timeRange, setTimeRange] = useState<TimeRange>("24h");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("all");
  const [methodFilter, setMethodFilter] = useState("");
  const [pathFilter, setPathFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [textQuery, setTextQuery] = useState("");
  const [correlationFilter, setCorrelationFilter] = useState("");
  const [traceFilter, setTraceFilter] = useState("");
  const [drilldownTarget, setDrilldownTarget] = useState<LogDrilldownTarget | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const buildApiQueryParams = (limit: number): URLSearchParams => {
    const query = new URLSearchParams();
    query.set("limit", String(limit));
    query.set("from", rangeStartIso(timeRange));
    if (statusFilter === "error") {
      query.set("statusMin", "400");
    } else if (statusFilter === "success") {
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
        const json = (await response.json()) as ApiLogsResponse;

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
      } catch {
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
        const payload = (await response.json()) as { data?: LoggingSettings };
        if (!active || !payload.data) {
          return;
        }
        setLoggingSettings(payload.data);
        setSettingsDraft(payload.data);
      } catch {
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
          const payload = (await response.json()) as { data?: RetentionPreview };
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
      const payload = (await response.json()) as { data?: SavedLogView[] };
      setSavedViews(Array.isArray(payload.data) ? payload.data : []);
    } catch {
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
      const payload = (await response.json()) as { data?: LogExportEvent[] };
      setExportHistory(Array.isArray(payload.data) ? payload.data : []);
    } catch {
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
      const payload = (await response.json()) as {
        data?: Array<LogExportEvent & { ownerEmail: string | null; ownerUserId: string }>;
      };
      setGlobalExportHistory(Array.isArray(payload.data) ? payload.data : []);
    } catch {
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

  const snapshotFilters = (): LogFilterSnapshot => ({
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

  const applyFilterSnapshot = (filters: Record<string, string>) => {
    if (filters.timeRange === "24h" || filters.timeRange === "7d" || filters.timeRange === "30d") {
      setTimeRange(filters.timeRange);
    }
    if (filters.sourceFilter === "all" || filters.sourceFilter === "api" || filters.sourceFilter === "ui") {
      setSourceFilter(filters.sourceFilter);
    }
    if (filters.statusFilter === "all" || filters.statusFilter === "success" || filters.statusFilter === "error") {
      setStatusFilter(filters.statusFilter);
    }
    if (
      filters.levelFilter === "all" ||
      filters.levelFilter === "debug" ||
      filters.levelFilter === "info" ||
      filters.levelFilter === "warn" ||
      filters.levelFilter === "error"
    ) {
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
    } catch {
      setSavedViewError("Unable to save view.");
    } finally {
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
      const response = await apiFetch(
        `${API_URL}/plugin/logging/saved-views/${encodeURIComponent(selectedSavedViewId)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const errorText = await response.text();
        setSavedViewError(errorText || "Unable to delete view.");
        return;
      }
      setSelectedSavedViewId("");
      await loadSavedViews();
    } catch {
      setSavedViewError("Unable to delete view.");
    } finally {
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
      const payload = (await response.json()) as { data?: LoggingSettings };
      if (payload.data) {
        setLoggingSettings(payload.data);
        setSettingsDraft(payload.data);
      }
    } catch {
      setSettingsError("Unable to save logging settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const exportApiLogs = async (format: "csv" | "json") => {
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
    } finally {
      setExportingFormat("");
    }
  };

  const uiRows = useMemo<UnifiedLogRow[]>(() => {
    const fromMs = Date.parse(rangeStartIso(timeRange));
    return logs
      .filter((log) => Date.parse(log.timestamp) >= fromMs)
      .map((log: AppLogEvent) => ({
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

  const drilldownRows = useMemo(
    () => buildLogDrilldownRows(allLoadedLogs, drilldownTarget),
    [allLoadedLogs, drilldownTarget],
  );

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
  const pagedExportHistory = exportHistory.slice(
    exportHistoryPageStart,
    exportHistoryPageStart + exportHistoryPageSize,
  );

  const globalExportHistoryPageSize = 10;
  const globalExportHistoryTotalPages = Math.max(1, Math.ceil(globalExportHistory.length / globalExportHistoryPageSize));
  const safeGlobalExportHistoryPage = Math.min(
    Math.max(globalExportHistoryPage, 1),
    globalExportHistoryTotalPages,
  );
  const globalExportHistoryPageStart = (safeGlobalExportHistoryPage - 1) * globalExportHistoryPageSize;
  const pagedGlobalExportHistory = globalExportHistory.slice(
    globalExportHistoryPageStart,
    globalExportHistoryPageStart + globalExportHistoryPageSize,
  );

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

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Logging Center"
        subtitle="Comprehensive frontend + backend logs with filterable operational context."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void exportApiLogs("csv")}
              disabled={exportingFormat !== ""}
              className="rounded-2xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {exportingFormat === "csv" ? "Exporting..." : "Export CSV"}
            </button>
            <button
              type="button"
              onClick={() => void exportApiLogs("json")}
              disabled={exportingFormat !== ""}
              className="rounded-2xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {exportingFormat === "json" ? "Exporting..." : "Export JSON"}
            </button>
            <button
              type="button"
              onClick={clearLogs}
              className="rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float"
            >
              Clear Frontend Logs
            </button>
          </div>
        }
      />

      <SurfaceCard className="p-4 md:p-6">
        <div className="mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              Export History
            </h3>
            <button
              type="button"
              onClick={() => void loadExportHistory()}
              className="rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
            >
              Refresh
            </button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <TablePagination
              className="mb-2 text-xs text-ink-500 dark:text-slate-400"
              totalItems={exportHistory.length}
              page={safeExportHistoryPage}
              pageSize={exportHistoryPageSize}
              onPageChange={setExportHistoryPage}
            />
            <table className="min-w-full text-left text-xs">
              <thead className="text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-2 py-1">Time</th>
                  <th className="px-2 py-1">Format</th>
                  <th className="px-2 py-1">Rows</th>
                </tr>
              </thead>
              <tbody>
                {exportHistory.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-2 py-2 text-ink-500 dark:text-slate-400">
                      No exports yet.
                    </td>
                  </tr>
                ) : null}
                {pagedExportHistory.map((entry) => (
                  <tr key={entry.id} className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{entry.format}</td>
                    <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{entry.rowCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {canListGlobalExports?.can ? (
          <div className="mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Global Export History
              </h3>
              <button
                type="button"
                onClick={() => void loadGlobalExportHistory()}
                className="rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
              >
                Refresh
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px]">
              <input
                value={globalExportOwnerFilter}
                onChange={(event) => setGlobalExportOwnerFilter(event.target.value)}
                placeholder="Filter owner (email/user id)"
                className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={globalExportFormatFilter}
                onChange={(event) => setGlobalExportFormatFilter(event.target.value as "all" | "csv" | "json")}
                className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="all">all formats</option>
                <option value="csv">csv</option>
                <option value="json">json</option>
              </select>
            </div>
            <div className="mt-3 overflow-x-auto">
              <TablePagination
                className="mb-2 text-xs text-ink-500 dark:text-slate-400"
                totalItems={globalExportHistory.length}
                page={safeGlobalExportHistoryPage}
                pageSize={globalExportHistoryPageSize}
                onPageChange={setGlobalExportHistoryPage}
              />
              <table className="min-w-full text-left text-xs">
                <thead className="text-ink-500 dark:text-slate-400">
                  <tr>
                    <th className="px-2 py-1">Time</th>
                    <th className="px-2 py-1">Owner</th>
                    <th className="px-2 py-1">Format</th>
                    <th className="px-2 py-1">Rows</th>
                  </tr>
                </thead>
                <tbody>
                  {globalExportHistory.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-2 py-2 text-ink-500 dark:text-slate-400">
                        No global export events found.
                      </td>
                    </tr>
                  ) : null}
                  {pagedGlobalExportHistory.map((entry) => (
                    <tr key={entry.id} className="border-t border-surface-200 dark:border-slate-800">
                      <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                      <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">
                        {entry.ownerEmail ?? entry.ownerUserId}
                      </td>
                      <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{entry.format}</td>
                      <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{entry.rowCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Saved Views
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_auto]">
            <select
              value={selectedSavedViewId}
              onChange={(event) => {
                const nextId = event.target.value;
                setSelectedSavedViewId(nextId);
                const view = savedViews.find((item) => item.id === nextId);
                if (view) {
                  applyFilterSnapshot(view.filters);
                }
              }}
              className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Select saved view</option>
              {savedViews.map((view) => (
                <option key={view.id} value={view.id}>
                  {view.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void removeSavedView()}
              disabled={!selectedSavedViewId || savingView}
              className="rounded-xl border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => void loadSavedViews()}
              className="rounded-xl border border-surface-300 px-3 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
            >
              Refresh
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]">
            <input
              value={newSavedViewName}
              onChange={(event) => setNewSavedViewName(event.target.value)}
              placeholder="New saved view name"
              className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={() => void createSavedView()}
              disabled={savingView}
              className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {savingView ? "Saving..." : "Save Current Filters"}
            </button>
          </div>
          {savedViewError ? <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">{savedViewError}</p> : null}
        </div>

        <div className="mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              Log Settings
            </h3>
            {canUpdateLoggingSettings?.can ? (
              <button
                type="button"
                onClick={() => void saveSettings()}
                disabled={!settingsDraft || savingSettings}
                className="rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingSettings ? "Saving..." : "Save"}
              </button>
            ) : null}
          </div>
          {settingsDraft ? (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-5">
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Retention (days)
                <input
                  type="number"
                  min={1}
                  value={settingsDraft.retentionDays}
                  disabled={!canUpdateLoggingSettings?.can}
                  onChange={(event) =>
                    setSettingsDraft((prev) =>
                      prev ? { ...prev, retentionDays: Number(event.target.value) || 1 } : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Export Retention (days)
                <input
                  type="number"
                  min={1}
                  value={settingsDraft.exportRetentionDays}
                  disabled={!canUpdateLoggingSettings?.can}
                  onChange={(event) =>
                    setSettingsDraft((prev) =>
                      prev ? { ...prev, exportRetentionDays: Number(event.target.value) || 1 } : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Purge Interval (min)
                <input
                  type="number"
                  min={1}
                  value={settingsDraft.purgeIntervalMinutes}
                  disabled={!canUpdateLoggingSettings?.can}
                  onChange={(event) =>
                    setSettingsDraft((prev) =>
                      prev ? { ...prev, purgeIntervalMinutes: Number(event.target.value) || 1 } : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="inline-flex items-center gap-2 rounded-xl border border-surface-200 px-3 py-2 text-sm text-ink-700 dark:border-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={settingsDraft.purgeEnabled}
                  disabled={!canUpdateLoggingSettings?.can}
                  onChange={(event) =>
                    setSettingsDraft((prev) =>
                      prev ? { ...prev, purgeEnabled: event.target.checked } : prev,
                    )
                  }
                />
                Purge Enabled
              </label>
              <label className="inline-flex items-center gap-2 rounded-xl border border-surface-200 px-3 py-2 text-sm text-ink-700 dark:border-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={settingsDraft.redactionEnabled}
                  disabled={!canUpdateLoggingSettings?.can}
                  onChange={(event) =>
                    setSettingsDraft((prev) =>
                      prev ? { ...prev, redactionEnabled: event.target.checked } : prev,
                    )
                  }
                />
                Redaction Enabled
              </label>
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-500 dark:text-slate-400">Loading log settings...</p>
          )}
          {!canUpdateLoggingSettings?.can ? (
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Read-only: missing permission `logs.settings:update`.
            </p>
          ) : null}
          {settingsError ? <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">{settingsError}</p> : null}
          {canUpdateLoggingSettings?.can ? (
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              {retentionPreviewLoading
                ? "Calculating retention impact..."
                : retentionPreview
                  ? `Estimated purge now: ${retentionPreview.appLogsOlderThanRetention} logs + ${retentionPreview.exportEventsOlderThanRetention} export events.`
                  : "Retention impact preview unavailable."}
            </p>
          ) : null}
          {loggingSettings ? (
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Active retention: logs {loggingSettings.retentionDays}d, exports {loggingSettings.exportRetentionDays}d, purge every{" "}
              {loggingSettings.purgeIntervalMinutes}m.
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Range
            <select
              value={timeRange}
              onChange={(event) => setTimeRange(event.target.value as TimeRange)}
              className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="24h">24h</option>
              <option value="7d">7d</option>
              <option value="30d">30d</option>
            </select>
          </label>
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Source
            <select
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
              className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">all</option>
              <option value="api">api</option>
              <option value="ui">ui</option>
            </select>
          </label>
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">all</option>
              <option value="success">success</option>
              <option value="error">error/warn</option>
            </select>
          </label>
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Level
            <select
              value={levelFilter}
              onChange={(event) => setLevelFilter(event.target.value as LevelFilter)}
              className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">all</option>
              <option value="debug">debug</option>
              <option value="info">info</option>
              <option value="warn">warn</option>
              <option value="error">error</option>
            </select>
          </label>
          <input
            value={methodFilter}
            onChange={(event) => setMethodFilter(event.target.value)}
            placeholder="Method (GET/POST)"
            className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={pathFilter}
            onChange={(event) => setPathFilter(event.target.value)}
            placeholder="Path contains"
            className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={actorFilter}
            onChange={(event) => setActorFilter(event.target.value)}
            placeholder="Actor email/user"
            className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={textQuery}
            onChange={(event) => setTextQuery(event.target.value)}
            placeholder="Search text"
            className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={correlationFilter}
            onChange={(event) => setCorrelationFilter(event.target.value)}
            placeholder="Correlation ID"
            className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={traceFilter}
            onChange={(event) => setTraceFilter(event.target.value)}
            placeholder="Trace ID"
            className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div className="overflow-x-auto">
          {drilldownTarget ? (
            <div className="mb-4 rounded-2xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/30">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                  {drilldownTarget.kind === "correlation" ? "Correlation Drilldown" : "Trace Drilldown"}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (drilldownTarget.kind === "correlation") {
                        setCorrelationFilter(drilldownTarget.value);
                      } else {
                        setTraceFilter(drilldownTarget.value);
                      }
                    }}
                    className="rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    Apply as Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrilldownTarget(null)}
                    className="rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    Close
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
                {drilldownTarget.kind}: <span className="font-semibold">{drilldownTarget.value}</span> ·{" "}
                {drilldownRows.length} related entries
              </p>
              <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-surface-200 dark:border-slate-700">
                <table className="min-w-full text-left text-xs">
                  <thead className="text-ink-500 dark:text-slate-400">
                    <tr>
                      <th className="px-2 py-1">Time</th>
                      <th className="px-2 py-1">Direction</th>
                      <th className="px-2 py-1">Source</th>
                      <th className="px-2 py-1">Event</th>
                      <th className="px-2 py-1">HTTP</th>
                      <th className="px-2 py-1">Payload</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drilldownRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-2 py-2 text-ink-500 dark:text-slate-400">
                          No related entries found in current in-memory log window.
                        </td>
                      </tr>
                    ) : null}
                    {drilldownRows.map((log) => (
                      <tr key={`drill-${log.id}`} className="border-t border-surface-200 dark:border-slate-800">
                        <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{log.direction}</td>
                        <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{log.source}</td>
                        <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{log.event}</td>
                        <td className="px-2 py-1.5 text-ink-700 dark:text-slate-200">{log.statusCode ?? "-"}</td>
                        <td className="px-2 py-1.5">
                          <pre className="max-w-[420px] overflow-auto rounded-xl bg-white/60 p-2 text-xs text-ink-700 dark:bg-slate-950/50 dark:text-slate-200">
                            {log.payload ? JSON.stringify(log.payload, null, 2) : "-"}
                          </pre>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <TablePagination
              className="text-xs text-ink-500 dark:text-slate-400"
              totalItems={combinedLogs.length}
              page={safePage}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
            <div className="flex items-center gap-2">
              <label className="text-xs text-ink-500 dark:text-slate-400">
                Per page
                <select
                  value={pageSize}
                  onChange={(event) => setPageSize(Number(event.target.value))}
                  className="ml-2 rounded-md border border-surface-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>
            </div>
          </div>
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Level</th>
                <th className="px-3 py-2">Direction</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Event</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">HTTP</th>
                <th className="px-3 py-2">Correlation</th>
                <th className="px-3 py-2">Trace</th>
                <th className="px-3 py-2">Payload</th>
              </tr>
            </thead>
            <tbody>
              {combinedLogs.length === 0 ? (
                <tr className="border-t border-surface-200 align-top dark:border-slate-800">
                  <td className="px-3 py-4 text-ink-500 dark:text-slate-400" colSpan={10}>
                    No logs found for current filters.
                  </td>
                </tr>
              ) : null}
              {pagedLogs.map((log) => (
                <tr key={log.id} className="border-t border-surface-200 align-top dark:border-slate-800">
                  <td className="px-3 py-3 whitespace-nowrap text-ink-700 dark:text-slate-200">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="px-3 py-3 text-ink-700 dark:text-slate-200">{log.level}</td>
                  <td className="px-3 py-3 text-ink-700 dark:text-slate-200">{log.direction}</td>
                  <td className="px-3 py-3 text-ink-700 dark:text-slate-200">{log.source}</td>
                  <td className="px-3 py-3 font-semibold text-ink-900 dark:text-white">{log.event}</td>
                  <td className="px-3 py-3 text-ink-700 dark:text-slate-200">{log.actor}</td>
                  <td className="px-3 py-3 text-ink-700 dark:text-slate-200">{log.statusCode ?? "-"}</td>
                  <td className="px-3 py-3 text-ink-700 dark:text-slate-200">
                    {log.correlationId ? (
                      <button
                        type="button"
                        onClick={() =>
                          setDrilldownTarget({ kind: "correlation", value: log.correlationId ?? "" })
                        }
                        className="rounded-md border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 hover:bg-surface-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {log.correlationId}
                      </button>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="px-3 py-3 text-ink-700 dark:text-slate-200">
                    {log.traceId ? (
                      <button
                        type="button"
                        onClick={() => setDrilldownTarget({ kind: "trace", value: log.traceId ?? "" })}
                        className="rounded-md border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 hover:bg-surface-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {log.traceId}
                      </button>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <pre className="max-w-[420px] overflow-auto rounded-xl bg-white/60 p-2 text-xs text-ink-700 dark:bg-slate-950/50 dark:text-slate-200">
                      {log.payload ? JSON.stringify(log.payload, null, 2) : "-"}
                    </pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
};
