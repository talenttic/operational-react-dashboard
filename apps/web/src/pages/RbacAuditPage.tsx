import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { TablePagination } from "../components/TablePagination";

interface RbacAuditEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  payload: unknown;
  sourceIp: string;
}

const inputClass =
  "w-full rounded-xl border-surface-200 bg-white text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
const buttonClass =
  "rounded-2xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const readError = async (response: Response): Promise<string> => {
  const fallback = `${response.status} ${response.statusText}`.trim();
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  return body.error ?? fallback;
};

export const RbacAuditPage = () => {
  const [entries, setEntries] = useState<RbacAuditEntry[]>([]);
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

    const payload = (await response.json()) as { data?: RbacAuditEntry[] };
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
    const counts = new Map<string, number>();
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

  return (
    <div className="space-y-8">
      <SectionHeader
        title="RBAC Audit Log"
        subtitle="Review who changed roles, permissions, assignments, and file grants."
      />

      <div className="flex flex-wrap gap-2">
        <Link to="/admin/rbac" className={buttonClass}>
          RBAC workspace
        </Link>
        <button type="button" className={buttonClass} onClick={() => void loadAudit()} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <SurfaceCard className="space-y-4 p-5">
        <h2 className="text-lg font-bold text-ink-900 dark:text-white">Filters</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <input
            className={inputClass}
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value)}
            placeholder="Action (e.g. rbac.role.update)"
          />
          <input
            className={inputClass}
            value={actorFilter}
            onChange={(event) => setActorFilter(event.target.value)}
            placeholder="Actor email or user id"
          />
          <input
            className={inputClass}
            value={entityFilter}
            onChange={(event) => setEntityFilter(event.target.value)}
            placeholder="Entity type or id"
          />
          <input
            className={inputClass}
            type="datetime-local"
            value={fromDateTime}
            onChange={(event) => setFromDateTime(event.target.value)}
            placeholder="From"
          />
          <input
            className={inputClass}
            type="datetime-local"
            value={toDateTime}
            onChange={(event) => setToDateTime(event.target.value)}
            placeholder="To"
          />
          <input
            className={inputClass}
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
            placeholder="Limit (max 500)"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={buttonClass} onClick={clearFilters}>
            Clear filters
          </button>
          <p className="text-xs text-ink-500 dark:text-slate-400">
            Showing {filteredEntries.length} of {entries.length} entries
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActionFilter("")}
            className={[
              "rounded-full px-3 py-1 text-xs font-semibold transition",
              !actionFilter
                ? "bg-brand-500 text-white"
                : "border border-surface-200 bg-white text-ink-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
            ].join(" ")}
          >
            All actions
          </button>
          {actionChipItems.map((item) => (
            <button
              key={item.action}
              type="button"
              onClick={() => setActionFilter(item.action)}
              className={[
                "rounded-full px-3 py-1 text-xs font-semibold transition",
                actionFilter === item.action
                  ? "bg-brand-500 text-white"
                  : "border border-surface-200 bg-white text-ink-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              ].join(" ")}
              title={`Filter action: ${item.action}`}
            >
              {item.action} ({item.count})
            </button>
          ))}
        </div>
      </SurfaceCard>

      {error ? (
        <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </SurfaceCard>
      ) : null}
      {message ? (
        <SurfaceCard className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
          {message}
        </SurfaceCard>
      ) : null}

      <SurfaceCard className="space-y-4 p-5">
        <h2 className="text-lg font-bold text-ink-900 dark:text-white">Entries</h2>
        <TablePagination
          totalItems={filteredEntries.length}
          page={safeEntriesPage}
          pageSize={entriesPageSize}
          onPageChange={setEntriesPage}
        />
        <div className="max-h-[560px] overflow-y-auto rounded-xl border border-surface-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/30">
          <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
            <thead className="sticky top-0 bg-surface-100 text-xs uppercase tracking-wide text-ink-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Entity</th>
                <th className="px-3 py-2">IP</th>
              </tr>
            </thead>
            <tbody>
              {pagedEntries.map((entry) => (
                <tr key={entry.id} className="border-t border-surface-200 dark:border-slate-800">
                  <td className="px-3 py-2 whitespace-nowrap">{new Date(entry.timestamp).toLocaleString()}</td>
                  <td className="px-3 py-2">
                    <p>{entry.actorEmail}</p>
                    <p className="text-xs text-ink-500 dark:text-slate-400">
                      {entry.actorUserId} ({entry.actorRole})
                    </p>
                  </td>
                  <td className="px-3 py-2">{entry.action}</td>
                  <td className="px-3 py-2">
                    <p>{entry.entityType}</p>
                    <p className="text-xs text-ink-500 dark:text-slate-400">{entry.entityId}</p>
                  </td>
                  <td className="px-3 py-2">{entry.sourceIp || "-"}</td>
                </tr>
              ))}
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-ink-500 dark:text-slate-400">
                    No audit entries match the current filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
};
