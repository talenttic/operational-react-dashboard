import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  isRuntimeAdminConfig,
  isRuntimeConfigExportPayload,
  type RuntimeAdminConfig,
  type RuntimeConfigPatch,
} from "@shared";
import { API_URL } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

export const SettingsPage = () => {
  const providerKeys: Array<"direct" | "oidc" | "saml"> = ["direct", "oidc", "saml"];
  const [config, setConfig] = useState<RuntimeAdminConfig | null>(null);
  const [selectedProfile, setSelectedProfile] = useState("default");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isImporting, setIsImporting] = useState(false);

  const clampNumber = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.floor(value)));

  const updateDiscoveryNumber = (
    key: "verificationCodeLength" | "verificationMaxAttempts" | "verificationLockMinutes",
    value: number,
    min: number,
    max: number,
  ) =>
    setConfig((prev: RuntimeAdminConfig | null) =>
      prev
        ? {
            ...prev,
            discovery: {
              ...prev.discovery,
              [key]: clampNumber(value, min, max),
            },
          }
        : prev,
    );

  const buildConfigUrl = (profile: string) =>
    `${API_URL}/config/admin?profile=${encodeURIComponent(profile)}`;

  const loadConfig = async (profile: string) => {
    const response = await apiFetch(buildConfigUrl(profile));

    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      setError(json.error ?? "Unable to load settings");
      return;
    }

    const payload = (await response.json()) as unknown;
    if (!isRuntimeAdminConfig(payload)) {
      setError("Runtime settings response shape mismatch");
      return;
    }
    const nextConfig = payload;
    setConfig(nextConfig);
    setSelectedProfile(nextConfig.activeConfigProfile);
  };

  useEffect(() => {
    void loadConfig(selectedProfile);
  }, [selectedProfile]);

  const saveConfig = async () => {
    if (!config) {
      return;
    }

    setError("");
    setMessage("");

    const patch: RuntimeConfigPatch = {
      dbConfigEnabled: config.dbConfigEnabled,
      databaseProvider: config.databaseProvider,
      authProviders: config.authProviders,
      branding: config.branding,
      discovery: config.discovery,
      oidc: config.oidc,
      saml: config.saml,
    };

    const response = await apiFetch(buildConfigUrl(selectedProfile), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });

    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      setError(json.error ?? "Unable to save settings");
      return;
    }

    setMessage("Configuration saved.");
    await loadConfig(selectedProfile);
  };

  const exportConfig = async () => {
    setError("");
    setMessage("");
    const response = await apiFetch(
      `${API_URL}/config/admin/export?profile=${encodeURIComponent(selectedProfile)}`,
    );

    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      setError(json.error ?? "Unable to export settings");
      return;
    }

    const payload = (await response.json()) as unknown;
    if (!isRuntimeConfigExportPayload(payload)) {
      setError("Export payload shape mismatch");
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `runtime-config-${selectedProfile}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setMessage(`Exported ${selectedProfile} profile configuration.`);
  };

  const importConfig = async (file: File) => {
    setError("");
    setMessage("");
    setIsImporting(true);
    try {
      const raw = await file.text();
      const payload = JSON.parse(raw) as unknown;
      const response = await apiFetch(
        `${API_URL}/config/admin/import?profile=${encodeURIComponent(selectedProfile)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        const json = (await response.json().catch(() => ({}))) as { error?: string };
        setError(json.error ?? "Unable to import settings");
        return;
      }

      setMessage(`Imported configuration into ${selectedProfile}.`);
      await loadConfig(selectedProfile);
    } catch {
      setError("Invalid JSON file.");
    } finally {
      setIsImporting(false);
    }
  };

  if (!config) {
    return (
      <div className="space-y-4">
        {error ? (
          <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
            {error}
          </SurfaceCard>
        ) : null}
        <div className="text-lg text-ink-500 dark:text-slate-300">Loading settings...</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <SectionHeader title="Runtime settings" subtitle={`Config source: ${config.source}`} />

      <SurfaceCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-base font-semibold text-ink-900 dark:text-white">Access control</p>
            <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">
              Manage roles, permissions, user assignments, and file grants.
            </p>
          </div>
          <Link
            to="/settings/rbac"
            className="inline-flex rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float"
          >
            Open RBAC manager
          </Link>
        </div>
      </SurfaceCard>

      <SurfaceCard className="space-y-6 p-6 md:p-8">
        <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30">
          <label className="block text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Config profile
          </label>
          <select
            value={selectedProfile}
            onChange={(event) => {
              setError("");
              setMessage("");
              setSelectedProfile(event.target.value);
            }}
            className="mt-2 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {config.availableConfigProfiles.map((profile) => (
              <option key={profile} value={profile}>
                {profile}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
            Settings are loaded and saved per profile. Active profile: {config.activeConfigProfile}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Branding
              </h3>
              <label className="mt-3 block text-sm text-ink-800 dark:text-slate-200">
                App name
                <input
                  type="text"
                  value={config.branding.appName}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            branding: {
                              ...prev.branding,
                              appName: event.target.value,
                            },
                          }
                        : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="mt-3 block text-sm text-ink-800 dark:text-slate-200">
                Logo URL
                <input
                  type="text"
                  value={config.branding.logoUrl}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            branding: {
                              ...prev.branding,
                              logoUrl: event.target.value,
                            },
                          }
                        : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="mt-3 block text-sm text-ink-800 dark:text-slate-200">
                Primary color (hex)
                <input
                  type="text"
                  value={config.branding.primaryColor}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            branding: {
                              ...prev.branding,
                              primaryColor: event.target.value,
                            },
                          }
                        : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>

            <label className="flex items-center gap-3 text-base font-semibold text-ink-900 dark:text-white">
              <input
                type="checkbox"
                checked={config.dbConfigEnabled}
                onChange={(event) =>
                  setConfig((prev: RuntimeAdminConfig | null) =>
                    prev ? { ...prev, dbConfigEnabled: event.target.checked } : prev,
                  )
                }
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Enable DB-backed config overrides
            </label>

            <div>
              <label className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Database provider
              </label>
              <select
                value={config.databaseProvider}
                onChange={(event) =>
                  setConfig((prev: RuntimeAdminConfig | null) =>
                    prev
                      ? {
                          ...prev,
                          databaseProvider: event.target.value as RuntimeAdminConfig["databaseProvider"],
                        }
                      : prev,
                  )
                }
                className="mt-2 w-full rounded-2xl border-surface-200 bg-white/80 text-lg text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white"
              >
                <option value="sqlite">sqlite</option>
                <option value="postgres">postgres</option>
                <option value="supabase-direct">supabase-direct</option>
              </select>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Auth providers
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {providerKeys.map((provider) => (
                  <label key={provider} className="flex items-center gap-2 rounded-2xl border border-surface-200 bg-white/60 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950/30">
                    <input
                      type="checkbox"
                      checked={config.authProviders[provider].enabled}
                      onChange={(event) =>
                        setConfig((prev: RuntimeAdminConfig | null) =>
                          prev
                            ? {
                                ...prev,
                                authProviders: {
                                  ...prev.authProviders,
                                  [provider]: {
                                    ...prev.authProviders[provider],
                                    enabled: event.target.checked,
                                  },
                                },
                              }
                            : prev,
                        )
                      }
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span className="capitalize text-ink-900 dark:text-white">{provider}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Discovery Studio
              </h3>
              <label className="mt-3 flex items-start gap-3 text-sm text-ink-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={config.discovery.allowClientSessionCreation}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            discovery: {
                              ...prev.discovery,
                              allowClientSessionCreation: event.target.checked,
                            },
                          }
                        : prev,
                    )
                  }
                  data-testid="discovery-settings-allow-client-session-creation"
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>
                  Allow clients to create discovery sessions from invite links.
                  <span className="mt-1 block text-xs text-ink-500 dark:text-slate-400">
                    When disabled, invitees can only resume sessions created in the admin dashboard.
                  </span>
                </span>
              </label>
              <div className="mt-4 grid gap-4 text-sm text-ink-800 dark:text-slate-200 sm:grid-cols-3">
                <label className="block">
                  Verification code length
                  <input
                    type="number"
                    min={4}
                    max={8}
                    step={1}
                    value={config.discovery.verificationCodeLength}
                    onChange={(event) =>
                      updateDiscoveryNumber("verificationCodeLength", Number(event.target.value), 4, 8)
                    }
                    data-testid="discovery-settings-verification-code-length"
                    className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1 block text-xs text-ink-500 dark:text-slate-400">4 to 8 digits.</span>
                </label>
                <label className="block">
                  Max verification attempts
                  <input
                    type="number"
                    min={3}
                    max={10}
                    step={1}
                    value={config.discovery.verificationMaxAttempts}
                    onChange={(event) =>
                      updateDiscoveryNumber("verificationMaxAttempts", Number(event.target.value), 3, 10)
                    }
                    data-testid="discovery-settings-verification-max-attempts"
                    className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1 block text-xs text-ink-500 dark:text-slate-400">
                    Lock after this many failed codes.
                  </span>
                </label>
                <label className="block">
                  Lockout duration (minutes)
                  <input
                    type="number"
                    min={1}
                    max={60}
                    step={1}
                    value={config.discovery.verificationLockMinutes}
                    onChange={(event) =>
                      updateDiscoveryNumber("verificationLockMinutes", Number(event.target.value), 1, 60)
                    }
                    data-testid="discovery-settings-verification-lock-minutes"
                    className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1 block text-xs text-ink-500 dark:text-slate-400">
                    How long invite verification is paused.
                  </span>
                </label>
              </div>
            </div>

            <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                Navigation labels
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ["dashboard", "Dashboard"],
                    ["workflows", "Workflows"],
                    ["logs", "Logs"],
                    ["settings", "Settings"],
                    ["admin", "Admin"],
                    ["authDiagnostics", "Auth"],
                    ["rbac", "RBAC"],
                    ["rbacAudit", "RBAC Audit"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block text-sm text-ink-800 dark:text-slate-200">
                    {label}
                    <input
                      type="text"
                      value={config.branding.navLabels[key]}
                      onChange={(event) =>
                        setConfig((prev: RuntimeAdminConfig | null) =>
                          prev
                            ? {
                                ...prev,
                                branding: {
                                  ...prev.branding,
                                  navLabels: {
                                    ...prev.branding.navLabels,
                                    [key]: event.target.value,
                                  },
                                },
                              }
                            : prev,
                        )
                      }
                      className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">OIDC</h3>
              <label className="mt-3 block text-sm text-ink-800 dark:text-slate-200">
                Discovery URL
                <input
                  type="text"
                  value={config.oidc.discoveryUrl}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            oidc: {
                              ...prev.oidc,
                              discoveryUrl: event.target.value,
                            },
                          }
                        : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="mt-3 block text-sm text-ink-800 dark:text-slate-200">
                Client ID
                <input
                  type="text"
                  value={config.oidc.clientId}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            oidc: {
                              ...prev.oidc,
                              clientId: event.target.value,
                            },
                          }
                        : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">SAML</h3>
              <label className="mt-3 block text-sm text-ink-800 dark:text-slate-200">
                Entry Point
                <input
                  type="text"
                  value={config.saml.entryPoint}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            saml: {
                              ...prev.saml,
                              entryPoint: event.target.value,
                            },
                          }
                        : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="mt-3 block text-sm text-ink-800 dark:text-slate-200">
                Entity ID
                <input
                  type="text"
                  value={config.saml.entityId}
                  onChange={(event) =>
                    setConfig((prev: RuntimeAdminConfig | null) =>
                      prev
                        ? {
                            ...prev,
                            saml: {
                              ...prev.saml,
                              entityId: event.target.value,
                            },
                          }
                        : prev,
                    )
                  }
                  className="mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void saveConfig()}
            disabled={!config.allowConfigWrites}
            className="rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-50"
          >
            Save Settings
          </button>
          <button
            type="button"
            onClick={() => void exportConfig()}
            className="rounded-2xl border border-surface-300 bg-white px-5 py-2 text-sm font-semibold text-ink-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            Export JSON
          </button>
          <label className="inline-flex cursor-pointer items-center rounded-2xl border border-surface-300 bg-white px-5 py-2 text-sm font-semibold text-ink-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            Import JSON
            <input
              type="file"
              accept="application/json"
              className="hidden"
              disabled={!config.allowConfigWrites || isImporting}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void importConfig(file);
                }
                event.currentTarget.value = "";
              }}
            />
          </label>
          {!config.allowConfigWrites ? (
            <p className="text-sm text-amber-700 dark:text-amber-300">Config writes are disabled by environment.</p>
          ) : null}
          {isImporting ? <p className="text-sm text-ink-600 dark:text-slate-300">Importing...</p> : null}
        </div>
      </SurfaceCard>

      {error ? <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p> : null}
      {message ? <p className="text-sm font-semibold text-brand-700 dark:text-brand-300">{message}</p> : null}
    </div>
  );
};
