import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/webhooks/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/webhooks/info")) {
        return "info";
    }
    return "overview";
};
const IconWebhook = () => (_jsxs("svg", { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [_jsx("path", { d: "M8 12a4 4 0 0 1 4-4h3" }), _jsx("path", { d: "M16 8a4 4 0 0 1 0 8h-2" }), _jsx("path", { d: "M7 14a3 3 0 1 0 0 6" }), _jsx("circle", { cx: "7", cy: "20", r: "1.3", fill: "currentColor", stroke: "none" })] }));
const IconSettings = () => (_jsxs("svg", { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [_jsx("path", { d: "M10 3h4l.8 2.4a7.8 7.8 0 0 1 1.8.8L19 5l3 3-1.2 2.4c.3.6.5 1.2.7 1.9L24 13v4l-2.5.7c-.2.7-.4 1.3-.7 1.9L22 22l-3 3-2.4-1.2c-.6.3-1.2.5-1.8.7L14 27h-4l-.8-2.5c-.6-.2-1.2-.4-1.8-.7L5 25l-3-3 1.2-2.4a8 8 0 0 1-.7-1.9L0 17v-4l2.5-.7c.2-.7.4-1.3.7-1.9L2 8l3-3 2.4 1.2c.6-.3 1.2-.5 1.8-.8L10 3Z", transform: "scale(.8) translate(3 3)" }), _jsx("circle", { cx: "12", cy: "12", r: "3" })] }));
const IconInfo = () => (_jsxs("svg", { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [_jsx("circle", { cx: "12", cy: "12", r: "9" }), _jsx("path", { d: "M12 10v7" }), _jsx("circle", { cx: "12", cy: "7", r: "1", fill: "currentColor", stroke: "none" })] }));
const IconShield = () => (_jsx("svg", { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: _jsx("path", { d: "M12 3 4 6v6c0 5 3.2 8.5 8 10 4.8-1.5 8-5 8-10V6l-8-3Z" }) }));
const IconRetry = () => (_jsxs("svg", { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [_jsx("path", { d: "M20 12a8 8 0 1 1-2.3-5.6" }), _jsx("path", { d: "M20 4v5h-5" })] }));
const IconLink = () => (_jsxs("svg", { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [_jsx("path", { d: "M10 14 8 16a4 4 0 0 0 6 6l2-2" }), _jsx("path", { d: "M14 10 16 8a4 4 0 1 0-6-6L8 4" }), _jsx("path", { d: "m9 15 6-6" })] }));
export const WebhooksPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = useMemo(() => resolveSection(location.pathname), [location.pathname]);
    const [endpoints, setEndpoints] = useState([]);
    const [deliveries, setDeliveries] = useState([]);
    const [endpointsPage, setEndpointsPage] = useState(1);
    const [deliveriesPage, setDeliveriesPage] = useState(1);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");
    const [name, setName] = useState("");
    const [url, setUrl] = useState("");
    const [provider, setProvider] = useState("discord");
    const [eventFilters, setEventFilters] = useState("admin.config.update,admin.session.revoke,auth.login.direct");
    const [secret, setSecret] = useState("");
    const [maxAttempts, setMaxAttempts] = useState(3);
    const [testingId, setTestingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [editingEndpoint, setEditingEndpoint] = useState(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
    const { data: canList } = useCan({ resource: "webhooks", action: "list" });
    const { data: canUpdate } = useCan({ resource: "webhooks", action: "update" });
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/webhooks" : `/plugins/webhooks/${section}`);
    };
    const loadData = useCallback(async () => {
        setIsLoading(true);
        setError("");
        try {
            const [endpointsResponse, deliveriesResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/webhooks/endpoints`),
                apiFetch(`${API_URL}/plugin/webhooks/deliveries?limit=200`),
            ]);
            if (!endpointsResponse.ok) {
                throw new Error(`Failed to load webhook endpoints (${endpointsResponse.status})`);
            }
            if (!deliveriesResponse.ok) {
                throw new Error(`Failed to load webhook deliveries (${deliveriesResponse.status})`);
            }
            const endpointsJson = (await endpointsResponse.json());
            const deliveriesJson = (await deliveriesResponse.json());
            setEndpoints(Array.isArray(endpointsJson.data) ? endpointsJson.data : []);
            setDeliveries(Array.isArray(deliveriesJson.data) ? deliveriesJson.data : []);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load webhooks");
        }
        finally {
            setIsLoading(false);
        }
    }, []);
    useEffect(() => {
        if (!canList?.can || activeSection !== "overview") {
            return;
        }
        void loadData();
    }, [activeSection, canList?.can, loadData]);
    const endpointsPageSize = 10;
    const deliveriesPageSize = 10;
    const endpointsTotalPages = Math.max(1, Math.ceil(endpoints.length / endpointsPageSize));
    const safeEndpointsPage = Math.min(endpointsPage, endpointsTotalPages);
    const endpointsStart = (safeEndpointsPage - 1) * endpointsPageSize;
    const pagedEndpoints = endpoints.slice(endpointsStart, endpointsStart + endpointsPageSize);
    const deliveriesTotalPages = Math.max(1, Math.ceil(deliveries.length / deliveriesPageSize));
    const safeDeliveriesPage = Math.min(deliveriesPage, deliveriesTotalPages);
    const deliveriesStart = (safeDeliveriesPage - 1) * deliveriesPageSize;
    const pagedDeliveries = deliveries.slice(deliveriesStart, deliveriesStart + deliveriesPageSize);
    useEffect(() => {
        if (endpointsPage !== safeEndpointsPage) {
            setEndpointsPage(safeEndpointsPage);
        }
    }, [endpointsPage, safeEndpointsPage]);
    useEffect(() => {
        if (deliveriesPage !== safeDeliveriesPage) {
            setDeliveriesPage(safeDeliveriesPage);
        }
    }, [deliveriesPage, safeDeliveriesPage]);
    const createEndpoint = async () => {
        setIsSaving(true);
        setError("");
        setInfo("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/webhooks/endpoints`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    name,
                    url,
                    provider,
                    eventFilters: eventFilters
                        .split(",")
                        .map((item) => item.trim())
                        .filter(Boolean),
                    secret: secret.trim() || null,
                    maxAttempts,
                    enabled: true,
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create endpoint (${response.status})`);
            }
            setName("");
            setUrl("");
            setSecret("");
            setInfo("Webhook endpoint created.");
            await loadData();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create endpoint");
        }
        finally {
            setIsSaving(false);
        }
    };
    const sendTest = async (endpointId) => {
        setTestingId(endpointId);
        setError("");
        setInfo("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/webhooks/test`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ endpointId }),
            });
            if (!response.ok) {
                throw new Error(`Failed to send test event (${response.status})`);
            }
            setInfo("Test webhook queued.");
            await loadData();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to send test webhook");
        }
        finally {
            setTestingId(null);
        }
    };
    const toggleEndpoint = async (endpointId, enabled) => {
        setError("");
        setInfo("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/webhooks/endpoints/${endpointId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ enabled: !enabled }),
            });
            if (!response.ok) {
                throw new Error(`Failed to update endpoint (${response.status})`);
            }
            setInfo(`Endpoint ${!enabled ? "enabled" : "disabled"}.`);
            await loadData();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update endpoint");
        }
    };
    const deleteEndpoint = async (endpointId) => {
        setDeletingId(endpointId);
        setError("");
        setInfo("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/webhooks/endpoints/${endpointId}`, {
                method: "DELETE",
            });
            if (!response.ok) {
                throw new Error(`Failed to delete endpoint (${response.status})`);
            }
            setInfo("Endpoint deleted.");
            setShowDeleteConfirm(null);
            await loadData();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to delete endpoint");
        }
        finally {
            setDeletingId(null);
        }
    };
    const startEditing = (endpoint) => {
        setEditingEndpoint(endpoint);
        setName(endpoint.name);
        setUrl(endpoint.url);
        setProvider(endpoint.provider);
        setEventFilters(endpoint.eventFilters.join(", "));
        setMaxAttempts(endpoint.maxAttempts);
        setSecret("");
        // Scroll to top to show the edit form
        window.scrollTo({ top: 0, behavior: "smooth" });
    };
    const cancelEditing = () => {
        setEditingEndpoint(null);
        setName("");
        setUrl("");
        setProvider("discord");
        setEventFilters("admin.config.update,admin.session.revoke,auth.login.direct");
        setSecret("");
        setMaxAttempts(3);
    };
    const updateEndpoint = async () => {
        if (!editingEndpoint)
            return;
        setIsSaving(true);
        setError("");
        setInfo("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/webhooks/endpoints/${editingEndpoint.id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    name,
                    url,
                    provider,
                    eventFilters: eventFilters
                        .split(",")
                        .map((item) => item.trim())
                        .filter(Boolean),
                    secret: secret.trim() || null,
                    maxAttempts,
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to update endpoint (${response.status})`);
            }
            setInfo("Webhook endpoint updated.");
            cancelEditing();
            await loadData();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update endpoint");
        }
        finally {
            setIsSaving(false);
        }
    };
    const renderOverviewSection = () => (_jsxs(_Fragment, { children: [!canList?.can ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-red-600", children: "Missing permission: webhooks:list" }) })) : null, canList?.can ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: editingEndpoint ? "Edit endpoint" : "Create endpoint" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Name", _jsx("input", { type: "text", "data-testid": "webhooks-name", className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", value: name, onChange: (event) => setName(event.target.value) })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Provider", _jsxs("select", { "data-testid": "webhooks-provider", className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", value: provider, onChange: (event) => setProvider(event.target.value === "generic" ? "generic" : "discord"), children: [_jsx("option", { value: "discord", children: "discord" }), _jsx("option", { value: "generic", children: "generic" })] })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200 md:col-span-2", children: ["URL", _jsx("input", { type: "url", "data-testid": "webhooks-url", className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", value: url, onChange: (event) => setUrl(event.target.value) })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200 md:col-span-2", children: ["Event filters (comma separated; use ", _jsx("code", { children: "*" }), " for all)", _jsx("input", { type: "text", "data-testid": "webhooks-event-filters", className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", value: eventFilters, onChange: (event) => setEventFilters(event.target.value) })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Secret (optional)", _jsx("input", { type: "password", "data-testid": "webhooks-secret", className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", value: secret, onChange: (event) => setSecret(event.target.value) })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Max attempts", _jsx("input", { type: "number", min: 1, max: 10, "data-testid": "webhooks-max-attempts", className: "mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", value: maxAttempts, onChange: (event) => setMaxAttempts(Number(event.target.value) || 3) })] })] }), _jsxs("div", { className: "mt-4 flex items-center gap-3", children: [editingEndpoint ? (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", "data-testid": "webhooks-update", className: "rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60", disabled: !canUpdate?.can || isSaving || !name.trim() || !url.trim(), onClick: () => void updateEndpoint(), children: isSaving ? "Updating..." : "Update Endpoint" }), _jsx("button", { type: "button", className: "rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", onClick: cancelEditing, children: "Cancel" })] })) : (_jsx("button", { type: "button", "data-testid": "webhooks-create", className: "rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60", disabled: !canUpdate?.can || isSaving || !name.trim() || !url.trim(), onClick: () => void createEndpoint(), children: isSaving ? "Creating..." : "Create Endpoint" })), info ? _jsx("p", { className: "text-sm text-brand-700", children: info }) : null, error ? _jsx("p", { className: "text-sm text-red-600", children: error }) : null] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Endpoints" }), isLoading ? _jsx("p", { className: "mt-3 text-sm text-ink-500", children: "Loading endpoints..." }) : null, !isLoading ? (_jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3", totalItems: endpoints.length, page: safeEndpointsPage, pageSize: endpointsPageSize, onPageChange: setEndpointsPage }), _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", "data-testid": "webhooks-endpoints-table", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Name" }), _jsx("th", { className: "px-2 py-2", children: "Provider" }), _jsx("th", { className: "px-2 py-2", children: "Enabled" }), _jsx("th", { className: "px-2 py-2", children: "Events" }), _jsx("th", { className: "px-2 py-2", children: "Secret" }), _jsx("th", { className: "px-2 py-2", children: "Actions" })] }) }), _jsx("tbody", { children: pagedEndpoints.map((endpoint) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2", children: endpoint.name }), _jsx("td", { className: "px-2 py-2", children: endpoint.provider }), _jsx("td", { className: "px-2 py-2", children: _jsx("span", { className: `inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${endpoint.enabled
                                                                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                                                    : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`, children: endpoint.enabled ? "enabled" : "disabled" }) }), _jsx("td", { className: "px-2 py-2 text-xs", children: endpoint.eventFilters.join(", ") }), _jsx("td", { className: "px-2 py-2", children: endpoint.hasSecret ? "configured" : "none" }), _jsx("td", { className: "px-2 py-2", children: _jsxs("div", { className: "flex flex-wrap gap-1", children: [_jsx("button", { type: "button", "data-testid": "webhooks-test", className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", disabled: !canUpdate?.can || testingId === endpoint.id, onClick: () => void sendTest(endpoint.id), title: "Send test webhook", children: testingId === endpoint.id ? "..." : "Test" }), _jsx("button", { type: "button", "data-testid": "webhooks-edit", className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", disabled: !canUpdate?.can, onClick: () => startEditing(endpoint), title: "Edit endpoint", children: "Edit" }), _jsx("button", { type: "button", "data-testid": "webhooks-toggle", className: `rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-60 ${endpoint.enabled
                                                                            ? "border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300"
                                                                            : "border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-300"}`, disabled: !canUpdate?.can, onClick: () => void toggleEndpoint(endpoint.id, endpoint.enabled), title: endpoint.enabled ? "Disable endpoint" : "Enable endpoint", children: endpoint.enabled ? "Disable" : "Enable" }), _jsx("button", { type: "button", "data-testid": "webhooks-delete", className: "rounded-lg border border-rose-300 px-2 py-1 text-xs font-semibold text-rose-700 disabled:opacity-60 dark:border-rose-700 dark:text-rose-300", disabled: !canUpdate?.can || deletingId === endpoint.id, onClick: () => setShowDeleteConfirm(endpoint.id), title: "Delete endpoint", children: deletingId === endpoint.id ? "..." : "Delete" })] }) })] }, endpoint.id))) })] })] })) : null] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Recent deliveries" }), isLoading ? _jsx("p", { className: "mt-3 text-sm text-ink-500", children: "Loading deliveries..." }) : null, !isLoading ? (_jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3", totalItems: deliveries.length, page: safeDeliveriesPage, pageSize: deliveriesPageSize, onPageChange: setDeliveriesPage }), _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", "data-testid": "webhooks-deliveries-table", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Endpoint" }), _jsx("th", { className: "px-2 py-2", children: "Event" }), _jsx("th", { className: "px-2 py-2", children: "Status" }), _jsx("th", { className: "px-2 py-2", children: "Attempts" }), _jsx("th", { className: "px-2 py-2", children: "HTTP" }), _jsx("th", { className: "px-2 py-2", children: "Error" }), _jsx("th", { className: "px-2 py-2", children: "Created" })] }) }), _jsx("tbody", { children: pagedDeliveries.map((delivery) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2", children: delivery.endpointName }), _jsx("td", { className: "px-2 py-2", children: delivery.eventName }), _jsx("td", { className: "px-2 py-2", children: delivery.status }), _jsxs("td", { className: "px-2 py-2", children: [delivery.attempts, "/", delivery.maxAttempts] }), _jsx("td", { className: "px-2 py-2", children: delivery.responseStatus ?? "-" }), _jsx("td", { className: "px-2 py-2", children: delivery.lastError ?? "-" }), _jsx("td", { className: "px-2 py-2", children: delivery.createdAt })] }, delivery.id))) })] })] })) : null] })] })) : null] }));
    const renderSettingsSection = () => (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Webhook Plugin Settings" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Configure delivery behavior with simple controls. Each block explains what to change and why." })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("div", { className: "flex items-center gap-2 text-ink-900 dark:text-white", children: [_jsx(IconRetry, {}), _jsx("h4", { className: "font-semibold", children: "Retries & Delivery Stability" })] }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["Use ", _jsx("strong", { children: "Max attempts" }), " per endpoint to control retry depth for temporary outages."] }), _jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: "Recommended: 3 to 5 retries." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("div", { className: "flex items-center gap-2 text-ink-900 dark:text-white", children: [_jsx(IconShield, {}), _jsx("h4", { className: "font-semibold", children: "Security & Signature" })] }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["Set a ", _jsx("strong", { children: "Secret" }), " to sign payloads with HMAC (`X-Webhook-Signature`)."] }), _jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: "Use per-destination secrets and rotate regularly." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("div", { className: "flex items-center gap-2 text-ink-900 dark:text-white", children: [_jsx(IconWebhook, {}), _jsx("h4", { className: "font-semibold", children: "Event Filters" })] }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Limit events by listing comma-separated keys (`auth.login.direct`, `admin.config.update`)." }), _jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: "Use `*` only when you truly need all events." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("div", { className: "flex items-center gap-2 text-ink-900 dark:text-white", children: [_jsx(IconLink, {}), _jsx("h4", { className: "font-semibold", children: "Provider Profile" })] }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["Pick ", _jsx("strong", { children: "Discord" }), " for Discord-friendly formatting, or ", _jsx("strong", { children: "Generic" }), " for standard HTTP receivers."] }), _jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: "Switch provider based on destination requirements." })] })] })] }));
    const renderInfoSection = () => (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsxs("div", { className: "flex items-center gap-2 text-ink-900 dark:text-white", children: [_jsx(IconInfo, {}), _jsx("h3", { className: "text-base font-semibold", children: "About This Plugin" })] }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "The Webhooks plugin sends outbound activity events to external systems. It can run as a standalone integration module or as part of a larger automation pipeline." })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Where It Can Connect" }), _jsxs("ul", { className: "mt-2 list-disc space-y-1 pl-5 text-sm text-ink-600 dark:text-slate-300", children: [_jsx("li", { children: "Discord incoming webhooks" }), _jsx("li", { children: "Slack / Teams via generic webhook endpoints" }), _jsx("li", { children: "Zapier / Make / n8n webhook triggers" }), _jsx("li", { children: "Custom internal HTTP endpoints (security SIEM, audit collector, incident intake)" })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Example: forward `admin.config.update` and `auth.login.direct` to your incident channel to detect risky config changes quickly." }), _jsx("pre", { className: "mt-3 overflow-auto rounded-xl bg-white/60 p-3 text-xs text-ink-700 dark:bg-slate-950/50 dark:text-slate-200", children: `{
  "event": "admin.config.update",
  "status": "success",
  "actor": "admin@company.com",
  "correlationId": "corr_...",
  "timestamp": "2026-03-28T16:00:00.000Z"
}` })] })] }));
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Webhooks", subtitle: "Outbound integrations with quick access to overview, settings, and plugin information." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Webhooks Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "webhooks-nav-overview", onClick: () => goToSection("overview"), className: `w-full rounded-xl border px-3 py-2 text-left text-sm ${activeSection === "overview"
                                            ? "border-brand-400 bg-brand-50 text-brand-700"
                                            : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"}`, children: [_jsxs("span", { className: "inline-flex items-center gap-2 font-semibold", children: [_jsx(IconWebhook, {}), " Overview"] }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Endpoints and delivery history" })] }), _jsxs("button", { type: "button", "data-testid": "webhooks-nav-settings", onClick: () => goToSection("settings"), className: `w-full rounded-xl border px-3 py-2 text-left text-sm ${activeSection === "settings"
                                            ? "border-brand-400 bg-brand-50 text-brand-700"
                                            : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"}`, children: [_jsxs("span", { className: "inline-flex items-center gap-2 font-semibold", children: [_jsx(IconSettings, {}), " Settings"] }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Easy explanations for each control" })] }), _jsxs("button", { type: "button", "data-testid": "webhooks-nav-info", onClick: () => goToSection("info"), className: `w-full rounded-xl border px-3 py-2 text-left text-sm ${activeSection === "info"
                                            ? "border-brand-400 bg-brand-50 text-brand-700"
                                            : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"}`, children: [_jsxs("span", { className: "inline-flex items-center gap-2 font-semibold", children: [_jsx(IconInfo, {}), " App Info"] }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "What it does and where it connects" })] })] })] }), _jsxs("div", { className: "space-y-4", children: [activeSection === "overview" ? renderOverviewSection() : null, activeSection === "settings" ? renderSettingsSection() : null, activeSection === "info" ? renderInfoSection() : null] })] }), showDeleteConfirm ? (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4", children: _jsxs("div", { className: "w-full max-w-md rounded-xl border border-surface-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Delete Webhook Endpoint" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Are you sure you want to delete this webhook endpoint? This action cannot be undone." }), _jsxs("div", { className: "mt-4 flex justify-end gap-3", children: [_jsx("button", { type: "button", "data-testid": "webhooks-delete-cancel", className: "rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", onClick: () => setShowDeleteConfirm(null), children: "Cancel" }), _jsx("button", { type: "button", "data-testid": "webhooks-delete-confirm", className: "rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60", disabled: deletingId === showDeleteConfirm, onClick: () => void deleteEndpoint(showDeleteConfirm), children: deletingId === showDeleteConfirm ? "Deleting..." : "Delete" })] })] }) })) : null] }));
};
