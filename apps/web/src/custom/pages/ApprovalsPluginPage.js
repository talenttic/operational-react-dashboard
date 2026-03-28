import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
export const ApprovalsPluginPage = () => {
    const [status, setStatus] = useState(null);
    const [error, setError] = useState("");
    useEffect(() => {
        void apiFetch(`${API_URL}/plugin/approvals/status`)
            .then(async (response) => {
            if (!response.ok) {
                throw new Error(`Failed to load plugin status (${response.status})`);
            }
            setStatus((await response.json()));
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Unable to load plugin status");
        });
    }, []);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Approvals Plugin", subtitle: "Generated plugin page stub. Replace this with your feature UI." }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsxs("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: ["Health endpoint: ", _jsx("code", { children: "/plugin/approvals/status" })] }), error ? _jsx("p", { className: "mt-3 text-sm font-medium text-red-600", children: error }) : null, status ? (_jsxs("div", { className: "mt-3 text-sm text-ink-700 dark:text-slate-200", children: [_jsxs("p", { children: ["Plugin: ", status.plugin] }), _jsxs("p", { children: ["Status: ", status.ok ? "ok" : "down"] }), _jsxs("p", { children: ["Timestamp: ", status.timestamp] })] })) : null] })] }));
};
