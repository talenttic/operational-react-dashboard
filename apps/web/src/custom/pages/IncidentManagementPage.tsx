import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { Link, useLocation, useNavigate } from "react-router-dom";

interface Incident {
  id: string;
  title: string;
  description: string;
  severity: "critical" | "high" | "medium" | "low";
  status: "open" | "investigating" | "resolved" | "closed";
  assigneeId: string | null;
  reporterId: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

interface IncidentHealthResponse {
  module: string;
  ok: boolean;
  timestamp: string;
}

type IncidentSection = "overview" | "settings" | "info";

const resolveSection = (pathname: string): IncidentSection => {
  if (pathname.includes("/plugins/incidents/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/incidents/info")) {
    return "info";
  }
  return "overview";
};

const sectionClass = (active: boolean): string =>
  [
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
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({
    total: 0,
    limit: 50,
    offset: 0,
    pages: 0,
  });
  const [health, setHealth] = useState<IncidentHealthResponse | null>(null);
  const [error, setError] = useState<string>("");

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch incidents");
    } finally {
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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load module health");
    }
  };

  useEffect(() => {
    fetchIncidents();
    fetchHealth();
  }, [pagination.offset, pagination.limit]);

  const handleUpdateStatus = async (incidentId: string, status: string) => {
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
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleCreateIncident = async () => {
    const title = prompt("Enter incident title:");
    if (!title) return;

    const description = prompt("Enter incident description:");
    if (!description) return;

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
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create incident");
    }
  };

  const goToSection = (section: IncidentSection) => {
    navigate(section === "overview" ? "/plugins/incidents" : `/plugins/incidents/${section}`);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Incident Management"
        subtitle="Track and manage incidents with severity levels, assignments, and status tracking."
      />
      <div className="sr-only" data-testid="incidents-active-section">{activeSection}</div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Incidents Menu</h3>
          <div className="mt-3 space-y-2">
            <button type="button" data-testid="incidents-nav-overview" onClick={() => goToSection("overview")} className={sectionClass(activeSection === "overview")}>
              <span className="font-semibold">Overview</span>
              <span className="mt-1 block text-xs opacity-80">Incident table, assignments, status transitions, and health</span>
            </button>
            <button type="button" data-testid="incidents-nav-settings" onClick={() => goToSection("settings")} className={sectionClass(activeSection === "settings")}>
              <span className="font-semibold">Settings</span>
              <span className="mt-1 block text-xs opacity-80">SLA and defaults guidance for incident operations</span>
            </button>
            <button type="button" data-testid="incidents-nav-info" onClick={() => goToSection("info")} className={sectionClass(activeSection === "info")}>
              <span className="font-semibold">App Info</span>
              <span className="mt-1 block text-xs opacity-80">Purpose, integrations, and usage examples</span>
            </button>
          </div>
        </SurfaceCard>

        <div className="space-y-4">
          {activeSection === "settings" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SurfaceCard className="p-5" data-testid="incidents-settings-sla-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">SLA Defaults</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Define target response and resolution windows by severity and route ownership.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5" data-testid="incidents-settings-escalation-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Escalation Rules</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Escalate overdue or critical incidents to approval/notification workflows for coordinated response.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "info" ? (
            <div className="space-y-4">
              <SurfaceCard className="p-5" data-testid="incidents-info-purpose-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Purpose</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Incident Management tracks operational issues with severity, ownership, and lifecycle transitions.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5" data-testid="incidents-info-integrations-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Integrations</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Integrates with notifications, approvals, and queue/workflow ops for incident-driven automation.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5" data-testid="incidents-info-example-card">
                <h4 className="font-semibold text-ink-900 dark:text-white">Example Usage</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Create critical incident, assign owner, resolve with evidence, and close after stakeholder confirmation.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "overview" ? (
            <SurfaceCard className="p-6">
        <div className="flex justify-between items-center mb-4">
          <div className="flex space-x-4">
            <button
              onClick={handleCreateIncident}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
            >
              Create Incident
            </button>
            <button
              onClick={fetchIncidents}
              disabled={loading}
              className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
            >
              Refresh
            </button>
          </div>
          
          <div className="text-sm text-ink-600 dark:text-slate-300">
            Module endpoint: <code>/plugin/incidents/health</code>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
            <span className="text-red-600">{error}</span>
          </div>
        )}

        {health && (
          <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-md">
            <div className="text-sm">
              <span className="font-medium">Module:</span> {health.module}
              <br />
              <span className="font-medium">Status:</span> {health.ok ? "ok" : "down"}
              <br />
              <span className="font-medium">Timestamp:</span> {health.timestamp}
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Title
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Severity
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Assignee
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Reporter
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
                {incidents.map((incident) => (
                  <tr key={incident.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {incident.title}
                        </div>
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          {new Date(incident.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 inline-flex px-2 py-1 text-xs font-semibold rounded-full ${severityColors[incident.severity]}`}>
                        {incident.severity.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${statusColors[incident.status]}`}>
                          {incident.status.toUpperCase()}
                        </span>
                        {incident.resolvedAt && (
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            Resolved: {new Date(incident.resolvedAt).toLocaleString()}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      {incident.assigneeId || "Unassigned"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      {incident.reporterId}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {new Date(incident.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                      <Link
                        to={`/plugins/incidents/${incident.id}`}
                        className="text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300"
                      >
                        View Details
                      </Link>
                      {incident.status !== "resolved" && incident.status !== "closed" && (
                        <>
                          <button
                            onClick={() => {
                              const assigneeId = prompt("Enter assignee ID:");
                              if (assigneeId) {
                                // Handle assignment
                                alert("Assignment feature not yet implemented");
                              }
                            }}
                            className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300"
                          >
                            Assign
                          </button>
                          <button
                            onClick={() => handleUpdateStatus(incident.id, "resolved")}
                            className="text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-300"
                          >
                            Resolve
                          </button>
                        </>
                      )}
                      {incident.status === "resolved" && (
                        <button
                          onClick={() => handleUpdateStatus(incident.id, "closed")}
                          className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-300"
                        >
                          Close
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.total > 0 && (
          <div className="mt-4 flex justify-between items-center">
            <div className="text-sm text-gray-700 dark:text-gray-300">
              Showing {pagination.offset + 1} to {Math.min(pagination.offset + pagination.limit, pagination.total)} of {pagination.total} incidents
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => setPagination(prev => ({
                  ...prev,
                  offset: Math.max(0, prev.offset - prev.limit),
                }))}
                disabled={pagination.offset === 0}
                className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                onClick={() => setPagination(prev => ({
                  ...prev,
                  offset: Math.min(prev.total - prev.limit, prev.offset + prev.limit),
                }))}
                disabled={pagination.offset + pagination.limit >= pagination.total}
                className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
            </SurfaceCard>
          ) : null}
        </div>
      </div>
    </div>
  );
};
