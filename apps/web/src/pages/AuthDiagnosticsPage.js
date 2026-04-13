import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { API_URL } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
export const AuthDiagnosticsPage = () => {
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    useEffect(() => {
        void apiFetch(`${API_URL}/auth/diagnostics`)
            .then(async (response) => {
            if (!response.ok) {
                const json = (await response.json().catch(() => ({})));
                throw new Error(json.error ?? `Diagnostics request failed (${response.status})`);
            }
            return (await response.json());
        })
            .then((json) => setData(json))
            .catch((err) => setError(err.message));
    }, []);
    const providers = [
        { key: "direct", title: "Direct" },
        { key: "oidc", title: "OIDC" },
        { key: "saml", title: "SAML" },
    ];
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Auth Diagnostics", subtitle: "Validate auth provider configuration and runtime readiness." }), error ? (_jsx(SurfaceCard, { className: "border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200", children: error })) : null, !data ? (_jsx(SurfaceCard, { className: "p-4 text-sm text-ink-600 dark:text-slate-300", children: "Loading diagnostics..." })) : (_jsx("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-3", children: providers.map((provider) => {
                    const item = data[provider.key];
                    return (_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: provider.title }), _jsxs("p", { className: "mt-2 text-sm text-ink-700 dark:text-slate-200", children: ["Enabled:", " ", _jsx("span", { className: item.enabled ? "font-semibold text-emerald-600" : "font-semibold text-ink-500", children: item.enabled ? "yes" : "no" })] }), _jsxs("p", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Ready:", " ", _jsx("span", { className: item.ready ? "font-semibold text-emerald-600" : "font-semibold text-amber-600", children: item.ready ? "yes" : "no" })] }), _jsx("ul", { className: "mt-3 space-y-2 text-sm", children: item.checks.map((check) => (_jsxs("li", { className: "rounded-lg border border-surface-200 p-2 dark:border-slate-800", children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: check.name }), _jsx("p", { className: "text-ink-600 dark:text-slate-300", children: check.detail })] }, check.name))) })] }, provider.key));
                }) })), data ? (_jsxs(SurfaceCard, { className: "p-5 text-sm text-ink-700 dark:text-slate-200", children: [_jsxs("p", { children: ["Pending OIDC states: ", data.runtime.pendingOidcStates] }), _jsxs("p", { className: "mt-2 break-all", children: ["OIDC post-login redirect: ", data.runtime.postLoginRedirects.oidc] }), _jsxs("p", { className: "mt-2 break-all", children: ["SAML post-login redirect: ", data.runtime.postLoginRedirects.saml] })] })) : null] }));
};
