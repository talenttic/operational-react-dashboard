import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { Link, useLocation, useNavigate } from "react-router-dom";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/incidents/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/incidents/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
const severityColors = {
    critical: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
    high: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
    medium: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
    low: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
};
const statusColors = {
    open: "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200",
    investigating: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
    resolved: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
    closed: "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200",
};
export const IncidentManagementPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const [incidents, setIncidents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [pagination, setPagination] = useState({
        total: 0,
        limit: 50,
        offset: 0,
        pages: 0,
    });
    const [health, setHealth] = useState(null);
    const [error, setError] = useState("");
    const fetchIncidents = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                limit: pagination.limit.toString(),
                offset: pagination.offset.toString(),
            });
            const response = await apiFetch(`${API_URL}/plugin/incidents/incidents?${params}`);
            if (!response.ok) {
                throw new Error(`Failed to fetch incidents (${response.status})`);
            }
            const data = await response.json();
            setIncidents(data.data || []);
            setPagination(data.pagination || { total: 0, limit: 50, offset: 0, pages: 0 });
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to fetch incidents");
        }
        finally {
            setLoading(false);
        }
    };
    const fetchHealth = async () => {
        try {
            const response = await apiFetch(`${API_URL}/plugin/incidents/health`);
            if (!response.ok) {
                throw new Error(`Failed to fetch module health (${response.status})`);
            }
            const data = await response.json();
            setHealth(data);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load module health");
        }
    };
    useEffect(() => {
        fetchIncidents();
        fetchHealth();
    }, [pagination.offset, pagination.limit]);
    const handleUpdateStatus = async (incidentId, status) => {
        try {
            const response = await apiFetch(`${API_URL}/plugin/incidents/incidents/${incidentId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ status }),
            });
            if (!response.ok) {
                throw new Error(`Failed to update status (${response.status})`);
            }
            alert("Status updated successfully");
            fetchIncidents();
        }
        catch (err) {
            alert(err instanceof Error ? err.message : "Failed to update status");
        }
    };
    const handleCreateIncident = async () => {
        const title = prompt("Enter incident title:");
        if (!title)
            return;
        const description = prompt("Enter incident description:");
        if (!description)
            return;
        const severity = prompt("Enter severity (critical/high/medium/low):");
        if (!severity || !["critical", "high", "medium", "low"].includes(severity)) {
            alert("Invalid severity");
            return;
        }
        try {
            const response = await apiFetch(`${API_URL}/plugin/incidents/incidents`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ title, description, severity }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create incident (${response.status})`);
            }
            alert("Incident created successfully");
            fetchIncidents();
        }
        catch (err) {
            alert(err instanceof Error ? err.message : "Failed to create incident");
        }
    };
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/incidents" : `/plugins/incidents/${section}`);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Incident Management", subtitle: "Track and manage incidents with severity levels, assignments, and status tracking." }), _jsx("div", { className: "sr-only", "data-testid": "incidents-active-section", children: activeSection }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Incidents Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "incidents-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Incident table, assignments, status transitions, and health" })] }), _jsxs("button", { type: "button", "data-testid": "incidents-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "SLA and defaults guidance for incident operations" })] }), _jsxs("button", { type: "button", "data-testid": "incidents-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-4", children: [activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", "data-testid": "incidents-settings-sla-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "SLA Defaults" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Define target response and resolution windows by severity and route ownership." })] }), _jsxs(SurfaceCard, { className: "p-5", "data-testid": "incidents-settings-escalation-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Escalation Rules" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Escalate overdue or critical incidents to approval/notification workflows for coordinated response." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", "data-testid": "incidents-info-purpose-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Incident Management tracks operational issues with severity, ownership, and lifecycle transitions." })] }), _jsxs(SurfaceCard, { className: "p-5", "data-testid": "incidents-info-integrations-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Integrations" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Integrates with notifications, approvals, and queue/workflow ops for incident-driven automation." })] }), _jsxs(SurfaceCard, { className: "p-5", "data-testid": "incidents-info-example-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Create critical incident, assign owner, resolve with evidence, and close after stakeholder confirmation." })] })] })) : null, activeSection === "overview" ? (_jsxs(SurfaceCard, { className: "p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsxs("div", { className: "flex space-x-4", children: [_jsx("button", { onClick: handleCreateIncident, className: "inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create Incident" }), _jsx("button", { onClick: fetchIncidents, disabled: loading, className: "inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Refresh" })] }), _jsxs("div", { className: "text-sm text-ink-600 dark:text-slate-300", children: ["Module endpoint: ", _jsx("code", { children: "/plugin/incidents/health" })] })] }), error && (_jsx("div", { className: "mb-4 p-3 bg-red-50 border border-red-200 rounded-md", children: _jsx("span", { className: "text-red-600", children: error }) })), health && (_jsx("div", { className: "mb-4 p-3 bg-green-50 border border-green-200 rounded-md", children: _jsxs("div", { className: "text-sm", children: [_jsx("span", { className: "font-medium", children: "Module:" }), " ", health.module, _jsx("br", {}), _jsx("span", { className: "font-medium", children: "Status:" }), " ", health.ok ? "ok" : "down", _jsx("br", {}), _jsx("span", { className: "font-medium", children: "Timestamp:" }), " ", health.timestamp] }) })), loading ? (_jsx("div", { className: "flex justify-center py-8", children: _jsx("div", { className: "animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600" }) })) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Title" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Severity" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Status" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Assignee" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Reporter" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Created" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Actions" })] }) }), _jsx("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: incidents.map((incident) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsxs("div", { children: [_jsx("div", { className: "text-sm font-medium text-gray-900 dark:text-white", children: incident.title }), _jsx("div", { className: "text-sm text-gray-500 dark:text-gray-400", children: new Date(incident.createdAt).toLocaleString() })] }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 inline-flex px-2 py-1 text-xs font-semibold rounded-full ${severityColors[incident.severity]}`, children: incident.severity.toUpperCase() }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsxs("div", { children: [_jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${statusColors[incident.status]}`, children: incident.status.toUpperCase() }), incident.resolvedAt && (_jsxs("div", { className: "text-xs text-gray-500 dark:text-gray-400 mt-1", children: ["Resolved: ", new Date(incident.resolvedAt).toLocaleString()] }))] }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white", children: incident.assigneeId || "Unassigned" }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white", children: incident.reporterId }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: new Date(incident.createdAt).toLocaleString() }), _jsxs("td", { className: "px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2", children: [_jsx(Link, { to: `/plugins/incidents/${incident.id}`, className: "text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300", children: "View Details" }), incident.status !== "resolved" && incident.status !== "closed" && (_jsxs(_Fragment, { children: [_jsx("button", { onClick: () => {
                                                                                    const assigneeId = prompt("Enter assignee ID:");
                                                                                    if (assigneeId) {
                                                                                        // Handle assignment
                                                                                        alert("Assignment feature not yet implemented");
                                                                                    }
                                                                                }, className: "text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300", children: "Assign" }), _jsx("button", { onClick: () => handleUpdateStatus(incident.id, "resolved"), className: "text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-300", children: "Resolve" })] })), incident.status === "resolved" && (_jsx("button", { onClick: () => handleUpdateStatus(incident.id, "closed"), className: "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-300", children: "Close" }))] })] }, incident.id))) })] }) })), pagination.total > 0 && (_jsxs("div", { className: "mt-4 flex justify-between items-center", children: [_jsxs("div", { className: "text-sm text-gray-700 dark:text-gray-300", children: ["Showing ", pagination.offset + 1, " to ", Math.min(pagination.offset + pagination.limit, pagination.total), " of ", pagination.total, " incidents"] }), _jsxs("div", { className: "flex space-x-2", children: [_jsx("button", { onClick: () => setPagination(prev => ({
                                                            ...prev,
                                                            offset: Math.max(0, prev.offset - prev.limit),
                                                        })), disabled: pagination.offset === 0, className: "px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50", children: "Previous" }), _jsx("button", { onClick: () => setPagination(prev => ({
                                                            ...prev,
                                                            offset: Math.min(prev.total - prev.limit, prev.offset + prev.limit),
                                                        })), disabled: pagination.offset + pagination.limit >= pagination.total, className: "px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50", children: "Next" })] })] }))] })) : null] })] })] }));
};
