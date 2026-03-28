import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { useCan } from "@refinedev/core";
import type { PluginStatus } from "@shared";
import type { AppPluginDefinition } from "../plugins/types";
import { API_URL } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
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
  const { data: canListPlugins } = useCan({ resource: "plugins", action: "list" });
  const { data: canUpdatePlugins } = useCan({ resource: "plugins", action: "update" });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimePublicConfig | null>(null);
  const [diagnostics, setDiagnostics] = useState<AuthDiagnosticsResponse | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [pendingPluginId, setPendingPluginId] = useState("");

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

  const pluginRows = useMemo(() => {
    return allPlugins
      .map((plugin) => ({
        id: plugin.id,
        name: plugin.name,
        status: plugin.status,
        route: plugin.route.path,
        resource: plugin.resource?.name ?? "-",
        description: plugin.description,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allPlugins]);

  const togglePlugin = async (pluginId: string, currentStatus: PluginStatus) => {
    if (!onUpdatePluginStatus || !canUpdatePlugins?.can || pluginId === "core-dashboard") {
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
        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">System Health</h3>
          <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
            <p>
              API:{" "}
              <span className={health?.ok ? "font-semibold text-emerald-600" : "font-semibold text-red-600"}>
                {health?.ok ? "up" : "down"}
              </span>
            </p>
            <p>Config source: {health?.configSource ?? "-"}</p>
            <p>Database provider: {health?.databaseProvider ?? "-"}</p>
            <p>
              DB readiness:{" "}
              {health?.databaseStatus?.ready === true
                ? "ready"
                : health?.databaseStatus?.ready === false
                  ? "not ready"
                  : "-"}
            </p>
          </div>
        </SurfaceCard>
      ) : null}

      {section === "overview" || section === "config" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SurfaceCard className="p-6">
            <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Runtime Config</h3>
            <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
              <p>Provider: {runtimeConfig?.databaseProvider ?? "-"}</p>
              <p>DB config enabled: {runtimeConfig?.dbConfigEnabled ? "yes" : "no"}</p>
              <p>Active profile: {runtimeConfig?.activeConfigProfile ?? "-"}</p>
              <p>Auth (direct): {runtimeConfig?.authProviders.direct.enabled ? "enabled" : "disabled"}</p>
              <p>Auth (oidc): {runtimeConfig?.authProviders.oidc.enabled ? "enabled" : "disabled"}</p>
              <p>Auth (saml): {runtimeConfig?.authProviders.saml.enabled ? "enabled" : "disabled"}</p>
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-6">
            <h3 className="text-lg font-semibold text-ink-900 dark:text-white">System Controls</h3>
            <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
              <p>
                Structured logs:{" "}
                {diagnostics?.runtime?.observability?.structuredRequestLogsEnabled ? "enabled" : "disabled"}
              </p>
              <p>Metrics: {diagnostics?.runtime?.observability?.metricsEnabled ? "enabled" : "disabled"}</p>
              <p>Trace header: {diagnostics?.runtime?.observability?.traceHeaderEnabled ? "enabled" : "disabled"}</p>
              <p>
                Audit retention:{" "}
                {diagnostics?.runtime?.auditRetention
                  ? `${diagnostics.runtime.auditRetention.retentionDays} days`
                  : "-"}
              </p>
            </div>
          </SurfaceCard>
        </div>
      ) : null}

      {(section === "overview" || section === "plugins") && canListPlugins?.can ? (
        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">All Plugins</h3>
          <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">
            Complete plugin inventory with active/inactive status.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Plugin</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Route</th>
                  <th className="px-3 py-2">Resource</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {pluginRows.map((plugin) => (
                  <tr key={plugin.id} className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-3 py-3 font-semibold">{plugin.name}</td>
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
                    <td className="px-3 py-3">{plugin.route}</td>
                    <td className="px-3 py-3">{plugin.resource}</td>
                    <td className="px-3 py-3">{plugin.description}</td>
                    <td className="px-3 py-3">
                      {plugin.id === "core-dashboard" ? (
                        <span className="text-xs font-semibold text-ink-500 dark:text-slate-400">required</span>
                      ) : (
                        <button
                          type="button"
                          disabled={!onUpdatePluginStatus || !canUpdatePlugins?.can || pendingPluginId === plugin.id}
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
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      ) : null}
      {section === "plugins" && !canListPlugins?.can ? (
        <SurfaceCard className="p-6 text-sm text-ink-600 dark:text-slate-300">
          You do not have permission to view plugin management.
        </SurfaceCard>
      ) : null}
    </div>
  );
};
