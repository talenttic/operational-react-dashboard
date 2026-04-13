import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { getSession } from "../../auth/session";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { TablePagination } from "../../components/TablePagination";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/approval-workflows/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/approval-workflows/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
export const ApprovalWorkflowsPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const [workflows, setWorkflows] = useState([]);
    const [requests, setRequests] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [workflowsPage, setWorkflowsPage] = useState(1);
    const [requestsPage, setRequestsPage] = useState(1);
    const [notificationsPage, setNotificationsPage] = useState(1);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("workflows");
    const [requestQueueTab, setRequestQueueTab] = useState("pending");
    const [showCreateWorkflow, setShowCreateWorkflow] = useState(false);
    const [showCreateRequest, setShowCreateRequest] = useState(false);
    const [selectedWorkflow, setSelectedWorkflow] = useState(null);
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [policyHook, setPolicyHook] = useState(null);
    const currentUserId = getSession()?.user.id ?? "";
    const fetchWorkflows = async () => {
        setLoading(true);
        try {
            const response = await apiFetch(`${API_URL}/plugin/approval-workflows/workflows`);
            if (!response.ok) {
                throw new Error(`Failed to fetch workflows (${response.status})`);
            }
            const data = await response.json();
            setWorkflows(data.data || []);
        }
        catch (error) {
            console.error("Failed to fetch workflows", error);
            alert("Failed to load workflows");
        }
        finally {
            setLoading(false);
        }
    };
    const fetchRequests = async () => {
        setLoading(true);
        try {
            const response = await apiFetch(`${API_URL}/plugin/approval-workflows/requests`);
            if (!response.ok) {
                throw new Error(`Failed to fetch requests (${response.status})`);
            }
            const data = await response.json();
            setRequests(data.data || []);
        }
        catch (error) {
            console.error("Failed to fetch requests", error);
            alert("Failed to load requests");
        }
        finally {
            setLoading(false);
        }
    };
    const fetchNotifications = async () => {
        setLoading(true);
        try {
            const response = await apiFetch(`${API_URL}/plugin/approval-workflows/notifications`);
            if (!response.ok) {
                throw new Error(`Failed to fetch notifications (${response.status})`);
            }
            const data = await response.json();
            setNotifications(data.data || []);
        }
        catch (error) {
            console.error("Failed to fetch notifications", error);
            alert("Failed to load notifications");
        }
        finally {
            setLoading(false);
        }
    };
    const fetchPolicyHook = async () => {
        try {
            const response = await apiFetch(`${API_URL}/plugin/approval-workflows/policy-hook`);
            if (!response.ok) {
                throw new Error(`Failed to fetch policy hook (${response.status})`);
            }
            const data = await response.json();
            setPolicyHook(data.data || null);
        }
        catch (error) {
            console.error("Failed to fetch policy hook", error);
        }
    };
    useEffect(() => {
        fetchWorkflows();
        fetchRequests();
        fetchNotifications();
        fetchPolicyHook();
    }, []);
    const handleCreateWorkflow = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const workflowData = {
            name: formData.get("name"),
            description: formData.get("description"),
            approvers: formData.get("approvers"),
            conditions: formData.get("conditions"),
        };
        try {
            const response = await apiFetch(`${API_URL}/plugin/approval-workflows/workflows`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    ...workflowData,
                    approvers: workflowData.approvers.split(",").map(a => a.trim()),
                    conditions: JSON.parse(workflowData.conditions),
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create workflow (${response.status})`);
            }
            alert("Workflow created successfully");
            setShowCreateWorkflow(false);
            fetchWorkflows();
        }
        catch (error) {
            console.error("Failed to create workflow", error);
            alert("Failed to create workflow");
        }
    };
    const handleCreateRequest = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const requestData = {
            workflowId: formData.get("workflowId"),
            resourceType: formData.get("resourceType"),
            resourceId: formData.get("resourceId"),
            action: formData.get("action"),
            metadata: formData.get("metadata"),
        };
        try {
            const response = await apiFetch(`${API_URL}/plugin/approval-workflows/requests`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    ...requestData,
                    metadata: JSON.parse(requestData.metadata),
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create request (${response.status})`);
            }
            alert("Request created successfully");
            setShowCreateRequest(false);
            fetchRequests();
        }
        catch (error) {
            console.error("Failed to create request", error);
            alert("Failed to create request");
        }
    };
    const handleMakeDecision = async (requestId, decision, comments) => {
        try {
            const response = await apiFetch(`${API_URL}/plugin/approval-workflows/requests/${requestId}/decision`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    decision,
                    comments,
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to make decision (${response.status})`);
            }
            alert(`Request ${decision}ed successfully`);
            fetchRequests();
            fetchNotifications();
        }
        catch (error) {
            console.error("Failed to make decision", error);
            alert("Failed to make decision");
        }
    };
    const getStatusColor = (status) => {
        switch (status) {
            case "active":
            case "approved":
                return "bg-green-100 text-green-800";
            case "inactive":
            case "pending":
                return "bg-yellow-100 text-yellow-800";
            case "archived":
            case "rejected":
            case "cancelled":
                return "bg-red-100 text-red-800";
            default:
                return "bg-gray-100 text-gray-800";
        }
    };
    const requestIdsAssignedToMe = useMemo(() => {
        return new Set(notifications
            .map((item) => item.requestId)
            .filter((requestId) => Boolean(requestId)));
    }, [notifications]);
    const filteredRequests = useMemo(() => {
        if (requestQueueTab === "pending") {
            return requests.filter((request) => request.status === "pending");
        }
        if (requestQueueTab === "mine") {
            return requests.filter((request) => request.requesterId === currentUserId || requestIdsAssignedToMe.has(request.id));
        }
        return requests.filter((request) => request.status !== "pending");
    }, [currentUserId, requestIdsAssignedToMe, requestQueueTab, requests]);
    const queueTabCounts = useMemo(() => ({
        pending: requests.filter((request) => request.status === "pending").length,
        mine: requests.filter((request) => request.requesterId === currentUserId || requestIdsAssignedToMe.has(request.id))
            .length,
        closed: requests.filter((request) => request.status !== "pending").length,
    }), [currentUserId, requestIdsAssignedToMe, requests]);
    const workflowsPageSize = 10;
    const requestsPageSize = 10;
    const notificationsPageSize = 10;
    const workflowsTotalPages = Math.max(1, Math.ceil(workflows.length / workflowsPageSize));
    const safeWorkflowsPage = Math.min(workflowsPage, workflowsTotalPages);
    const workflowsStart = (safeWorkflowsPage - 1) * workflowsPageSize;
    const pagedWorkflows = workflows.slice(workflowsStart, workflowsStart + workflowsPageSize);
    const requestsTotalPages = Math.max(1, Math.ceil(filteredRequests.length / requestsPageSize));
    const safeRequestsPage = Math.min(requestsPage, requestsTotalPages);
    const requestsStart = (safeRequestsPage - 1) * requestsPageSize;
    const pagedRequests = filteredRequests.slice(requestsStart, requestsStart + requestsPageSize);
    const notificationsTotalPages = Math.max(1, Math.ceil(notifications.length / notificationsPageSize));
    const safeNotificationsPage = Math.min(notificationsPage, notificationsTotalPages);
    const notificationsStart = (safeNotificationsPage - 1) * notificationsPageSize;
    const pagedNotifications = notifications.slice(notificationsStart, notificationsStart + notificationsPageSize);
    useEffect(() => {
        setRequestsPage(1);
    }, [requestQueueTab]);
    useEffect(() => {
        if (workflowsPage !== safeWorkflowsPage) {
            setWorkflowsPage(safeWorkflowsPage);
        }
    }, [safeWorkflowsPage, workflowsPage]);
    useEffect(() => {
        if (requestsPage !== safeRequestsPage) {
            setRequestsPage(safeRequestsPage);
        }
    }, [requestsPage, safeRequestsPage]);
    useEffect(() => {
        if (notificationsPage !== safeNotificationsPage) {
            setNotificationsPage(safeNotificationsPage);
        }
    }, [notificationsPage, safeNotificationsPage]);
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/approval-workflows" : `/plugins/approval-workflows/${section}`);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Approval Workflows", subtitle: "Manage approval workflows, request queues, and decision trails with policy integration." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Approvals Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "approval-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Workflows, requests, notifications, and policy hook panel" })] }), _jsxs("button", { type: "button", "data-testid": "approval-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Approval chains, queue behavior, and escalation defaults" })] }), _jsxs("button", { type: "button", "data-testid": "approval-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", "data-testid": "approval-settings-chain-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Approval Chains" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure required approvers, minimum approvals, and fallback paths for time-sensitive requests." })] }), _jsxs(SurfaceCard, { className: "p-5", "data-testid": "approval-settings-escalation-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Escalation Defaults" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Escalate stalled requests to designated roles and notify downstream workflow owners." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", "data-testid": "approval-info-purpose-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Approval Workflows controls high-risk actions with auditable decisions and queue-based review." })] }), _jsxs(SurfaceCard, { className: "p-5", "data-testid": "approval-info-integrations-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Integrations" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Integrates with Policy Engine, Notifications, and Workflow runners for enforceable approval gates." })] }), _jsxs(SurfaceCard, { className: "p-5", "data-testid": "approval-info-example-card", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Create request for production dispatch, approve/reject in queue, then emit downstream decision events." })] })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-2xl font-bold", children: "Approval Workflows" }), _jsx("p", { className: "text-muted-foreground", children: "Manage approval workflows and requests" })] }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => setShowCreateWorkflow(true), className: "inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create Workflow" }), _jsx("button", { onClick: () => setShowCreateRequest(true), className: "inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create Request" })] })] }), _jsx(SurfaceCard, { className: "p-3", children: _jsx("div", { className: "flex flex-wrap gap-2", children: [
                                                { id: "workflows", label: "Workflows" },
                                                { id: "requests", label: "Requests" },
                                                { id: "notifications", label: "Notifications" },
                                            ].map((tab) => (_jsx("button", { type: "button", onClick: () => setActiveTab(tab.id), className: [
                                                    "rounded-lg px-3 py-1.5 text-sm font-medium",
                                                    activeTab === tab.id
                                                        ? "bg-brand-600 text-white"
                                                        : "border border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
                                                ].join(" "), children: tab.label }, tab.id))) }) }), policyHook?.enabled ? (_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: "Policy Hook Integration" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Approval decisions can be pre-evaluated via Policy Engine before high-risk actions." }), _jsxs("div", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Endpoint: ", _jsx("code", { children: policyHook.evaluateEndpoint }), " \u00B7 Default outcome:", " ", _jsx("code", { children: policyHook.defaultOutcome })] }), _jsx("div", { className: "mt-3", children: _jsx(Link, { to: policyHook.targetPluginRoute, className: "inline-flex rounded-md border border-surface-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-surface-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Open Policy Engine" }) })] })) : null, _jsxs("div", { className: "space-y-6", children: [activeTab === "workflows" && (_jsxs(SurfaceCard, { className: "p-6", children: [_jsx(TablePagination, { className: "mb-3 text-xs text-gray-500 dark:text-gray-400", totalItems: workflows.length, page: safeWorkflowsPage, pageSize: workflowsPageSize, onPageChange: setWorkflowsPage }), _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Name" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Description" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Status" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Approvers" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Created" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Actions" })] }) }), _jsx("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: pagedWorkflows.map((workflow) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white", children: workflow.name }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: workflow.description }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(workflow.status)}`, children: workflow.status }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: _jsx("div", { className: "flex flex-wrap gap-1", children: workflow.approvers.map((approver) => (_jsx("span", { className: "inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200", children: approver }, approver))) }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: new Date(workflow.createdAt).toLocaleString() }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2", children: _jsx("button", { onClick: () => setSelectedWorkflow(workflow), className: "text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300", children: "View" }) })] }, workflow.id))) })] }) })] })), activeTab === "requests" && (_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("div", { className: "mb-4 flex flex-wrap gap-2", children: [
                                                            { id: "pending", label: "Pending", count: queueTabCounts.pending },
                                                            { id: "mine", label: "Mine", count: queueTabCounts.mine },
                                                            { id: "closed", label: "Closed", count: queueTabCounts.closed },
                                                        ].map((tab) => (_jsxs("button", { type: "button", onClick: () => setRequestQueueTab(tab.id), className: [
                                                                "rounded-lg px-3 py-1.5 text-xs font-semibold",
                                                                requestQueueTab === tab.id
                                                                    ? "bg-brand-600 text-white"
                                                                    : "border border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
                                                            ].join(" "), children: [tab.label, " (", tab.count, ")"] }, tab.id))) }), _jsx(TablePagination, { className: "mb-3 text-xs text-gray-500 dark:text-gray-400", totalItems: filteredRequests.length, page: safeRequestsPage, pageSize: requestsPageSize, onPageChange: setRequestsPage }), _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Resource" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Action" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Requester" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Status" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Created" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Actions" })] }) }), _jsxs("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: [pagedRequests.map((request) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsxs("div", { children: [_jsx("div", { className: "font-medium text-gray-900 dark:text-white", children: request.resourceType }), _jsx("div", { className: "text-sm text-gray-500 dark:text-gray-400", children: request.resourceId })] }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: request.action }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: request.requesterId }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(request.status)}`, children: request.status }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: new Date(request.createdAt).toLocaleString() }), _jsxs("td", { className: "px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2", children: [_jsx("button", { onClick: () => setSelectedRequest(request), className: "text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300", children: "View" }), request.status === "pending" && (_jsxs(_Fragment, { children: [_jsx("button", { onClick: () => handleMakeDecision(request.id, "approve"), className: "text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-300", children: "Approve" }), _jsx("button", { onClick: () => handleMakeDecision(request.id, "reject"), className: "text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300", children: "Reject" })] }))] })] }, request.id))), filteredRequests.length === 0 ? (_jsx("tr", { children: _jsx("td", { colSpan: 6, className: "px-6 py-8 text-center text-sm text-gray-500 dark:text-gray-400", children: "No requests in this queue." }) })) : null] })] }) })] })), activeTab === "notifications" && (_jsxs(SurfaceCard, { className: "p-6", children: [_jsx(TablePagination, { className: "mb-3 text-xs text-gray-500 dark:text-gray-400", totalItems: notifications.length, page: safeNotificationsPage, pageSize: notificationsPageSize, onPageChange: setNotificationsPage }), _jsx("div", { className: "space-y-4", children: pagedNotifications.map((notification) => (_jsx(SurfaceCard, { className: "p-4", children: _jsxs("div", { className: "flex justify-between items-start", children: [_jsxs("div", { className: "space-y-2", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: "inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200", children: notification.notificationType }), _jsx("span", { className: "text-sm text-gray-500 dark:text-gray-400", children: new Date(notification.sentAt).toLocaleString() })] }), _jsxs("p", { className: "text-sm text-gray-700 dark:text-gray-300", children: ["Request ", notification.requestId, " requires your attention"] })] }), _jsx("div", { className: "flex gap-2", children: _jsx("button", { onClick: () => {
                                                                                const request = requests.find(r => r.id === notification.requestId);
                                                                                if (request)
                                                                                    setSelectedRequest(request);
                                                                            }, className: "text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300", children: "View Request" }) })] }) }, notification.id))) })] }))] })] })) : null] })] }), showCreateWorkflow && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Create Workflow" }), _jsx("button", { onClick: () => setShowCreateWorkflow(false), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsxs("form", { onSubmit: handleCreateWorkflow, className: "space-y-4", children: [_jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "name", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Name" }), _jsx("input", { id: "name", name: "name", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "description", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Description" }), _jsx("textarea", { id: "description", name: "description", required: true, rows: 3, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "approvers", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Approvers (comma-separated)" }), _jsx("input", { id: "approvers", name: "approvers", placeholder: "user1@example.com, user2@example.com", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "conditions", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Conditions (JSON)" }), _jsx("textarea", { id: "conditions", name: "conditions", placeholder: '{"minApprovals": 1}', required: true, rows: 3, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "flex gap-2 justify-end", children: [_jsx("button", { type: "button", onClick: () => setShowCreateWorkflow(false), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Cancel" }), _jsx("button", { type: "submit", className: "px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create" })] })] })] }) })), showCreateRequest && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Create Request" }), _jsx("button", { onClick: () => setShowCreateRequest(false), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsxs("form", { onSubmit: handleCreateRequest, className: "space-y-4", children: [_jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "workflowId", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Workflow" }), _jsxs("select", { id: "workflowId", name: "workflowId", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white", children: [_jsx("option", { value: "", children: "Select a workflow" }), workflows.map((workflow) => (_jsx("option", { value: workflow.id, children: workflow.name }, workflow.id)))] })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "resourceType", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Resource Type" }), _jsx("input", { id: "resourceType", name: "resourceType", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "resourceId", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Resource ID" }), _jsx("input", { id: "resourceId", name: "resourceId", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "action", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Action" }), _jsx("input", { id: "action", name: "action", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "metadata", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Metadata (JSON)" }), _jsx("textarea", { id: "metadata", name: "metadata", placeholder: '{"details": "Additional request details"}', required: true, rows: 3, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "flex gap-2 justify-end", children: [_jsx("button", { type: "button", onClick: () => setShowCreateRequest(false), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Cancel" }), _jsx("button", { type: "submit", className: "px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create" })] })] })] }) })), selectedWorkflow && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: selectedWorkflow.name }), _jsx("button", { onClick: () => setSelectedWorkflow(null), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsx("p", { className: "text-sm text-gray-600 dark:text-gray-400 mb-4", children: selectedWorkflow.description }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Status" }), _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedWorkflow.status)}`, children: selectedWorkflow.status })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Created" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: new Date(selectedWorkflow.createdAt).toLocaleString() })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: "Approvers" }), _jsx("div", { className: "flex flex-wrap gap-2", children: selectedWorkflow.approvers.map((approver) => (_jsx("span", { className: "inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200", children: approver }, approver))) })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: "Conditions" }), _jsx("pre", { className: "mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm overflow-auto max-h-32", children: JSON.stringify(selectedWorkflow.conditions, null, 2) })] }), _jsx("div", { className: "flex justify-end", children: _jsx("button", { onClick: () => setSelectedWorkflow(null), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Close" }) })] })] }) })), selectedRequest && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Request Details" }), _jsx("button", { onClick: () => setSelectedRequest(null), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsxs("p", { className: "text-sm text-gray-600 dark:text-gray-400 mb-4", children: ["Request ID: ", selectedRequest.id] }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Resource" }), _jsxs("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: [selectedRequest.resourceType, " (", selectedRequest.resourceId, ")"] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Action" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: selectedRequest.action })] })] }), _jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Requester" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: selectedRequest.requesterId })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Status" }), _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedRequest.status)}`, children: selectedRequest.status })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: "Metadata" }), _jsx("pre", { className: "mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm overflow-auto max-h-32", children: JSON.stringify(selectedRequest.metadata, null, 2) })] }), _jsxs("div", { className: "flex justify-end gap-2", children: [_jsx("button", { onClick: () => setSelectedRequest(null), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Close" }), selectedRequest.status === "pending" && (_jsxs(_Fragment, { children: [_jsx("button", { onClick: () => handleMakeDecision(selectedRequest.id, "approve"), className: "px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500", children: "Approve" }), _jsx("button", { onClick: () => handleMakeDecision(selectedRequest.id, "reject"), className: "px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500", children: "Reject" })] }))] })] })] }) }))] }));
};
