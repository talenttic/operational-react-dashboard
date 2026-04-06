import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { RuntimePublicConfig } from "@shared";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { apiFetch } from "../auth/apiFetch";

interface HealthResponse {
  ok: boolean;
  configSource: string;
  databaseProvider: string;
  databaseStatus?: {
    ready: boolean;
    message?: string;
  };
}

export const AdminPage = () => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [config, setConfig] = useState<RuntimePublicConfig | null>(null);
  const [sessions, setSessions] = useState<
    Array<{
      id: string;
      current: boolean;
      user: { email: string; name: string };
      createdAt: string;
      expiresAt: string;
      revokedAt: string | null;
    }>
  >([]);
  const [sessionError, setSessionError] = useState("");

  useEffect(() => {
    void fetch(`${API_URL}/health`)
      .then((response) => response.json())
      .then((json: HealthResponse) => setHealth(json))
      .catch(() => setHealth(null));

    void fetch(`${API_URL}/config/public`)
      .then((response) => response.json())
      .then((json: RuntimePublicConfig) => setConfig(json))
      .catch(() => setConfig(null));

    void apiFetch(`${API_URL}/auth/sessions?limit=25`)
      .then(async (response) => {
        if (!response.ok) {
          const json = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(json.error ?? "Unable to load sessions");
        }
        return response.json() as Promise<{
          data: Array<{
            id: string;
            current: boolean;
            user: { email: string; name: string };
            createdAt: string;
            expiresAt: string;
            revokedAt: string | null;
          }>;
        }>;
      })
      .then((json) => setSessions(json.data))
      .catch((error) => setSessionError(error instanceof Error ? error.message : "Unable to load sessions"));
  }, []);

  const revokeSession = async (id: string) => {
    setSessionError("");
    const response = await apiFetch(`${API_URL}/auth/sessions/${encodeURIComponent(id)}/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "admin_ui_revoke" }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      setSessionError(json.error ?? "Unable to revoke session");
      return;
    }
    setSessions((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, revokedAt: new Date().toISOString(), current: false } : item,
      ),
    );
  };

  const authProviders = useMemo(
    () => [
      {
        key: "direct",
        label: config?.authProviders.direct.label ?? "Direct",
        enabled: config?.authProviders.direct.enabled ?? false,
      },
      {
        key: "oidc",
        label: config?.authProviders.oidc.label ?? "OIDC",
        enabled: config?.authProviders.oidc.enabled ?? false,
      },
      {
        key: "saml",
        label: config?.authProviders.saml.label ?? "SAML",
        enabled: config?.authProviders.saml.enabled ?? false,
      },
    ],
    [config],
  );

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Admin Operations"
        subtitle="Minimal administrative overview for configuration, access control, and runtime status."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Runtime Health</h3>
          <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
            <p>
              API:{" "}
              <span className={health?.ok ? "font-semibold text-emerald-600" : "font-semibold text-red-600"}>
                {health?.ok ? "up" : "down"}
              </span>
            </p>
            <p>Config source: {health?.configSource ?? "-"}</p>
            <p>Database: {health?.databaseProvider ?? "-"}</p>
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

        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Auth Providers</h3>
          <div className="mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200">
            {authProviders.map((provider) => (
              <p key={provider.key}>
                {provider.label}:{" "}
                <span className={provider.enabled ? "font-semibold text-emerald-600" : "font-semibold text-ink-500"}>
                  {provider.enabled ? "enabled" : "disabled"}
                </span>
              </p>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Admin Links</h3>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/settings"
              className="inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Settings
            </Link>
            <Link
              to="/admin/rbac"
              className="inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white"
            >
              RBAC Manager
            </Link>
            <Link
              to="/admin/users"
              className="inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Users
            </Link>
            <Link
              to="/logs"
              className="inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Logs
            </Link>
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard className="p-6">
        <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Active Sessions</h3>
        <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">
          Revoke compromised or stale sessions directly from admin.
        </p>
        <div className="mt-4 space-y-2">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-200 bg-white/70 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950/30"
            >
              <div>
                <p className="font-semibold text-ink-900 dark:text-white">{session.user.email}</p>
                <p className="text-xs text-ink-500 dark:text-slate-400">
                  Created {new Date(session.createdAt).toLocaleString()} · Expires{" "}
                  {new Date(session.expiresAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {session.current ? (
                  <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">
                    current
                  </span>
                ) : null}
                {session.revokedAt ? (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                    revoked
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void revokeSession(session.id)}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {sessionError ? <p className="mt-3 text-sm font-semibold text-rose-700">{sessionError}</p> : null}
      </SurfaceCard>
    </div>
  );
};
