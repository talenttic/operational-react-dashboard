import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { useCan } from "@refinedev/core";
import { requiredPluginIds, type PluginStatus } from "@shared";
import type { AppPluginDefinition } from "../plugins/types";
import { corePlugins } from "../core/plugins/corePlugins";
import { API_URL } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { TablePagination } from "../components/TablePagination";
import type { RuntimePublicConfig } from "@shared";

interface HealthResponse {
  ok: boolean;
  configSource: string;
  databaseProvider: string;
  databaseStatus?: {
    ready: boolean;
    message?: string;
  };
}

interface AuthDiagnosticsResponse {
  runtime?: {
    observability?: {
      structuredRequestLogsEnabled?: boolean;
      metricsEnabled?: boolean;
      traceHeaderEnabled?: boolean;
    };
    auditRetention?: {
      enabled: boolean;
      retentionDays: number;
      purgeIntervalMinutes: number;
    };
  };
}

interface SystemPageProps {
  allPlugins: AppPluginDefinition[];
  section?: "overview" | "health" | "plugins" | "config";
  onUpdatePluginStatus?: (pluginId: string, status: PluginStatus) => Promise<void>;
}

type PluginRow = {
  id: string;
  name: string;
  status: PluginStatus;
  isCore: boolean;
  isRequired: boolean;
  dependencyIds: string[];
  dependencies: string[];
  route: string;
  resource: string;
  description: string;
};

type PluginHealthState = "healthy" | "degraded" | "inactive" | "unknown";

type PluginHealthEntry = {
  state: PluginHealthState;
  detail: string;
};

const pluginHealthProbeById: Record<string, string> = {
  "custom-automations": "/plugin/automations/jobs",
  "custom-incident-center": "/plugin/incident-center/health",
  "custom-plugin-approvals": "/plugin/approvals/status",
  "custom-webhooks": "/plugin/webhooks/endpoints?limit=1",
  "custom-notifications": "/plugin/notifications/rules?limit=1",
  "custom-retention": "/plugin/retention/policies",
  "incident-management": "/plugin/incidents?limit=1",
  "approval-workflows": "/plugin/approval-workflows/requests?limit=1",
  "policy-engine": "/plugin/policy-engine/rules?limit=1",
  "queue-ops": "/plugin/queue-ops/health",
  "integration-hub": "/plugin/integrations/connectors?limit=1",
  "ai-workflow-orchestrator": "/plugin/ai-workflows/runs?limit=1",
  "credentials-health": "/plugin/credentials/health",
  "compliance-center": "/plugin/compliance/controls",
  "tenant-management": "/plugin/tenancy/tenants",
  "change-management": "/plugin/change-management/requests?limit=1",
  cronjobs: "/plugin/cronjobs/jobs?limit=1",
};

const isRouteAliasPlugin = (plugin: AppPluginDefinition): boolean =>
  plugin.route.path.includes(":") || plugin.id.endsWith("-detail") || plugin.id.endsWith("-runs");

const asPluginHealthEntry = (state: PluginHealthState, detail: string): PluginHealthEntry => ({ state, detail });

const pluginHealthBadgeClass: Record<PluginHealthState, string> = {
  healthy: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  degraded: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  inactive: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  unknown: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
};

const configBadgeClass = (kind: "ok" | "warn" | "neutral") =>
  [
    "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold",
    kind === "ok"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
      : kind === "warn"
        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
        : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  ].join(" ");

const tabClass = ({ isActive }: { isActive: boolean }) =>
  [
    "inline-flex rounded-xl px-3 py-1.5 text-xs font-semibold transition",
    isActive
      ? "bg-brand-500 text-white"
      : "border border-surface-200 bg-white text-ink-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
  ].join(" ");

