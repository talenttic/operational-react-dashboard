import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { API_URL } from "../config/runtime";
import { getSession } from "../auth/session";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
export const SettingsPage = () => {
    const providerKeys = ["direct", "oidc", "saml"];
    const [config, setConfig] = useState(null);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const loadConfig = async () => {
        const session = getSession();
        if (!session) {
            setError("Not authenticated");
            return;
        }
        const response = await fetch(`${API_URL}/config/admin`, {
            headers: {
                Authorization: `Bearer ${session.token}`,
            },
        });
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to load settings");
            return;
        }
        setConfig((await response.json()));
    };
    useEffect(() => {
        void loadConfig();
    }, []);
    const saveConfig = async () => {
        const session = getSession();
        if (!session || !config) {
            return;
        }
        setError("");
        setMessage("");
        const patch = {
            dbConfigEnabled: config.dbConfigEnabled,
            databaseProvider: config.databaseProvider,
            authProviders: config.authProviders,
            oidc: config.oidc,
            saml: config.saml,
        };
        const response = await fetch(`${API_URL}/config/admin`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.token}`,
            },
            body: JSON.stringify(patch),
        });
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to save settings");
            return;
        }
        setMessage("Configuration saved.");
        await loadConfig();
    };
    if (!config) {
        return _jsx("div", { className: "text-lg text-ink-500 dark:text-slate-300", children: "Loading settings..." });
    }
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Runtime settings", subtitle: `Config source: ${config.source}` }), _jsxs(SurfaceCard, { className: "space-y-6 p-6 md:p-8", children: [_jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-2", children: [_jsxs("div", { className: "space-y-5", children: [_jsxs("label", { className: "flex items-center gap-3 text-base font-semibold text-ink-900 dark:text-white", children: [_jsx("input", { type: "checkbox", checked: config.dbConfigEnabled, onChange: (event) => setConfig((prev) => prev ? { ...prev, dbConfigEnabled: event.target.checked } : prev), className: "h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), "Enable DB-backed config overrides"] }), _jsxs("div", { children: [_jsx("label", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Database provider" }), _jsxs("select", { value: config.databaseProvider, onChange: (event) => setConfig((prev) => prev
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
                                                                : prev), className: "h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsx("span", { className: "capitalize text-ink-900 dark:text-white", children: provider })] }, provider))) })] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "OIDC" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Discovery URL", _jsx("input", { type: "text", value: config.oidc.discoveryUrl, onChange: (event) => setConfig((prev) => prev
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
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] })] })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx("button", { type: "button", onClick: () => void saveConfig(), disabled: !config.allowConfigWrites, className: "rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-50", children: "Save Settings" }), !config.allowConfigWrites ? (_jsx("p", { className: "text-sm text-amber-700 dark:text-amber-300", children: "Config writes are disabled by environment." })) : null] })] }), error ? _jsx("p", { className: "text-sm font-semibold text-rose-700 dark:text-rose-300", children: error }) : null, message ? _jsx("p", { className: "text-sm font-semibold text-brand-700 dark:text-brand-300", children: message }) : null] }));
};
