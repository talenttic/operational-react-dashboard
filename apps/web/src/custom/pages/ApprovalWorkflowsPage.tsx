import React, { useState, useEffect } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { Link } from "react-router-dom";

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

export const ApprovalWorkflowsPage: React.FC = () => {
  const [workflows, setWorkflows] = useState<ApprovalWorkflow[]>([]);
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [notifications, setNotifications] = useState<ApprovalNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("workflows");
  const [showCreateWorkflow, setShowCreateWorkflow] = useState(false);
  const [showCreateRequest, setShowCreateRequest] = useState(false);
  const [selectedWorkflow, setSelectedWorkflow] = useState<ApprovalWorkflow | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<ApprovalRequest | null>(null);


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

  useEffect(() => {
    fetchWorkflows();
    fetchRequests();
    fetchNotifications();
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


  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Approval Workflows</h1>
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

      <div className="space-y-6">
        {/* Workflows Tab */}
        {activeTab === "workflows" && (
          <SurfaceCard className="p-6">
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
                  {workflows.map((workflow) => (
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
                  {requests.map((request) => (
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
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}

        {/* Notifications Tab */}
        {activeTab === "notifications" && (
          <SurfaceCard className="p-6">
            <div className="space-y-4">
              {notifications.map((notification) => (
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