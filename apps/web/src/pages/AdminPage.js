import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { apiFetch } from "../auth/apiFetch";
export const AdminPage = () => {
    const [health, setHealth] = useState(null);
    const [config, setConfig] = useState(null);
    const [sessions, setSessions] = useState([]);
    const [sessionError, setSessionError] = useState("");
    useEffect(() => {
        void fetch(`${API_URL}/health`)
            .then((response) => response.json())
            .then((json) => setHealth(json))
            .catch(() => setHealth(null));
        void fetch(`${API_URL}/config/public`)
            .then((response) => response.json())
            .then((json) => setConfig(json))
            .catch(() => setConfig(null));
        void apiFetch(`${API_URL}/auth/sessions?limit=25`)
            .then(async (response) => {
            if (!response.ok) {
                const json = (await response.json().catch(() => ({})));
                throw new Error(json.error ?? "Unable to load sessions");
            }
            return response.json();
        })
            .then((json) => setSessions(json.data))
            .catch((error) => setSessionError(error instanceof Error ? error.message : "Unable to load sessions"));
    }, []);
    const revokeSession = async (id) => {
        setSessionError("");
        const response = await apiFetch(`${API_URL}/auth/sessions/${encodeURIComponent(id)}/revoke`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "admin_ui_revoke" }),
        });
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setSessionError(json.error ?? "Unable to revoke session");
            return;
        }
        setSessions((prev) => prev.map((item) => item.id === id ? { ...item, revokedAt: new Date().toISOString(), current: false } : item));
    };
    const authProviders = useMemo(() => [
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
    ], [config]);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Admin Operations", subtitle: "Minimal administrative overview for configuration, access control, and runtime status." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-3", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Runtime Health" }), _jsxs("div", { className: "mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200", children: [_jsxs("p", { children: ["API:", " ", _jsx("span", { className: health?.ok ? "font-semibold text-emerald-600" : "font-semibold text-red-600", children: health?.ok ? "up" : "down" })] }), _jsxs("p", { children: ["Config source: ", health?.configSource ?? "-"] }), _jsxs("p", { children: ["Database: ", health?.databaseProvider ?? "-"] }), _jsxs("p", { children: ["DB readiness:", " ", health?.databaseStatus?.ready === true
                                                ? "ready"
                                                : health?.databaseStatus?.ready === false
                                                    ? "not ready"
                                                    : "-"] })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Auth Providers" }), _jsx("div", { className: "mt-4 space-y-2 text-sm text-ink-700 dark:text-slate-200", children: authProviders.map((provider) => (_jsxs("p", { children: [provider.label, ":", " ", _jsx("span", { className: provider.enabled ? "font-semibold text-emerald-600" : "font-semibold text-ink-500", children: provider.enabled ? "enabled" : "disabled" })] }, provider.key))) })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Admin Links" }), _jsxs("div", { className: "mt-4 flex flex-wrap gap-2", children: [_jsx(Link, { to: "/settings", className: "inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white", children: "Settings" }), _jsx(Link, { to: "/admin/rbac", className: "inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white", children: "RBAC Manager" }), _jsx(Link, { to: "/admin/users", className: "inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white", children: "Users" }), _jsx(Link, { to: "/logs", className: "inline-flex rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white", children: "Logs" })] })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Active Sessions" }), _jsx("p", { className: "mt-1 text-sm text-ink-500 dark:text-slate-400", children: "Revoke compromised or stale sessions directly from admin." }), _jsx("div", { className: "mt-4 space-y-2", children: sessions.map((session) => (_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-200 bg-white/70 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950/30", children: [_jsxs("div", { children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: session.user.email }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Created ", new Date(session.createdAt).toLocaleString(), " \u00B7 Expires", " ", new Date(session.expiresAt).toLocaleString()] })] }), _jsxs("div", { className: "flex items-center gap-2", children: [session.current ? (_jsx("span", { className: "rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700", children: "current" })) : null, session.revokedAt ? (_jsx("span", { className: "rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-100", children: "revoked" })) : (_jsx("button", { type: "button", onClick: () => void revokeSession(session.id), className: "rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white", children: "Revoke" }))] })] }, session.id))) }), sessionError ? _jsx("p", { className: "mt-3 text-sm font-semibold text-rose-700", children: sessionError }) : null] })] }));
};
