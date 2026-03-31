import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";

type ChangeStatus = "draft" | "submitted" | "approved" | "deployed" | "rejected";

type ChangeEvent = {
  id: string;
  action: string;
  actor: string | null;
  detail: string | null;
  createdAt: string;
};

type ChangeRequest = {
  id: string;
  title: string;
  summary: string;
  owner: string;
  riskScore: number;
  status: ChangeStatus;
  maintenanceWindowId: string | null;
  createdAt: string;
  updatedAt: string;
  events: ChangeEvent[];
};

type ChangeWindow = {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
};

type ChangeSection = "overview" | "settings" | "info";

const resolveSection = (pathname: string): ChangeSection => {
  if (pathname.includes("/plugins/change-management/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/change-management/info")) {
    return "info";
  }
  return "overview";
};

const sectionClass = (active: boolean): string =>
  [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
  ].join(" ");

export const ChangeManagementPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = resolveSection(location.pathname);
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [windows, setWindows] = useState<ChangeWindow[]>([]);
  const [windowsPage, setWindowsPage] = useState(1);
  const [requestsPage, setRequestsPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("Infrastructure hardening rollout");
  const [summary, setSummary] = useState("Rotate integration tokens and deploy revised policy bundle.");
  const [owner, setOwner] = useState("platform-team");
  const [riskScore, setRiskScore] = useState("55");
  const [maintenanceWindowId, setMaintenanceWindowId] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [requestsResponse, windowsResponse] = await Promise.all([
        apiFetch(`${API_URL}/plugin/change-management/requests`),
        apiFetch(`${API_URL}/plugin/change-management/windows`),
      ]);
      if (!requestsResponse.ok) {
        throw new Error(`Failed to load change requests (${requestsResponse.status})`);
      }
      if (!windowsResponse.ok) {
        throw new Error(`Failed to load maintenance windows (${windowsResponse.status})`);
      }

      const requestsJson = (await requestsResponse.json()) as { data?: ChangeRequest[] };
      const windowsJson = (await windowsResponse.json()) as { data?: ChangeWindow[] };
      const windowsData = windowsJson.data ?? [];
      setRequests(requestsJson.data ?? []);
      setWindows(windowsData);
      if (!maintenanceWindowId && windowsData.length) {
        setMaintenanceWindowId(windowsData[0].id);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load change management data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const windowsPageSize = 10;
  const requestsPageSize = 10;

  const windowsTotalPages = Math.max(1, Math.ceil(windows.length / windowsPageSize));
  const safeWindowsPage = Math.min(windowsPage, windowsTotalPages);
  const windowsStart = (safeWindowsPage - 1) * windowsPageSize;
  const pagedWindows = windows.slice(windowsStart, windowsStart + windowsPageSize);

  const requestsTotalPages = Math.max(1, Math.ceil(requests.length / requestsPageSize));
  const safeRequestsPage = Math.min(requestsPage, requestsTotalPages);
  const requestsStart = (safeRequestsPage - 1) * requestsPageSize;
  const pagedRequests = requests.slice(requestsStart, requestsStart + requestsPageSize);

  useEffect(() => {
    if (windowsPage !== safeWindowsPage) {
      setWindowsPage(safeWindowsPage);
    }
  }, [safeWindowsPage, windowsPage]);

  useEffect(() => {
    if (requestsPage !== safeRequestsPage) {
      setRequestsPage(safeRequestsPage);
    }
  }, [requestsPage, safeRequestsPage]);

  const createRequest = async () => {
    const response = await apiFetch(`${API_URL}/plugin/change-management/requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        summary,
        owner,
        riskScore: Number(riskScore),
        maintenanceWindowId: maintenanceWindowId || null,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to create change request (${response.status})`);
    }
    await loadData();
  };

  const submitRequest = async (id: string) => {
    const response = await apiFetch(`${API_URL}/plugin/change-management/requests/${encodeURIComponent(id)}/submit`, {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error(`Failed to submit change request (${response.status})`);
    }
    await loadData();
  };

  const deployRequest = async (id: string) => {
    const response = await apiFetch(`${API_URL}/plugin/change-management/requests/${encodeURIComponent(id)}/deploy`, {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error(`Failed to deploy change request (${response.status})`);
    }
    await loadData();
  };

  const goToSection = (section: ChangeSection) => {
    navigate(section === "overview" ? "/plugins/change-management" : `/plugins/change-management/${section}`);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Change Management"
        subtitle="Track change requests from draft to deploy with maintenance-window visibility."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Change Menu</h3>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              data-testid="change-nav-overview"
              onClick={() => goToSection("overview")}
              className={sectionClass(activeSection === "overview")}
            >
              <span className="font-semibold">Overview</span>
              <span className="mt-1 block text-xs opacity-80">Requests, windows, and lifecycle actions</span>
            </button>
            <button
              type="button"
              data-testid="change-nav-settings"
              onClick={() => goToSection("settings")}
              className={sectionClass(activeSection === "settings")}
            >
              <span className="font-semibold">Settings</span>
              <span className="mt-1 block text-xs opacity-80">Risk thresholds, release gates, and maintenance defaults</span>
            </button>
            <button
              type="button"
              data-testid="change-nav-info"
              onClick={() => goToSection("info")}
              className={sectionClass(activeSection === "info")}
            >
              <span className="font-semibold">App Info</span>
              <span className="mt-1 block text-xs opacity-80">Purpose, integrations, and usage examples</span>
            </button>
          </div>
        </SurfaceCard>

        <div className="space-y-6">
          {activeSection === "settings" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Risk & Approval Gates</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Configure risk score thresholds and approval criteria before submit/deploy actions.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Maintenance Defaults</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Define default maintenance window selection and deployment constraints by environment.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "info" ? (
            <div className="space-y-4">
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Purpose</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Change Management tracks controlled change lifecycles from draft through deployment.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Integrations</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Integrates with approval workflows, incident management, and policy gates for safe releases.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Example Usage</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Create a change, submit for review, verify maintenance window alignment, then deploy and audit events.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "overview" ? (
            <>
              {error ? (
                <SurfaceCard>
                  <p className="text-sm text-rose-500">{error}</p>
                </SurfaceCard>
              ) : null}

              <SurfaceCard>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-ink-600 dark:text-slate-300">
                    Route: <code>/plugins/change-management</code>
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    disabled={loading}
                    className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {loading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Create Change Request</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Title"
                    className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={owner}
                    onChange={(event) => setOwner(event.target.value)}
                    placeholder="Owner"
                    className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={summary}
                    onChange={(event) => setSummary(event.target.value)}
                    placeholder="Summary"
                    className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 md:col-span-2"
                  />
                  <input
                    value={riskScore}
                    onChange={(event) => setRiskScore(event.target.value)}
                    placeholder="Risk score 0-100"
                    className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <select
                    value={maintenanceWindowId}
                    onChange={(event) => setMaintenanceWindowId(event.target.value)}
                    className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">No maintenance window</option>
                    {windows.map((window) => (
                      <option key={window.id} value={window.id}>
                        {window.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() =>
                      void createRequest().catch((requestError) => {
                        setError(requestError instanceof Error ? requestError.message : "Failed to create change request");
                      })
                    }
                    className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Create Request
                  </button>
                </div>
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Maintenance Windows (Calendar)</h3>
                <TablePagination
                  className="mt-3 text-xs text-ink-500 dark:text-slate-400"
                  totalItems={windows.length}
                  page={safeWindowsPage}
                  pageSize={windowsPageSize}
                  onPageChange={setWindowsPage}
                />
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                      <tr>
                        <th className="px-2 py-2">Name</th>
                        <th className="px-2 py-2">Start</th>
                        <th className="px-2 py-2">End</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedWindows.map((window) => (
                        <tr key={window.id} className="border-t border-ink-100 dark:border-slate-800">
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{window.name}</td>
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{window.startsAt}</td>
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{window.endsAt}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Change Requests</h3>
                <TablePagination
                  className="mt-3 text-xs text-ink-500 dark:text-slate-400"
                  totalItems={requests.length}
                  page={safeRequestsPage}
                  pageSize={requestsPageSize}
                  onPageChange={setRequestsPage}
                />
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                      <tr>
                        <th className="px-2 py-2">Title</th>
                        <th className="px-2 py-2">Owner</th>
                        <th className="px-2 py-2">Risk</th>
                        <th className="px-2 py-2">Status</th>
                        <th className="px-2 py-2">Events</th>
                        <th className="px-2 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRequests.map((request) => (
                        <tr key={request.id} className="border-t border-ink-100 dark:border-slate-800">
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{request.title}</td>
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{request.owner}</td>
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{request.riskScore}</td>
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{request.status}</td>
                          <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{request.events?.length ?? 0}</td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={request.status !== "draft"}
                                onClick={() =>
                                  void submitRequest(request.id).catch((submitError) => {
                                    setError(
                                      submitError instanceof Error ? submitError.message : "Failed to submit request",
                                    );
                                  })
                                }
                                className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                Submit
                              </button>
                              <button
                                type="button"
                                disabled={request.status !== "submitted" && request.status !== "approved"}
                                onClick={() =>
                                  void deployRequest(request.id).catch((deployError) => {
                                    setError(
                                      deployError instanceof Error ? deployError.message : "Failed to deploy request",
                                    );
                                  })
                                }
                                className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                Deploy
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SurfaceCard>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
