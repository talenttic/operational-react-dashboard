import { useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { Link } from "react-router-dom";
import { apiFetch } from "../auth/apiFetch";
import { getSession } from "../auth/session";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { TablePagination } from "../components/TablePagination";

interface DashboardPluginSummary {
  id: string;
  name: string;
  description: string;
  route: {
    path: string;
  };
  resource?: {
    name: string;
  };
}

interface DashboardPageProps {
  activePlugins: DashboardPluginSummary[];
}

interface LogEntry {
  id: string;
  timestamp: string;
  direction: "in" | "out";
  path: string;
  method: string;
  statusCode?: number;
}

interface ActivityAuditEntry {
  id: string;
  timestamp: string;
  category: "auth" | "admin";
  action: string;
  status: "success" | "failure";
  actorEmail: string | null;
}

interface AutomationJob {
  id: string;
  name: string;
  enabled: boolean;
  lastStatus: "idle" | "success" | "failed";
}

interface WebhookDelivery {
  id: string;
  status: "pending" | "retrying" | "success" | "failed";
  createdAt: string;
}

interface SessionEntry {
  id: string;
  revokedAt: string | null;
}

type DashboardRange = "24h" | "7d" | "30d";
type DashboardViewMode = "operations" | "security" | "delivery";

const formatActivityAction = (action: string): string => {
  if (action === "discovery.guardrail.override") {
    return "Discovery guardrail override set";
  }
  if (action === "discovery.guardrail.override_cleared") {
    return "Discovery guardrail override cleared";
  }
  return action;
};

const rangeStartIso = (range: DashboardRange): string => {
  const now = Date.now();
  const ms =
    range === "24h" ? 24 * 60 * 60 * 1000 : range === "7d" ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
  return new Date(now - ms).toISOString();
};

export const DashboardPage = ({ activePlugins }: DashboardPageProps) => {
  const { data: canLogs } = useCan({ resource: "logs", action: "list" });
  const { data: canAuditActivity } = useCan({ resource: "audit.activity", action: "list" });
  const { data: canWorkflows } = useCan({ resource: "workflows", action: "list" });
  const { data: canWebhooks } = useCan({ resource: "webhooks", action: "list" });
  const { data: canSessions } = useCan({ resource: "auth.sessions", action: "list" });
  const { data: canSettings } = useCan({ resource: "settings", action: "list" });
  const { data: canAdmin } = useCan({ resource: "admin", action: "list" });
  const { data: canRbac } = useCan({ resource: "rbac.roles", action: "list" });

  const [activity, setActivity] = useState<ActivityAuditEntry[]>([]);
  const [recentLogs, setRecentLogs] = useState<LogEntry[]>([]);
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [sessions, setSessions] = useState<SessionEntry[]>([]);
  const [activityPage, setActivityPage] = useState(1);
  const [modulesPage, setModulesPage] = useState(1);
  const [timeRange, setTimeRange] = useState<DashboardRange>("7d");
  const session = getSession();
  const viewStorageKey = `dashboard_view_mode_${session?.user.role ?? "user"}`;
  const [viewMode, setViewMode] = useState<DashboardViewMode>(() => {
    try {
      const value = window.localStorage.getItem(viewStorageKey);
      if (value === "operations" || value === "security" || value === "delivery") {
        return value;
      }
    } catch {
      // Ignore storage failures.
    }
    return "operations";
  });
  const fromIso = useMemo(() => rangeStartIso(timeRange), [timeRange]);
  const fromMs = useMemo(() => Date.parse(fromIso), [fromIso]);

  useEffect(() => {
    try {
      window.localStorage.setItem(viewStorageKey, viewMode);
    } catch {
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
          const json = (await response.json()) as { data?: LogEntry[] };
          const logs = Array.isArray(json.data) ? json.data : [];
          setRecentLogs(
            logs.filter((entry) => Date.parse(entry.timestamp) >= fromMs).slice(0, 10),
          );
        })
        .catch(() => setRecentLogs([]));
    } else {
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
          const json = (await response.json()) as { data?: ActivityAuditEntry[] };
          setActivity(Array.isArray(json.data) ? json.data : []);
        })
        .catch(() => setActivity([]));
    } else {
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
          const json = (await response.json()) as { data?: AutomationJob[] };
          setJobs(Array.isArray(json.data) ? json.data : []);
        })
        .catch(() => setJobs([]));
    } else {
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
          const json = (await response.json()) as { data?: WebhookDelivery[] };
          const rows = Array.isArray(json.data) ? json.data : [];
          setDeliveries(rows.filter((delivery) => Date.parse(delivery.createdAt) >= fromMs));
        })
        .catch(() => setDeliveries([]));
    } else {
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
          const json = (await response.json()) as { data?: SessionEntry[] };
          setSessions(Array.isArray(json.data) ? json.data : []);
        })
        .catch(() => setSessions([]));
    } else {
      setSessions([]);
    }
  }, [canSessions?.can]);

  const quickLinks = useMemo(
    () =>
      [
        canSettings?.can ? { label: "Settings", path: "/settings" } : null,
        canAdmin?.can ? { label: "Admin", path: "/admin" } : null,
        canRbac?.can ? { label: "RBAC", path: "/admin/rbac" } : null,
        canLogs?.can ? { label: "Logs", path: "/logs" } : null,
        canAuditActivity?.can ? { label: "Activity Audit", path: "/settings/rbac/audit" } : null,
        canWebhooks?.can ? { label: "Webhooks", path: "/plugins/webhooks" } : null,
      ].filter((item): item is { label: string; path: string } => Boolean(item)),
    [canAdmin?.can, canAuditActivity?.can, canLogs?.can, canRbac?.can, canSettings?.can, canWebhooks?.can],
  );

  const failedAutomations = useMemo(
    () => jobs.filter((job) => job.enabled && job.lastStatus === "failed").length,
    [jobs],
  );
  const webhookFailures = useMemo(
    () => deliveries.filter((delivery) => delivery.status === "failed" || delivery.status === "retrying").length,
    [deliveries],
  );
  const securityFailures = useMemo(
    () => activity.filter((entry) => entry.status === "failure").length,
    [activity],
  );
  const activeSessions = useMemo(
    () => sessions.filter((session) => session.revokedAt === null).length,
    [sessions],
  );
  const attentionItems = useMemo(() => {
    const items: Array<{ label: string; value: number; path: string }> = [];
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

  const rangeLabel = useMemo(
    () => (timeRange === "24h" ? "Last 24h" : timeRange === "7d" ? "Last 7d" : "Last 30d"),
    [timeRange],
  );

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

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Operations Home"
        subtitle={`Enterprise operations cockpit focused on risk, workload, and actions (${rangeLabel}).`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-surface-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
              {(["24h", "7d", "30d"] as DashboardRange[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setTimeRange(range)}
                  className={[
                    "rounded-lg px-2.5 py-1 text-xs font-semibold",
                    timeRange === range
                      ? "bg-brand-500 text-white"
                      : "text-ink-600 hover:text-ink-900 dark:text-slate-300 dark:hover:text-white",
                  ].join(" ")}
                >
                  {range}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-xl border border-surface-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  { key: "operations", label: "Operations" },
                  { key: "security", label: "Security" },
                  { key: "delivery", label: "Delivery" },
                ] as Array<{ key: DashboardViewMode; label: string }>
              ).map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setViewMode(option.key)}
                  className={[
                    "rounded-lg px-2.5 py-1 text-xs font-semibold",
                    viewMode === option.key
                      ? "bg-brand-500 text-white"
                      : "text-ink-600 hover:text-ink-900 dark:text-slate-300 dark:hover:text-white",
                  ].join(" ")}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <SurfaceCard className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Failed Automations
          </p>
          <p className="mt-3 text-3xl font-bold text-ink-900 dark:text-white">
            {canWorkflows?.can ? failedAutomations : "-"}
          </p>
          <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">Enabled jobs with last status failed</p>
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Webhook Failures
          </p>
          <p className="mt-3 text-3xl font-bold text-ink-900 dark:text-white">
            {canWebhooks?.can ? webhookFailures : "-"}
          </p>
          <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">Failed/retrying deliveries in selected range</p>
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Security/Admin Failures
          </p>
          <p className="mt-3 text-3xl font-bold text-ink-900 dark:text-white">
            {canAuditActivity?.can ? securityFailures : "-"}
          </p>
          <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">Failed auth/admin events in selected range</p>
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Active Sessions
          </p>
          <p className="mt-3 text-3xl font-bold text-ink-900 dark:text-white">
            {canSessions?.can ? activeSessions : "-"}
          </p>
          <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">Current non-revoked sessions</p>
        </SurfaceCard>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <SurfaceCard className="p-6 xl:col-span-2">
          <h2 className="text-2xl font-bold text-ink-900 dark:text-white">
            {viewMode === "security" ? "Security Queue" : viewMode === "delivery" ? "Delivery Queue" : "Attention Queue"}
          </h2>
          {attentionItems.length === 0 ? (
            <p className="mt-4 text-sm text-ink-500 dark:text-slate-400">No high-priority items right now.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {attentionItems.map((item) => (
                <Link
                  key={item.label}
                  to={item.path}
                  className="flex items-center justify-between rounded-xl border border-surface-200 bg-white/70 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950/30"
                >
                  <span className="font-semibold text-ink-900 dark:text-white">{item.label}</span>
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-900/50 dark:text-rose-200">
                    {item.value}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Quick Actions</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {quickLinks.map((item) => (
              <Link
                key={`${item.label}:${item.path}`}
                to={item.path}
                data-testid={`dashboard-quick-action-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
                className="inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {item.label}
              </Link>
            ))}
            {quickLinks.length === 0 ? (
              <p className="text-sm text-ink-500 dark:text-slate-400">No actions available for this role.</p>
            ) : null}
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard className="p-6">
        <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Recent Activity</h2>
        <TablePagination
          className="mt-3"
          totalItems={activityRowCount}
          page={safeActivityPage}
          pageSize={activityPageSize}
          onPageChange={setActivityPage}
        />
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
            <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Action/Path</th>
                <th className="px-3 py-2">Actor/Method</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {showAuditActivity
                ? pagedActivity.map((entry) => (
                    <tr key={entry.id} className="border-t border-surface-200 dark:border-slate-800">
                      <td className="px-3 py-3">{new Date(entry.timestamp).toLocaleString()}</td>
                      <td className="px-3 py-3">{entry.category}</td>
                      <td className="px-3 py-3">{formatActivityAction(entry.action)}</td>
                      <td className="px-3 py-3">{entry.actorEmail ?? "-"}</td>
                      <td className="px-3 py-3">
                        <span
                          className={
                            entry.status === "failure"
                              ? "font-semibold text-rose-700 dark:text-rose-300"
                              : "font-semibold text-emerald-700 dark:text-emerald-300"
                          }
                        >
                          {entry.status}
                        </span>
                      </td>
                    </tr>
                  ))
                : recentLogs.length > 0
                  ? pagedRecentLogs.map((entry) => (
                      <tr key={entry.id} className="border-t border-surface-200 dark:border-slate-800">
                        <td className="px-3 py-3">{new Date(entry.timestamp).toLocaleString()}</td>
                        <td className="px-3 py-3">{entry.direction}</td>
                        <td className="px-3 py-3">{entry.path}</td>
                        <td className="px-3 py-3">{entry.method}</td>
                        <td className="px-3 py-3">{entry.statusCode ?? "-"}</td>
                      </tr>
                    ))
                  : (
                    <tr className="border-t border-surface-200 dark:border-slate-800">
                      <td className="px-3 py-4 text-ink-500 dark:text-slate-400" colSpan={5}>
                        No recent activity for your current access scope.
                      </td>
                    </tr>
                  )}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {viewMode !== "security" ? (
        <SurfaceCard className="p-6">
          <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Operational Modules</h2>
          <TablePagination
            className="mt-3"
            totalItems={activePlugins.length}
            page={safeModulesPage}
            pageSize={modulesPageSize}
            onPageChange={setModulesPage}
          />
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Plugin</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2">Resource</th>
                  <th className="px-3 py-2">Route</th>
                </tr>
              </thead>
              <tbody>
                {activePlugins.length === 0 ? (
                  <tr className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-3 py-4 text-ink-500 dark:text-slate-400" colSpan={4}>
                      No enabled modules.
                    </td>
                  </tr>
                ) : (
                  pagedModules.map((plugin) => (
                    <tr key={plugin.id} className="border-t border-surface-200 dark:border-slate-800">
                      <td className="px-3 py-3 font-semibold">{plugin.name}</td>
                      <td className="px-3 py-3">{plugin.description}</td>
                      <td className="px-3 py-3">{plugin.resource?.name ?? "-"}</td>
                      <td className="px-3 py-3">
                        <Link to={plugin.route.path} className="font-semibold text-brand-600 dark:text-brand-300">
                          {plugin.route.path}
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      ) : null}
    </div>
  );
};
