import React, { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { getSession } from "../../auth/session";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { TablePagination } from "../../components/TablePagination";

interface ApprovalWorkflow {
  id: string;
  name: string;
  description: string;
  status: "active" | "inactive" | "archived";
  approvers: string[];
  conditions: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

interface ApprovalRequest {
  id: string;
  workflowId: string;
  resourceType: string;
  resourceId: string;
  action: string;
  requesterId: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
}

interface ApprovalDecision {
  id: string;
  requestId: string;
  approverId: string;
  decision: "approve" | "reject";
  comments: string | null;
  createdAt: string;
}

interface ApprovalNotification {
  id: string;
  requestId: string;
  approverId: string;
  notificationType: "request" | "reminder" | "status_change";
  sentAt: string;
  deliveredAt: string | null;
  readAt: string | null;
}

interface ApprovalPolicyHookDescriptor {
  enabled: boolean;
  evaluateEndpoint: string;
  targetPluginRoute: string;
  defaultOutcome: "require_approval";
  supportedResources: string[];
  supportedActions: string[];
}

type ApprovalSection = "overview" | "settings" | "info";

const resolveSection = (pathname: string): ApprovalSection => {
  if (pathname.includes("/plugins/approval-workflows/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/approval-workflows/info")) {
    return "info";
  }
  return "overview";
};

const sectionClass = (active: boolean): string =>
  [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
  ].join(" ");

export const ApprovalWorkflowsPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = resolveSection(location.pathname);
  const [workflows, setWorkflows] = useState<ApprovalWorkflow[]>([]);
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [notifications, setNotifications] = useState<ApprovalNotification[]>([]);
  const [workflowsPage, setWorkflowsPage] = useState(1);
  const [requestsPage, setRequestsPage] = useState(1);
  const [notificationsPage, setNotificationsPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("workflows");
  const [requestQueueTab, setRequestQueueTab] = useState<"pending" | "mine" | "closed">("pending");
  const [showCreateWorkflow, setShowCreateWorkflow] = useState(false);
  const [showCreateRequest, setShowCreateRequest] = useState(false);
  const [selectedWorkflow, setSelectedWorkflow] = useState<ApprovalWorkflow | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<ApprovalRequest | null>(null);
  const [policyHook, setPolicyHook] = useState<ApprovalPolicyHookDescriptor | null>(null);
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
    } catch (error) {
      console.error("Failed to fetch workflows", error);
      alert("Failed to load workflows");
    } finally {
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
    } catch (error) {
      console.error("Failed to fetch requests", error);
      alert("Failed to load requests");
    } finally {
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
    } catch (error) {
      console.error("Failed to fetch notifications", error);
      alert("Failed to load notifications");
    } finally {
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
    } catch (error) {
      console.error("Failed to fetch policy hook", error);
    }
  };

  useEffect(() => {
    fetchWorkflows();
    fetchRequests();
    fetchNotifications();
    fetchPolicyHook();
  }, []);

  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    
    const workflowData = {
      name: formData.get("name") as string,
      description: formData.get("description") as string,
      approvers: formData.get("approvers") as string,
      conditions: formData.get("conditions") as string,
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
    } catch (error) {
      console.error("Failed to create workflow", error);
      alert("Failed to create workflow");
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    
    const requestData = {
      workflowId: formData.get("workflowId") as string,
      resourceType: formData.get("resourceType") as string,
      resourceId: formData.get("resourceId") as string,
      action: formData.get("action") as string,
      metadata: formData.get("metadata") as string,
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
    } catch (error) {
      console.error("Failed to create request", error);
      alert("Failed to create request");
    }
  };

  const handleMakeDecision = async (requestId: string, decision: "approve" | "reject", comments?: string) => {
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
    } catch (error) {
      console.error("Failed to make decision", error);
      alert("Failed to make decision");
    }
  };

  const getStatusColor = (status: string) => {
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
    return new Set(
      notifications
        .map((item) => item.requestId)
        .filter((requestId): requestId is string => Boolean(requestId)),
    );
  }, [notifications]);

  const filteredRequests = useMemo(() => {
    if (requestQueueTab === "pending") {
      return requests.filter((request) => request.status === "pending");
    }
    if (requestQueueTab === "mine") {
      return requests.filter(
        (request) => request.requesterId === currentUserId || requestIdsAssignedToMe.has(request.id),
      );
    }
    return requests.filter((request) => request.status !== "pending");
  }, [currentUserId, requestIdsAssignedToMe, requestQueueTab, requests]);

  const queueTabCounts = useMemo(
    () => ({
      pending: requests.filter((request) => request.status === "pending").length,
      mine: requests.filter((request) => request.requesterId === currentUserId || requestIdsAssignedToMe.has(request.id))
        .length,
      closed: requests.filter((request) => request.status !== "pending").length,
    }),
    [currentUserId, requestIdsAssignedToMe, requests],
  );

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
  const pagedNotifications = notifications.slice(
    notificationsStart,
    notificationsStart + notificationsPageSize,
  );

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

  const goToSection = (section: ApprovalSection) => {
    navigate(section === "overview" ? "/plugins/approval-workflows" : `/plugins/approval-workflows/${section}`);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Approval Workflows"
        subtitle="Manage approval workflows, request queues, and decision trails with policy integration."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Approvals Menu</h3>
          <div className="mt-3 space-y-2">
            <button type="button" data-testid="approval-nav-overview" onClick={() => goToSection("overview")} className={sectionClass(activeSection === "overview")}>
              <span className="font-semibold">Overview</span>
              <span className="mt-1 block text-xs opacity-80">Workflows, requests, notifications, and policy hook panel</span>
            </button>
            <button type="button" data-testid="approval-nav-settings" onClick={() => goToSection("settings")} className={sectionClass(activeSection === "settings")}>
              <span className="font-semibold">Settings</span>
              <span className="mt-1 block text-xs opacity-80">Approval chains, queue behavior, and escalation defaults</span>
            </button>
            <button type="button" data-testid="approval-nav-info" onClick={() => goToSection("info")} className={sectionClass(activeSection === "info")}>
              <span className="font-semibold">App Info</span>
              <span className="mt-1 block text-xs opacity-80">Purpose, integrations, and usage examples</span>
            </button>
          </div>
        </SurfaceCard>

        <div className="space-y-6">
          {activeSection === "settings" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SurfaceCard className="p-5" data-testid="approval-settings-chain-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Approval Chains</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Configure required approvers, minimum approvals, and fallback paths for time-sensitive requests.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5" data-testid="approval-settings-escalation-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Escalation Defaults</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Escalate stalled requests to designated roles and notify downstream workflow owners.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "info" ? (
            <div className="space-y-4">
              <SurfaceCard className="p-5" data-testid="approval-info-purpose-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Purpose</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Approval Workflows controls high-risk actions with auditable decisions and queue-based review.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5" data-testid="approval-info-integrations-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Integrations</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Integrates with Policy Engine, Notifications, and Workflow runners for enforceable approval gates.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5" data-testid="approval-info-example-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Example Usage</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Create request for production dispatch, approve/reject in queue, then emit downstream decision events.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "overview" ? (
            <>
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-2xl font-bold">Approval Workflows</h2>
                  <p className="text-muted-foreground">Manage approval workflows and requests</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowCreateWorkflow(true)}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                  >
                    Create Workflow
                  </button>
                  <button
                    onClick={() => setShowCreateRequest(true)}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                  >
                    Create Request
                  </button>
                </div>
              </div>

              <SurfaceCard className="p-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "workflows", label: "Workflows" },
                    { id: "requests", label: "Requests" },
                    { id: "notifications", label: "Notifications" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={[
                        "rounded-lg px-3 py-1.5 text-sm font-medium",
                        activeTab === tab.id
                          ? "bg-brand-600 text-white"
                          : "border border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
                      ].join(" ")}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </SurfaceCard>

              {policyHook?.enabled ? (
                <SurfaceCard className="p-4">
                  <h3 className="text-sm font-semibold text-ink-900 dark:text-white">Policy Hook Integration</h3>
                  <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                    Approval decisions can be pre-evaluated via Policy Engine before high-risk actions.
                  </p>
                  <div className="mt-2 text-xs text-ink-500 dark:text-slate-400">
                    Endpoint: <code>{policyHook.evaluateEndpoint}</code> · Default outcome:{" "}
                    <code>{policyHook.defaultOutcome}</code>
                  </div>
                  <div className="mt-3">
                    <Link
                      to={policyHook.targetPluginRoute}
                      className="inline-flex rounded-md border border-surface-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-surface-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Open Policy Engine
                    </Link>
                  </div>
                </SurfaceCard>
              ) : null}

              <div className="space-y-6">
        {/* Workflows Tab */}
        {activeTab === "workflows" && (
          <SurfaceCard className="p-6">
            <TablePagination
              className="mb-3 text-xs text-gray-500 dark:text-gray-400"
              totalItems={workflows.length}
              page={safeWorkflowsPage}
              pageSize={workflowsPageSize}
              onPageChange={setWorkflowsPage}
            />
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Description
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Approvers
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Created
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                  {pagedWorkflows.map((workflow) => (
                    <tr key={workflow.id}>
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                        {workflow.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {workflow.description}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(workflow.status)}`}>
                          {workflow.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        <div className="flex flex-wrap gap-1">
                          {workflow.approvers.map((approver) => (
                            <span key={approver} className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200">
                              {approver}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {new Date(workflow.createdAt).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                        <button
                          onClick={() => setSelectedWorkflow(workflow)}
                          className="text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}

        {/* Requests Tab */}
        {activeTab === "requests" && (
          <SurfaceCard className="p-6">
            <div className="mb-4 flex flex-wrap gap-2">
              {([
                { id: "pending", label: "Pending", count: queueTabCounts.pending },
                { id: "mine", label: "Mine", count: queueTabCounts.mine },
                { id: "closed", label: "Closed", count: queueTabCounts.closed },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRequestQueueTab(tab.id)}
                  className={[
                    "rounded-lg px-3 py-1.5 text-xs font-semibold",
                    requestQueueTab === tab.id
                      ? "bg-brand-600 text-white"
                      : "border border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
                  ].join(" ")}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
            <TablePagination
              className="mb-3 text-xs text-gray-500 dark:text-gray-400"
              totalItems={filteredRequests.length}
              page={safeRequestsPage}
              pageSize={requestsPageSize}
              onPageChange={setRequestsPage}
            />
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Resource
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Action
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Requester
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Created
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                  {pagedRequests.map((request) => (
                    <tr key={request.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="font-medium text-gray-900 dark:text-white">{request.resourceType}</div>
                          <div className="text-sm text-gray-500 dark:text-gray-400">{request.resourceId}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {request.action}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {request.requesterId}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(request.status)}`}>
                          {request.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {new Date(request.createdAt).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                        <button
                          onClick={() => setSelectedRequest(request)}
                          className="text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300"
                        >
                          View
                        </button>
                        {request.status === "pending" && (
                          <>
                            <button
                              onClick={() => handleMakeDecision(request.id, "approve")}
                              className="text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-300"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleMakeDecision(request.id, "reject")}
                              className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredRequests.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-8 text-center text-sm text-gray-500 dark:text-gray-400"
                      >
                        No requests in this queue.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}

        {/* Notifications Tab */}
        {activeTab === "notifications" && (
          <SurfaceCard className="p-6">
            <TablePagination
              className="mb-3 text-xs text-gray-500 dark:text-gray-400"
              totalItems={notifications.length}
              page={safeNotificationsPage}
              pageSize={notificationsPageSize}
              onPageChange={setNotificationsPage}
            />
            <div className="space-y-4">
              {pagedNotifications.map((notification) => (
                <SurfaceCard key={notification.id} className="p-4">
                  <div className="flex justify-between items-start">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200">
                          {notification.notificationType}
                        </span>
                        <span className="text-sm text-gray-500 dark:text-gray-400">
                          {new Date(notification.sentAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        Request {notification.requestId} requires your attention
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const request = requests.find(r => r.id === notification.requestId);
                          if (request) setSelectedRequest(request);
                        }}
                        className="text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300"
                      >
                        View Request
                      </button>
                    </div>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          </SurfaceCard>
        )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Create Workflow Modal */}
      {showCreateWorkflow && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Create Workflow</h2>
              <button
                onClick={() => setShowCreateWorkflow(false)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateWorkflow} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Name
                </label>
                <input
                  id="name"
                  name="name"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Description
                </label>
                <textarea
                  id="description"
                  name="description"
                  required
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="approvers" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Approvers (comma-separated)
                </label>
                <input
                  id="approvers"
                  name="approvers"
                  placeholder="user1@example.com, user2@example.com"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="conditions" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Conditions (JSON)
                </label>
                <textarea
                  id="conditions"
                  name="conditions"
                  placeholder='{"minApprovals": 1}'
                  required
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowCreateWorkflow(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Create
                </button>
              </div>
            </form>
          </SurfaceCard>
        </div>
      )}

      {/* Create Request Modal */}
      {showCreateRequest && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Create Request</h2>
              <button
                onClick={() => setShowCreateRequest(false)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="workflowId" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Workflow
                </label>
                <select
                  id="workflowId"
                  name="workflowId"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                >
                  <option value="">Select a workflow</option>
                  {workflows.map((workflow) => (
                    <option key={workflow.id} value={workflow.id}>{workflow.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="resourceType" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Resource Type
                </label>
                <input
                  id="resourceType"
                  name="resourceType"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="resourceId" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Resource ID
                </label>
                <input
                  id="resourceId"
                  name="resourceId"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="action" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Action
                </label>
                <input
                  id="action"
                  name="action"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="metadata" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Metadata (JSON)
                </label>
                <textarea
                  id="metadata"
                  name="metadata"
                  placeholder='{"details": "Additional request details"}'
                  required
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowCreateRequest(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Create
                </button>
              </div>
            </form>
          </SurfaceCard>
        </div>
      )}

      {/* View Workflow Modal */}
      {selectedWorkflow && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">{selectedWorkflow.name}</h2>
              <button
                onClick={() => setSelectedWorkflow(null)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{selectedWorkflow.description}</p>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Status</label>
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedWorkflow.status)}`}>
                    {selectedWorkflow.status}
                  </span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Created</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{new Date(selectedWorkflow.createdAt).toLocaleString()}</p>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Approvers</label>
                <div className="flex flex-wrap gap-2">
                  {selectedWorkflow.approvers.map((approver) => (
                    <span key={approver} className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200">
                      {approver}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Conditions</label>
                <pre className="mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm overflow-auto max-h-32">
                  {JSON.stringify(selectedWorkflow.conditions, null, 2)}
                </pre>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => setSelectedWorkflow(null)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Close
                </button>
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* View Request Modal */}
      {selectedRequest && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Request Details</h2>
              <button
                onClick={() => setSelectedRequest(null)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">Request ID: {selectedRequest.id}</p>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Resource</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{selectedRequest.resourceType} ({selectedRequest.resourceId})</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Action</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{selectedRequest.action}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Requester</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{selectedRequest.requesterId}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Status</label>
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedRequest.status)}`}>
                    {selectedRequest.status}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Metadata</label>
                <pre className="mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm overflow-auto max-h-32">
                  {JSON.stringify(selectedRequest.metadata, null, 2)}
                </pre>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setSelectedRequest(null)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Close
                </button>
                {selectedRequest.status === "pending" && (
                  <>
                    <button
                      onClick={() => handleMakeDecision(selectedRequest.id, "approve")}
                      className="px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleMakeDecision(selectedRequest.id, "reject")}
                      className="px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}
    </div>
  );
};
