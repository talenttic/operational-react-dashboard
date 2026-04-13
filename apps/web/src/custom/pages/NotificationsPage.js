import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/notifications/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/notifications/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
export const NotificationsPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const { data: canList } = useCan({ resource: "notifications", action: "list" });
    const { data: canUpdate } = useCan({ resource: "notifications", action: "update" });
    const { data: canTest } = useCan({ resource: "notifications", action: "test" });
    const [rules, setRules] = useState([]);
    const [deliveries, setDeliveries] = useState([]);
    const [rulesPage, setRulesPage] = useState(1);
    const [deliveriesPage, setDeliveriesPage] = useState(1);
    const [name, setName] = useState("");
    const [eventType, setEventType] = useState("incident.created");
    const [severity, setSeverity] = useState("warn");
    const [loading, setLoading] = useState(false);
    const [sendingTest, setSendingTest] = useState(false);
    const [updatingReadState, setUpdatingReadState] = useState(false);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");
    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/notifications/rules`);
            if (!response.ok) {
                throw new Error(`Failed to load rules (${response.status})`);
            }
            const payload = (await response.json());
            setRules(Array.isArray(payload.data) ? payload.data : []);
            const deliveriesResponse = await apiFetch(`${API_URL}/plugin/notifications/deliveries?limit=200`);
            if (deliveriesResponse.ok) {
                const deliveriesPayload = (await deliveriesResponse.json());
                setDeliveries(Array.isArray(deliveriesPayload.data) ? deliveriesPayload.data : []);
            }
            else {
                setDeliveries([]);
            }
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Unable to load rules");
        }
        finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        if (canList?.can) {
            void load();
        }
    }, [canList?.can, load]);
    const rulesPageSize = 10;
    const deliveriesPageSize = 10;
    const rulesTotalPages = Math.max(1, Math.ceil(rules.length / rulesPageSize));
    const safeRulesPage = Math.min(rulesPage, rulesTotalPages);
    const rulesStart = (safeRulesPage - 1) * rulesPageSize;
    const pagedRules = rules.slice(rulesStart, rulesStart + rulesPageSize);
    const deliveriesTotalPages = Math.max(1, Math.ceil(deliveries.length / deliveriesPageSize));
    const safeDeliveriesPage = Math.min(deliveriesPage, deliveriesTotalPages);
    const deliveriesStart = (safeDeliveriesPage - 1) * deliveriesPageSize;
    const pagedDeliveries = deliveries.slice(deliveriesStart, deliveriesStart + deliveriesPageSize);
    useEffect(() => {
        if (rulesPage !== safeRulesPage) {
            setRulesPage(safeRulesPage);
        }
    }, [rulesPage, safeRulesPage]);
    useEffect(() => {
        if (deliveriesPage !== safeDeliveriesPage) {
            setDeliveriesPage(safeDeliveriesPage);
        }
    }, [deliveriesPage, safeDeliveriesPage]);
    const createRule = async () => {
        setError("");
        setInfo("");
        const response = await apiFetch(`${API_URL}/plugin/notifications/rules`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name,
                eventType,
                severity,
                channelId: "channel_default",
                enabled: true,
            }),
        });
        if (!response.ok) {
            setError(`Failed to create rule (${response.status})`);
            return;
        }
        setName("");
        setInfo("Rule created.");
        await load();
    };
    const sendTest = async () => {
        setError("");
        setInfo("");
        setSendingTest(true);
        try {
            const response = await apiFetch(`${API_URL}/plugin/notifications/test`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ eventType, severity }),
            });
            if (!response.ok) {
                setError(`Failed to send test (${response.status})`);
                return;
            }
            setInfo("Test notification accepted.");
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to send test notification");
        }
        finally {
            setSendingTest(false);
        }
    };
    const setDeliveryReadState = async (deliveryId, read) => {
        setError("");
        setInfo("");
        setUpdatingReadState(true);
        try {
            const endpoint = read ? "read" : "unread";
            const response = await apiFetch(`${API_URL}/plugin/notifications/deliveries/${encodeURIComponent(deliveryId)}/${endpoint}`, {
                method: "POST",
            });
            if (!response.ok) {
                setError(`Failed to update delivery state (${response.status})`);
                return;
            }
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update delivery state");
        }
        finally {
            setUpdatingReadState(false);
        }
    };
    const markVisibleRead = async () => {
        const ids = pagedDeliveries.filter((item) => !item.readAt).map((item) => item.id);
        if (ids.length === 0) {
            setInfo("No unread deliveries on this page.");
            return;
        }
        setError("");
        setInfo("");
        setUpdatingReadState(true);
        try {
            const response = await apiFetch(`${API_URL}/plugin/notifications/deliveries/read`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ids }),
            });
            if (!response.ok) {
                setError(`Failed to mark deliveries as read (${response.status})`);
                return;
            }
            setInfo("Visible deliveries marked as read.");
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to mark deliveries as read");
        }
        finally {
            setUpdatingReadState(false);
        }
    };
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/notifications" : `/plugins/notifications/${section}`);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Notification Center", subtitle: "Manage alert rules and send test notifications." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Notifications Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "notifications-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Rules, test sends, and recent delivery status" })] }), _jsxs("button", { type: "button", "data-testid": "notifications-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Routing defaults, channels, and retry behavior" })] }), _jsxs("button", { type: "button", "data-testid": "notifications-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Routing Defaults" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure fallback channels, event-to-severity mappings, and escalation destinations." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Reliability Controls" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Define retry windows, dead-letter behavior, and acknowledgement expectations." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Notification Center routes key operational events to the right channels and audiences." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Integrations" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Integrates with incident, policy, queue, and workflow systems for real-time alerting." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Define a high-severity rule, send a test event, and verify delivery status and acknowledgement." })] })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [!canList?.can ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-red-600", children: "Missing permission: notifications:list" }) })) : null, canList?.can ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Create Rule" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-3", children: [_jsx("input", { value: name, onChange: (event) => setName(event.target.value), placeholder: "Rule name", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: eventType, onChange: (event) => setEventType(event.target.value), placeholder: "Event type", className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { value: severity, onChange: (event) => setSeverity(event.target.value), className: "rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "info", children: "info" }), _jsx("option", { value: "warn", children: "warn" }), _jsx("option", { value: "error", children: "error" })] })] }), _jsxs("div", { className: "mt-3 flex items-center gap-3", children: [_jsx("button", { type: "button", onClick: () => void createRule(), disabled: !canUpdate?.can || !name.trim(), className: "rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60", children: "Add Rule" }), _jsx("button", { type: "button", onClick: () => void sendTest(), disabled: !canTest?.can || sendingTest, className: "rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60", children: sendingTest ? "Sending..." : "Send Test" }), info ? _jsx("p", { className: "text-sm text-emerald-600", children: info }) : null, error ? _jsx("p", { className: "text-sm text-red-600", children: error }) : null] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Rules" }), loading ? _jsx("p", { className: "mt-3 text-sm text-ink-500", children: "Loading..." }) : null, !loading ? (_jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3", totalItems: rules.length, page: safeRulesPage, pageSize: rulesPageSize, onPageChange: setRulesPage }), _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Name" }), _jsx("th", { className: "px-2 py-2", children: "Event" }), _jsx("th", { className: "px-2 py-2", children: "Severity" }), _jsx("th", { className: "px-2 py-2", children: "Enabled" }), _jsx("th", { className: "px-2 py-2", children: "Updated" })] }) }), _jsx("tbody", { children: pagedRules.map((rule) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2", children: rule.name }), _jsx("td", { className: "px-2 py-2", children: rule.eventType }), _jsx("td", { className: "px-2 py-2", children: rule.severity }), _jsx("td", { className: "px-2 py-2", children: rule.enabled ? "yes" : "no" }), _jsx("td", { className: "px-2 py-2", children: rule.updatedAt })] }, rule.id))) })] })] })) : null] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Recent Deliveries" }), _jsx("div", { className: "mt-3 flex justify-end", children: _jsx("button", { type: "button", onClick: () => void markVisibleRead(), disabled: updatingReadState || !canList?.can, className: "rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60", children: "Mark Visible Read" }) }), _jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3", totalItems: deliveries.length, page: safeDeliveriesPage, pageSize: deliveriesPageSize, onPageChange: setDeliveriesPage }), _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Event" }), _jsx("th", { className: "px-2 py-2", children: "Severity" }), _jsx("th", { className: "px-2 py-2", children: "Status" }), _jsx("th", { className: "px-2 py-2", children: "Detail" }), _jsx("th", { className: "px-2 py-2", children: "Created" }), _jsx("th", { className: "px-2 py-2", children: "Read" })] }) }), _jsx("tbody", { children: pagedDeliveries.map((delivery) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2", children: delivery.eventType }), _jsx("td", { className: "px-2 py-2", children: delivery.severity }), _jsx("td", { className: "px-2 py-2", children: delivery.status }), _jsx("td", { className: "px-2 py-2", children: delivery.detail }), _jsx("td", { className: "px-2 py-2", children: delivery.createdAt }), _jsx("td", { className: "px-2 py-2", children: _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: [
                                                                                                    "inline-flex rounded-full px-2 py-0.5 text-xs font-semibold",
                                                                                                    delivery.readAt
                                                                                                        ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                                                                                        : "bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200",
                                                                                                ].join(" "), children: delivery.readAt ? "Read" : "Unread" }), canList?.can ? (_jsx("button", { type: "button", onClick: () => void setDeliveryReadState(delivery.id, !delivery.readAt), disabled: updatingReadState, className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60", children: delivery.readAt ? "Mark Unread" : "Mark Read" })) : null] }) })] }, delivery.id))) })] })] })] })] })) : null] })) : null] })] })] }));
};