export const SystemPage = ({
  allPlugins,
  section = "overview",
  onUpdatePluginStatus,
}: SystemPageProps) => {
  const corePluginIds = useMemo(() => new Set(corePlugins.map((plugin) => plugin.id)), []);
  const { data: canListPlugins } = useCan({ resource: "plugins", action: "list" });
  const { data: canUpdatePlugins } = useCan({ resource: "plugins", action: "update" });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimePublicConfig | null>(null);
  const [diagnostics, setDiagnostics] = useState<AuthDiagnosticsResponse | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [pendingPluginId, setPendingPluginId] = useState("");
  const [pluginHealth, setPluginHealth] = useState<Record<string, PluginHealthEntry>>({});
  const [pluginHealthLoading, setPluginHealthLoading] = useState(false);
  const [pluginsPage, setPluginsPage] = useState(1);
  const [pluginStatusFilter, setPluginStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [pluginTypeFilter, setPluginTypeFilter] = useState<"all" | "core" | "optional">("all");
  const [selectedPlugin, setSelectedPlugin] = useState<PluginRow | null>(null);
  const pluginsPageSize = 12;

  useEffect(() => {
    setError("");
    void Promise.all([
      fetch(`${API_URL}/health`).then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load health (${response.status})`);
        }
        return (await response.json()) as HealthResponse;
      }),
      fetch(`${API_URL}/config/public`).then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load runtime config (${response.status})`);
        }
        return (await response.json()) as RuntimePublicConfig;
      }),
      apiFetch(`${API_URL}/auth/diagnostics`).then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load diagnostics (${response.status})`);
        }
        return (await response.json()) as AuthDiagnosticsResponse;
      }),
    ])
      .then(([healthPayload, runtimePayload, diagnosticsPayload]) => {
        setHealth(healthPayload);
        setRuntimeConfig(runtimePayload);
        setDiagnostics(diagnosticsPayload);
      })
      .catch((loadError) => {
        setError(loadError instanceof Error ? loadError.message : "Failed to load system data");
      });
  }, []);

  const pluginRows = useMemo<PluginRow[]>(() => {
    const pluginNameById = new Map(allPlugins.map((plugin) => [plugin.id, plugin.name]));
    return allPlugins
      .map((plugin) => ({
        id: plugin.id,
        name: plugin.name,
        status: plugin.status,
        isCore: corePluginIds.has(plugin.id),
        isRequired: requiredPluginIds.includes(plugin.id as (typeof requiredPluginIds)[number]),
        dependencyIds: plugin.dependencies ?? [],
        dependencies: (plugin.dependencies ?? []).map((dependencyId) => pluginNameById.get(dependencyId) ?? dependencyId),
        route: plugin.route.path,
        resource: plugin.resource?.name ?? "-",
        description: plugin.description,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allPlugins, corePluginIds]);

  const filteredPluginRows = useMemo(
    () =>
      pluginRows.filter((plugin) => {
        if (pluginStatusFilter !== "all" && plugin.status !== pluginStatusFilter) {
          return false;
        }
        if (pluginTypeFilter === "core" && !plugin.isCore) {
          return false;
        }
        if (pluginTypeFilter === "optional" && plugin.isCore) {
          return false;
        }
        return true;
      }),
    [pluginRows, pluginStatusFilter, pluginTypeFilter],
  );

  const pluginStatusById = useMemo(
    () => new Map(pluginRows.map((plugin) => [plugin.id, plugin.status])),
    [pluginRows],
  );

  const inactiveDependenciesByPluginId = useMemo(() => {
    return Object.fromEntries(
      pluginRows.map((plugin) => {
        const inactiveDeps = plugin.dependencyIds.filter((dependencyId) => pluginStatusById.get(dependencyId) !== "active");
        return [plugin.id, inactiveDeps];
      }),
    ) as Record<string, string[]>;
  }, [pluginRows, pluginStatusById]);

  const activeDependentsByPluginId = useMemo(() => {
    const dependents: Record<string, string[]> = {};
    for (const plugin of pluginRows) {
      if (plugin.status !== "active") {
        continue;
      }
      for (const dependencyId of plugin.dependencyIds) {
        if (!dependents[dependencyId]) {
          dependents[dependencyId] = [];
        }
        dependents[dependencyId].push(plugin.name);
      }
    }
    return dependents;
  }, [pluginRows]);

  const pluginsTotalPages = Math.max(1, Math.ceil(pluginRows.length / pluginsPageSize));
  const safePluginsPage = Math.min(Math.max(pluginsPage, 1), pluginsTotalPages);
  const pluginHealthRows = useMemo(
    () =>
      allPlugins
        .filter((plugin) => !isRouteAliasPlugin(plugin))
        .map((plugin) => ({
          id: plugin.id,
          name: plugin.name,
          status: plugin.status,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allPlugins],
  );

  const refreshPluginHealth = async () => {
    const targets = allPlugins.filter((plugin) => !isRouteAliasPlugin(plugin));
    setPluginHealthLoading(true);
    const entries = await Promise.all(
      targets.map(async (plugin): Promise<{ id: string; health: PluginHealthEntry }> => {
        if (plugin.status !== "active") {
          return { id: plugin.id, health: asPluginHealthEntry("inactive", "Plugin is inactive") };
        }

        const probePath = pluginHealthProbeById[plugin.id];
        if (!probePath) {
          return { id: plugin.id, health: asPluginHealthEntry("unknown", "No health probe configured") };
        }

        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 5000);
          const response = await apiFetch(`${API_URL}${probePath}`, { signal: controller.signal });
          clearTimeout(timeout);
          if (response.ok) {
            return { id: plugin.id, health: asPluginHealthEntry("healthy", "OK") };
          }
          if (response.status === 403) {
            return { id: plugin.id, health: asPluginHealthEntry("degraded", "No permission to probe") };
          }
          return { id: plugin.id, health: asPluginHealthEntry("degraded", `HTTP ${response.status}`) };
        } catch {
          return { id: plugin.id, health: asPluginHealthEntry("degraded", "Probe timeout or network error") };
        }
      }),
    );
    const next = Object.fromEntries(entries.map((entry) => [entry.id, entry.health]));
    setPluginHealth(next);
    setPluginHealthLoading(false);
  };

  useEffect(() => {
    void refreshPluginHealth();
  }, [allPlugins]);

  useEffect(() => {
    if (pluginsPage !== safePluginsPage) {
      setPluginsPage(safePluginsPage);
    }
  }, [pluginsPage, safePluginsPage]);

  const pluginHealthSummary = useMemo(() => {
    const summary = { healthy: 0, degraded: 0, inactive: 0, unknown: 0 };
    for (const plugin of allPlugins.filter((item) => !isRouteAliasPlugin(item))) {
      const state = pluginHealth[plugin.id]?.state ?? (plugin.status === "active" ? "unknown" : "inactive");
      summary[state] += 1;
    }
    return summary;
  }, [allPlugins, pluginHealth]);

  const togglePlugin = async (pluginId: string, currentStatus: PluginStatus) => {
    if (
      !onUpdatePluginStatus ||
      !canUpdatePlugins?.can ||
      requiredPluginIds.includes(pluginId as (typeof requiredPluginIds)[number])
    ) {
      return;
    }
    setActionError("");
    setActionSuccess("");
    setPendingPluginId(pluginId);
    const nextStatus: PluginStatus = currentStatus === "active" ? "inactive" : "active";
    try {
      await onUpdatePluginStatus(pluginId, nextStatus);
      setActionSuccess(`Plugin "${pluginId}" is now ${nextStatus}.`);
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : "Failed to update plugin");
    } finally {
      setPendingPluginId("");
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="System"
        subtitle="System health, plugin inventory, and runtime-level configuration controls."
      />

      <div className="flex flex-wrap gap-2">
        <NavLink to="/system" end className={tabClass}>
          Overview
        </NavLink>
        <NavLink to="/system/health" className={tabClass}>
          Health
        </NavLink>
        {canListPlugins?.can ? (
          <NavLink to="/system/plugins" className={tabClass}>
            Plugins
          </NavLink>
        ) : null}
        <NavLink to="/system/config" className={tabClass}>
          Config
        </NavLink>
      </div>

      {error ? (
        <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </SurfaceCard>
      ) : null}
      {actionError ? (
        <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {actionError}
        </SurfaceCard>
      ) : null}
      {actionSuccess ? (
        <SurfaceCard className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
          {actionSuccess}
        </SurfaceCard>
      ) : null}

      {section === "overview" || section === "health" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SurfaceCard className="p-6">
            <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Platform Health</h3>
            <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
              <p>
                API:{" "}
                <span className={configBadgeClass(health?.ok ? "ok" : "warn")}>
                  {health?.ok ? "up" : "down"}
                </span>
              </p>
              <p>
                Config source: <span className={configBadgeClass("neutral")}>{health?.configSource ?? "-"}</span>
              </p>
              <p>
                Database provider:{" "}
                <span className={configBadgeClass("neutral")}>{health?.databaseProvider ?? "-"}</span>
              </p>
              <p>
                DB readiness:{" "}
                <span
                  className={configBadgeClass(
                    health?.databaseStatus?.ready === true
                      ? "ok"
                      : health?.databaseStatus?.ready === false
                        ? "warn"
                        : "neutral",
                  )}
                >
                  {health?.databaseStatus?.ready === true
                    ? "ready"
                    : health?.databaseStatus?.ready === false
                      ? "not ready"
                      : "-"}
                </span>
              </p>
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Plugin Health</h3>
              <button
                type="button"
                onClick={() => void refreshPluginHealth()}
                disabled={pluginHealthLoading}
                className="rounded-md border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
              >
                {pluginHealthLoading ? "Checking..." : "Refresh"}
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-ink-700 dark:text-slate-200">
              <p>Healthy: {pluginHealthSummary.healthy}</p>
              <p>Degraded: {pluginHealthSummary.degraded}</p>
              <p>Inactive: {pluginHealthSummary.inactive}</p>
              <p>Unknown: {pluginHealthSummary.unknown}</p>
            </div>
          </SurfaceCard>
        </div>
      ) : null}

      {section === "overview" || section === "config" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SurfaceCard className="p-6">
            <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Runtime Config</h3>
            <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
              <p>
                Provider:{" "}
                <span className={configBadgeClass("neutral")}>{runtimeConfig?.databaseProvider ?? "-"}</span>
              </p>
              <p>
                DB config enabled:{" "}
                <span className={configBadgeClass(runtimeConfig?.dbConfigEnabled ? "ok" : "warn")}>
                  {runtimeConfig?.dbConfigEnabled ? "enabled" : "disabled"}
                </span>
              </p>
              <p>
                Active profile:{" "}
                <span className={configBadgeClass("neutral")}>{runtimeConfig?.activeConfigProfile ?? "-"}</span>
              </p>
              <p>
                Auth (direct):{" "}
                <span className={configBadgeClass(runtimeConfig?.authProviders.direct.enabled ? "ok" : "warn")}>
                  {runtimeConfig?.authProviders.direct.enabled ? "enabled" : "disabled"}
                </span>
              </p>
              <p>
                Auth (oidc):{" "}
                <span className={configBadgeClass(runtimeConfig?.authProviders.oidc.enabled ? "ok" : "warn")}>
                  {runtimeConfig?.authProviders.oidc.enabled ? "enabled" : "disabled"}
                </span>
              </p>
              <p>
                Auth (saml):{" "}
                <span className={configBadgeClass(runtimeConfig?.authProviders.saml.enabled ? "ok" : "warn")}>
                  {runtimeConfig?.authProviders.saml.enabled ? "enabled" : "disabled"}
                </span>
              </p>
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-6">
            <h3 className="text-lg font-semibold text-ink-900 dark:text-white">System Controls</h3>
            <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
              <p>
                Structured logs:{" "}
                <span
                  className={configBadgeClass(
                    diagnostics?.runtime?.observability?.structuredRequestLogsEnabled ? "ok" : "warn",
                  )}
                >
                  {diagnostics?.runtime?.observability?.structuredRequestLogsEnabled ? "enabled" : "disabled"}
                </span>
              </p>
              <p>
                Metrics:{" "}
                <span
                  className={configBadgeClass(
                    diagnostics?.runtime?.observability?.metricsEnabled ? "ok" : "warn",
                  )}
                >
                  {diagnostics?.runtime?.observability?.metricsEnabled ? "enabled" : "disabled"}
                </span>
              </p>
              <p>
                Trace header:{" "}
                <span
                  className={configBadgeClass(
                    diagnostics?.runtime?.observability?.traceHeaderEnabled ? "ok" : "warn",
                  )}
                >
                  {diagnostics?.runtime?.observability?.traceHeaderEnabled ? "enabled" : "disabled"}
                </span>
              </p>
              <p>
                Audit retention:{" "}
                <span className={configBadgeClass("neutral")}>
                  {diagnostics?.runtime?.auditRetention
                    ? `${diagnostics.runtime.auditRetention.retentionDays} days`
                    : "-"}
                </span>
              </p>
            </div>
          </SurfaceCard>
        </div>
      ) : null}

      {section === "health" ? (
        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Plugin Health Detail</h3>
          <div className="mt-4 overflow-x-auto">
            <TablePagination
              className="mb-3 gap-2"
              totalItems={pluginRows.length}
              page={safePluginsPage}
              pageSize={pluginsPageSize}
              onPageChange={setPluginsPage}
            />
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Plugin</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Probe Result</th>
                </tr>
              </thead>
              <tbody>
                {pluginHealthRows.map((plugin) => {
                  const healthEntry = pluginHealth[plugin.id] ??
                    asPluginHealthEntry(plugin.status === "active" ? "unknown" : "inactive", "Not checked");
                  return (
                    <tr key={plugin.id} className="border-t border-surface-200 dark:border-slate-800">
                      <td className="px-3 py-3 font-semibold">{plugin.name}</td>
                      <td className="px-3 py-3">
                        <span className={["rounded-full px-2 py-0.5 text-xs font-semibold", pluginHealthBadgeClass[healthEntry.state]].join(" ")}>
                          {healthEntry.state}
                        </span>
                      </td>
                      <td className="px-3 py-3">{healthEntry.detail}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      ) : null}
      {section === "plugins" && canListPlugins?.can ? (
        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">All Plugins</h3>
          <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">
            Complete plugin inventory with status filters, activation controls, and core module visibility.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center rounded-md border border-surface-300 px-2 py-1 font-semibold text-ink-500 dark:border-slate-700 dark:text-slate-300">
              Status
            </span>
            <button
              type="button"
              onClick={() => setPluginStatusFilter("all")}
              className={[
                "rounded-md border px-2 py-1 font-semibold",
                pluginStatusFilter === "all"
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
              ].join(" ")}
            >
              All ({pluginRows.length})
            </button>
            <button
              type="button"
              onClick={() => setPluginStatusFilter("active")}
              className={[
                "rounded-md border px-2 py-1 font-semibold",
                pluginStatusFilter === "active"
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
              ].join(" ")}
            >
              Active ({pluginRows.filter((plugin) => plugin.status === "active").length})
            </button>
            <button
              type="button"
              onClick={() => setPluginStatusFilter("inactive")}
              className={[
                "rounded-md border px-2 py-1 font-semibold",
                pluginStatusFilter === "inactive"
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
              ].join(" ")}
            >
              Inactive ({pluginRows.filter((plugin) => plugin.status === "inactive").length})
            </button>
            <span className="ml-2 inline-flex items-center rounded-md border border-surface-300 px-2 py-1 font-semibold text-ink-500 dark:border-slate-700 dark:text-slate-300">
              Type
            </span>
            <button
              type="button"
              onClick={() => setPluginTypeFilter("all")}
              className={[
                "rounded-md border px-2 py-1 font-semibold",
                pluginTypeFilter === "all"
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
              ].join(" ")}
            >
              All Types
            </button>
            <button
              type="button"
              onClick={() => setPluginTypeFilter("core")}
              className={[
                "rounded-md border px-2 py-1 font-semibold",
                pluginTypeFilter === "core"
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
              ].join(" ")}
            >
              Core ({pluginRows.filter((plugin) => plugin.isCore).length})
            </button>
            <button
              type="button"
              onClick={() => setPluginTypeFilter("optional")}
              className={[
                "rounded-md border px-2 py-1 font-semibold",
                pluginTypeFilter === "optional"
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
              ].join(" ")}
            >
              Optional ({pluginRows.filter((plugin) => !plugin.isCore).length})
            </button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Plugin</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Health</th>
                  <th className="px-3 py-2">Route</th>
                  <th className="px-3 py-2">Resource</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPluginRows.length === 0 ? (
                  <tr className="border-t border-surface-200 dark:border-slate-800">
                    <td colSpan={8} className="px-3 py-6 text-center text-sm text-ink-500 dark:text-slate-400">
                      No plugins match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredPluginRows.map((plugin) => (
                    <tr key={plugin.id} className="border-t border-surface-200 align-top dark:border-slate-800">
                      <td className="px-3 py-3 font-semibold">{plugin.name}</td>
                      <td className="px-3 py-3">
                        <span
                          className={[
                            "rounded-full px-2 py-0.5 text-xs font-semibold",
                            plugin.isCore
                              ? "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300"
                              : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
                          ].join(" ")}
                        >
                          {plugin.isCore ? "core" : "optional"}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={[
                            "rounded-full px-2 py-0.5 text-xs font-semibold",
                            plugin.status === "active"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
                          ].join(" ")}
                        >
                          {plugin.status}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {(() => {
                          const state = pluginHealth[plugin.id]?.state ?? (plugin.status === "active" ? "unknown" : "inactive");
                          return (
                            <span className={["rounded-full px-2 py-0.5 text-xs font-semibold", pluginHealthBadgeClass[state]].join(" ")}>
                              {state}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-3">{plugin.route}</td>
                      <td className="px-3 py-3">{plugin.resource}</td>
                      <td className="px-3 py-3">{plugin.description}</td>
                      <td className="px-3 py-3">
                        {(() => {
                          const inactiveDependencies = inactiveDependenciesByPluginId[plugin.id] ?? [];
                          const activeDependents = activeDependentsByPluginId[plugin.id] ?? [];
                          const blockedByDependencies = plugin.status === "inactive" && inactiveDependencies.length > 0;
                          const blockedByDependents = plugin.status === "active" && activeDependents.length > 0;
                          const actionDisabled =
                            !onUpdatePluginStatus ||
                            !canUpdatePlugins?.can ||
                            pendingPluginId === plugin.id ||
                            blockedByDependencies ||
                            blockedByDependents;
                          const dependencyReason = blockedByDependencies
                            ? `Requires active dependencies: ${inactiveDependencies.join(", ")}.`
                            : blockedByDependents
                              ? `Used by active plugins: ${activeDependents.join(", ")}.`
                              : null;
                          return (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedPlugin(plugin)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-surface-300 text-xs font-bold text-ink-700 hover:border-brand-400 hover:text-brand-600 dark:border-slate-700 dark:text-slate-200 dark:hover:border-brand-500 dark:hover:text-brand-300"
                            aria-label={`Plugin info: ${plugin.name}`}
                            title="Plugin information"
                          >
                            i
                          </button>
                          {plugin.isRequired ? (
                            <span className="text-xs font-semibold text-ink-500 dark:text-slate-400">required</span>
                          ) : (
                            <div className="space-y-1">
                              <button
                                type="button"
                                disabled={actionDisabled}
                                onClick={() =>
                                  void togglePlugin(plugin.id, plugin.status === "active" ? "active" : "inactive")
                                }
                                className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                              >
                                {pendingPluginId === plugin.id
                                  ? "Saving..."
                                  : plugin.status === "active"
                                    ? "Deactivate"
                                    : "Activate"}
                              </button>
                              {dependencyReason ? (
                                <p className="max-w-[220px] text-[11px] text-amber-700 dark:text-amber-300">{dependencyReason}</p>
                              ) : null}
                            </div>
                          )}
                        </div>
                          );
                        })()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      ) : null}
      {selectedPlugin ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-xl border border-surface-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-lg font-semibold text-ink-900 dark:text-white">{selectedPlugin.name}</h4>
                <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">Plugin information</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlugin(null)}
                className="rounded-md border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
              >
                Close
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-sm text-ink-800 dark:text-slate-200">
              <div>
                <dt className="font-semibold text-ink-500 dark:text-slate-400">Type</dt>
                <dd>{selectedPlugin.isCore ? "Core" : "Optional"}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-500 dark:text-slate-400">Status</dt>
                <dd>{selectedPlugin.status}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-500 dark:text-slate-400">Plugin ID</dt>
                <dd>{selectedPlugin.id}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-500 dark:text-slate-400">Route</dt>
                <dd className="break-all">{selectedPlugin.route}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-500 dark:text-slate-400">Resource</dt>
                <dd>{selectedPlugin.resource}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-500 dark:text-slate-400">Description</dt>
                <dd>{selectedPlugin.description}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-500 dark:text-slate-400">Dependencies</dt>
                <dd>
                  {selectedPlugin.dependencies.length === 0
                    ? "Standalone (no required plugin dependencies)"
                    : selectedPlugin.dependencies.join(", ")}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
      {section === "plugins" && !canListPlugins?.can ? (
        <SurfaceCard className="p-6 text-sm text-ink-600 dark:text-slate-300">
          You do not have permission to view plugin management.
        </SurfaceCard>
      ) : null}
    </div>
  );
};
