import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";

type ComplianceEvent = {
  id: string;
  timestamp: string;
  domain: "auth" | "admin" | "rbac" | "plugin" | "system";
  action: string;
  status: "success" | "failure";
  actor: string | null;
  source: string;
  detail: string;
};

type ComplianceControl = {
  id: string;
  name: string;
  status: "healthy" | "warning";
  detail: string;
  lastCheckedAt: string;
};

export const ComplianceCenterPage = () => {
  const [events, setEvents] = useState<ComplianceEvent[]>([]);
  const [controls, setControls] = useState<ComplianceControl[]>([]);
  const [domainFilter, setDomainFilter] = useState("");
  const [queryFilter, setQueryFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exportResult, setExportResult] = useState("");
  const [eventsPage, setEventsPage] = useState(1);
  const eventsPageSize = 20;

  const secondaryButtonClass =
    "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "120" });
      if (domainFilter) {
        params.set("domain", domainFilter);
      }
      if (queryFilter) {
        params.set("query", queryFilter);
      }

      const [eventsResponse, controlsResponse] = await Promise.all([
        apiFetch(`${API_URL}/plugin/compliance/events?${params.toString()}`),
        apiFetch(`${API_URL}/plugin/compliance/controls?limit=20`),
      ]);

      if (!eventsResponse.ok) {
        throw new Error(`Failed to load compliance events (${eventsResponse.status})`);
      }
      if (!controlsResponse.ok) {
        throw new Error(`Failed to load compliance controls (${controlsResponse.status})`);
      }

      const eventsJson = (await eventsResponse.json()) as { data?: { items?: ComplianceEvent[] } };
      const controlsJson = (await controlsResponse.json()) as { data?: { items?: ComplianceControl[] } };
      setEvents(eventsJson.data?.items ?? []);
      setControls(controlsJson.data?.items ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load compliance data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    void loadAll();
  }, [domainFilter, queryFilter]);

  useEffect(() => {
    setEventsPage(1);
  }, [domainFilter, queryFilter, events.length]);

  const eventsTotalPages = Math.max(1, Math.ceil(events.length / eventsPageSize));
  const safeEventsPage = Math.min(Math.max(eventsPage, 1), eventsTotalPages);
  const eventsStart = (safeEventsPage - 1) * eventsPageSize;
  const pagedEvents = useMemo(
    () => events.slice(eventsStart, eventsStart + eventsPageSize),
    [events, eventsStart, eventsPageSize],
  );

  useEffect(() => {
    if (eventsPage !== safeEventsPage) {
      setEventsPage(safeEventsPage);
    }
  }, [eventsPage, safeEventsPage]);

  const exportReport = async (format: "json" | "csv") => {
    setExportResult("");
    const response = await apiFetch(`${API_URL}/plugin/compliance/reports/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        format,
        filters: {
          domain: domainFilter,
          query: queryFilter,
        },
        rowCount: events.length,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to export report (${response.status})`);
    }
    const json = (await response.json()) as { data?: { id?: string; fileRef?: string } };
    setExportResult(`Created ${json.data?.id ?? "report"} -> ${json.data?.fileRef ?? "n/a"}`);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Audit & Compliance Center"
        subtitle="Unified audit explorer with controls status and export metadata."
      />

      {error ? (
        <SurfaceCard>
          <p className="text-sm text-rose-500">{error}</p>
        </SurfaceCard>
      ) : null}

      <SurfaceCard>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <label className="text-sm text-ink-700 dark:text-slate-200">
            Domain
            <select
              value={domainFilter}
              onChange={(event) => setDomainFilter(event.target.value)}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">all</option>
              <option value="auth">auth</option>
              <option value="admin">admin</option>
              <option value="rbac">rbac</option>
              <option value="plugin">plugin</option>
              <option value="system">system</option>
            </select>
          </label>
          <label className="text-sm text-ink-700 dark:text-slate-200 md:col-span-2">
            Query
            <input
              value={queryFilter}
              onChange={(event) => setQueryFilter(event.target.value)}
              placeholder="action, detail, source"
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className={secondaryButtonClass}
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>
      </SurfaceCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SurfaceCard>
          <h3 className="text-base font-semibold text-ink-900 dark:text-white">Controls</h3>
          <div className="mt-3 space-y-2">
            {controls.map((control) => (
              <div key={control.id} className="rounded-lg border border-ink-100 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink-900 dark:text-white">{control.name}</p>
                  <span
                    className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                      control.status === "healthy"
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                    }`}
                  >
                    {control.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">{control.detail}</p>
              </div>
            ))}
            {!controls.length ? (
              <p className="text-sm text-ink-600 dark:text-slate-300">No controls found.</p>
            ) : null}
          </div>
        </SurfaceCard>

        <SurfaceCard>
          <h3 className="text-base font-semibold text-ink-900 dark:text-white">Export</h3>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Export creates metadata records that reference generated files.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void exportReport("json").catch((exportError) => {
                  setError(exportError instanceof Error ? exportError.message : "Failed to export report");
                })
              }
              className={secondaryButtonClass}
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() =>
                void exportReport("csv").catch((exportError) => {
                  setError(exportError instanceof Error ? exportError.message : "Failed to export report");
                })
              }
              className={secondaryButtonClass}
            >
              Export CSV
            </button>
          </div>
          {exportResult ? <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-300">{exportResult}</p> : null}
        </SurfaceCard>
      </div>

      <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Events</h3>
        <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
          Route: <code>/plugins/compliance</code>
        </p>
        <div className="mt-3 overflow-x-auto">
          <TablePagination
            className="mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
            totalItems={events.length}
            page={safeEventsPage}
            pageSize={eventsPageSize}
            onPageChange={setEventsPage}
          />
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <tr>
                <th className="px-2 py-2">Timestamp</th>
                <th className="px-2 py-2">Domain</th>
                <th className="px-2 py-2">Action</th>
                <th className="px-2 py-2">Actor</th>
                <th className="px-2 py-2">Status</th>
                <th className="px-2 py-2">Source</th>
              </tr>
            </thead>
            <tbody>
              {pagedEvents.map((event) => (
                <tr key={event.id} className="border-t border-ink-100 dark:border-slate-800">
                  <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{event.timestamp}</td>
                  <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{event.domain}</td>
                  <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{event.action}</td>
                  <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{event.actor ?? "n/a"}</td>
                  <td className="px-2 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                        event.status === "success"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                      }`}
                    >
                      {event.status}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{event.source}</td>
                </tr>
              ))}
              {!events.length ? (
                <tr>
                  <td className="px-2 py-4 text-sm text-ink-600 dark:text-slate-300" colSpan={6}>
                    No events matched this filter.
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
