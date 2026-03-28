import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { isRuntimeAdminConfig, isRuntimeConfigExportPayload, } from "@shared";
import { API_URL } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
export const SettingsPage = () => {
    const providerKeys = ["direct", "oidc", "saml"];
    const [config, setConfig] = useState(null);
    const [selectedProfile, setSelectedProfile] = useState("default");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [isImporting, setIsImporting] = useState(false);
    const buildConfigUrl = (profile) => `${API_URL}/config/admin?profile=${encodeURIComponent(profile)}`;
    const loadConfig = async (profile) => {
        const response = await apiFetch(buildConfigUrl(profile));
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to load settings");
            return;
        }
        const payload = (await response.json());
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
        const patch = {
            dbConfigEnabled: config.dbConfigEnabled,
            databaseProvider: config.databaseProvider,
            authProviders: config.authProviders,
            branding: config.branding,
            oidc: config.oidc,
            saml: config.saml,
        };
        const response = await apiFetch(buildConfigUrl(selectedProfile), {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patch),
        });
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to save settings");
            return;
        }
        setMessage("Configuration saved.");
        await loadConfig(selectedProfile);
    };
    const exportConfig = async () => {
        setError("");
        setMessage("");
        const response = await apiFetch(`${API_URL}/config/admin/export?profile=${encodeURIComponent(selectedProfile)}`);
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to export settings");
            return;
        }
        const payload = (await response.json());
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
    const importConfig = async (file) => {
        setError("");
        setMessage("");
        setIsImporting(true);
        try {
            const raw = await file.text();
            const payload = JSON.parse(raw);
            const response = await apiFetch(`${API_URL}/config/admin/import?profile=${encodeURIComponent(selectedProfile)}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!response.ok) {
                const json = (await response.json().catch(() => ({})));
                setError(json.error ?? "Unable to import settings");
                return;
            }
            setMessage(`Imported configuration into ${selectedProfile}.`);
            await loadConfig(selectedProfile);
        }
        catch {
            setError("Invalid JSON file.");
        }
        finally {
            setIsImporting(false);
        }
    };
    if (!config) {
        return (_jsxs("div", { className: "space-y-4", children: [error ? (_jsx(SurfaceCard, { className: "border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200", children: error })) : null, _jsx("div", { className: "text-lg text-ink-500 dark:text-slate-300", children: "Loading settings..." })] }));
    }
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Runtime settings", subtitle: `Config source: ${config.source}` }), _jsx(SurfaceCard, { className: "p-5", children: _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("p", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Access control" }), _jsx("p", { className: "mt-1 text-sm text-ink-500 dark:text-slate-400", children: "Manage roles, permissions, user assignments, and file grants." })] }), _jsx(Link, { to: "/settings/rbac", className: "inline-flex rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float", children: "Open RBAC manager" })] }) }), _jsxs(SurfaceCard, { className: "space-y-6 p-6 md:p-8", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("label", { className: "block text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Config profile" }), _jsx("select", { value: selectedProfile, onChange: (event) => {
                                    setError("");
                                    setMessage("");
                                    setSelectedProfile(event.target.value);
                                }, className: "mt-2 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white", children: config.availableConfigProfiles.map((profile) => (_jsx("option", { value: profile, children: profile }, profile))) }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Settings are loaded and saved per profile. Active profile: ", config.activeConfigProfile] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-2", children: [_jsxs("div", { className: "space-y-5", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Branding" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["App name", _jsx("input", { type: "text", value: config.branding.appName, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                branding: {
                                                                    ...prev.branding,
                                                                    appName: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Logo URL", _jsx("input", { type: "text", value: config.branding.logoUrl, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                branding: {
                                                                    ...prev.branding,
                                                                    logoUrl: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Primary color (hex)", _jsx("input", { type: "text", value: config.branding.primaryColor, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                branding: {
                                                                    ...prev.branding,
                                                                    primaryColor: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] })] }), _jsxs("label", { className: "flex items-center gap-3 text-base font-semibold text-ink-900 dark:text-white", children: [_jsx("input", { type: "checkbox", checked: config.dbConfigEnabled, onChange: (event) => setConfig((prev) => prev ? { ...prev, dbConfigEnabled: event.target.checked } : prev), className: "h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), "Enable DB-backed config overrides"] }), _jsxs("div", { children: [_jsx("label", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Database provider" }), _jsxs("select", { value: config.databaseProvider, onChange: (event) => setConfig((prev) => prev
                                                    ? {
                                                        ...prev,
                                                        databaseProvider: event.target.value,
                                                    }
                                                    : prev), className: "mt-2 w-full rounded-2xl border-surface-200 bg-white/80 text-lg text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white", children: [_jsx("option", { value: "sqlite", children: "sqlite" }), _jsx("option", { value: "postgres", children: "postgres" }), _jsx("option", { value: "supabase-direct", children: "supabase-direct" })] })] }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Auth providers" }), _jsx("div", { className: "mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3", children: providerKeys.map((provider) => (_jsxs("label", { className: "flex items-center gap-2 rounded-2xl border border-surface-200 bg-white/60 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("input", { type: "checkbox", checked: config.authProviders[provider].enabled, onChange: (event) => setConfig((prev) => prev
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
                                                                : prev), className: "h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsx("span", { className: "capitalize text-ink-900 dark:text-white", children: provider })] }, provider))) })] }), _jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Navigation labels" }), _jsx("div", { className: "mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2", children: [
                                                    ["dashboard", "Dashboard"],
                                                    ["workflows", "Workflows"],
                                                    ["logs", "Logs"],
                                                    ["settings", "Settings"],
                                                    ["admin", "Admin"],
                                                    ["authDiagnostics", "Auth"],
                                                    ["rbac", "RBAC"],
                                                    ["rbacAudit", "RBAC Audit"],
                                                ].map(([key, label]) => (_jsxs("label", { className: "block text-sm text-ink-800 dark:text-slate-200", children: [label, _jsx("input", { type: "text", value: config.branding.navLabels[key], onChange: (event) => setConfig((prev) => prev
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
                                                                : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }, key))) })] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "OIDC" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Discovery URL", _jsx("input", { type: "text", value: config.oidc.discoveryUrl, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                oidc: {
                                                                    ...prev.oidc,
                                                                    discoveryUrl: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Client ID", _jsx("input", { type: "text", value: config.oidc.clientId, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                oidc: {
                                                                    ...prev.oidc,
                                                                    clientId: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] })] }), _jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "SAML" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Entry Point", _jsx("input", { type: "text", value: config.saml.entryPoint, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                saml: {
                                                                    ...prev.saml,
                                                                    entryPoint: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Entity ID", _jsx("input", { type: "text", value: config.saml.entityId, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                saml: {
                                                                    ...prev.saml,
                                                                    entityId: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] })] })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx("button", { type: "button", onClick: () => void saveConfig(), disabled: !config.allowConfigWrites, className: "rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-50", children: "Save Settings" }), _jsx("button", { type: "button", onClick: () => void exportConfig(), className: "rounded-2xl border border-surface-300 bg-white px-5 py-2 text-sm font-semibold text-ink-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100", children: "Export JSON" }), _jsxs("label", { className: "inline-flex cursor-pointer items-center rounded-2xl border border-surface-300 bg-white px-5 py-2 text-sm font-semibold text-ink-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100", children: ["Import JSON", _jsx("input", { type: "file", accept: "application/json", className: "hidden", disabled: !config.allowConfigWrites || isImporting, onChange: (event) => {
                                            const file = event.target.files?.[0];
                                            if (file) {
                                                void importConfig(file);
                                            }
                                            event.currentTarget.value = "";
                                        } })] }), !config.allowConfigWrites ? (_jsx("p", { className: "text-sm text-amber-700 dark:text-amber-300", children: "Config writes are disabled by environment." })) : null, isImporting ? _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Importing..." }) : null] })] }), error ? _jsx("p", { className: "text-sm font-semibold text-rose-700 dark:text-rose-300", children: error }) : null, message ? _jsx("p", { className: "text-sm font-semibold text-brand-700 dark:text-brand-300", children: message }) : null] }));
};
