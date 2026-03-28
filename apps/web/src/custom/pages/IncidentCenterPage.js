import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
export const IncidentCenterPage = () => {
    const [health, setHealth] = useState(null);
    const [error, setError] = useState("");
    useEffect(() => {
        void apiFetch(`${API_URL}/plugin/incident-center/health`)
            .then(async (response) => {
            if (!response.ok) {
                throw new Error(`Failed to load module health (${response.status})`);
            }
            const json = (await response.json());
            setHealth(json);
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Failed to load module health");
        });
    }, []);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Incident Center", subtitle: "Custom module scaffold generated in apps/web/src/custom and apps/api/src/custom." }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsxs("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: ["Module endpoint: ", _jsx("code", { children: "/plugin/incident-center/health" })] }), error ? _jsx("p", { className: "mt-3 text-sm font-medium text-red-600", children: error }) : null, health ? (_jsxs("div", { className: "mt-3 text-sm text-ink-700 dark:text-slate-200", children: [_jsxs("p", { children: ["Module: ", health.module] }), _jsxs("p", { children: ["Status: ", health.ok ? "ok" : "down"] }), _jsxs("p", { children: ["Timestamp: ", health.timestamp] })] })) : null] })] }));
};
