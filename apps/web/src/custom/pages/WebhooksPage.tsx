import { useCallback, useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";

interface WebhookEndpoint {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  eventFilters: string[];
  provider: "generic" | "discord";
  maxAttempts: number;
  hasSecret: boolean;
  createdAt: string;
}

interface WebhookDelivery {
  id: string;
  endpointName: string;
  eventName: string;
  status: "pending" | "retrying" | "success" | "failed";
  attempts: number;
  maxAttempts: number;
  responseStatus: number | null;
  lastError: string | null;
  createdAt: string;
}

type WebhooksSection = "overview" | "settings" | "info";

const resolveSection = (pathname: string): WebhooksSection => {
  if (pathname.includes("/plugins/webhooks/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/webhooks/info")) {
    return "info";
  }
  return "overview";
};

const IconWebhook = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M8 12a4 4 0 0 1 4-4h3" />
    <path d="M16 8a4 4 0 0 1 0 8h-2" />
    <path d="M7 14a3 3 0 1 0 0 6" />
    <circle cx="7" cy="20" r="1.3" fill="currentColor" stroke="none" />
  </svg>
);

const IconSettings = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M10 3h4l.8 2.4a7.8 7.8 0 0 1 1.8.8L19 5l3 3-1.2 2.4c.3.6.5 1.2.7 1.9L24 13v4l-2.5.7c-.2.7-.4 1.3-.7 1.9L22 22l-3 3-2.4-1.2c-.6.3-1.2.5-1.8.7L14 27h-4l-.8-2.5c-.6-.2-1.2-.4-1.8-.7L5 25l-3-3 1.2-2.4a8 8 0 0 1-.7-1.9L0 17v-4l2.5-.7c.2-.7.4-1.3.7-1.9L2 8l3-3 2.4 1.2c.6-.3 1.2-.5 1.8-.8L10 3Z" transform="scale(.8) translate(3 3)" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconInfo = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 10v7" />
    <circle cx="12" cy="7" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const IconShield = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M12 3 4 6v6c0 5 3.2 8.5 8 10 4.8-1.5 8-5 8-10V6l-8-3Z" />
  </svg>
);

const IconRetry = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M20 12a8 8 0 1 1-2.3-5.6" />
    <path d="M20 4v5h-5" />
  </svg>
);

const IconLink = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M10 14 8 16a4 4 0 0 0 6 6l2-2" />
    <path d="M14 10 16 8a4 4 0 1 0-6-6L8 4" />
    <path d="m9 15 6-6" />
  </svg>
);

export const WebhooksPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = useMemo(() => resolveSection(location.pathname), [location.pathname]);

  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [endpointsPage, setEndpointsPage] = useState(1);
  const [deliveriesPage, setDeliveriesPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [provider, setProvider] = useState<"generic" | "discord">("discord");
  const [eventFilters, setEventFilters] = useState("admin.config.update,admin.session.revoke,auth.login.direct");
  const [secret, setSecret] = useState("");
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingEndpoint, setEditingEndpoint] = useState<WebhookEndpoint | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const { data: canList } = useCan({ resource: "webhooks", action: "list" });
  const { data: canUpdate } = useCan({ resource: "webhooks", action: "update" });

  const goToSection = (section: WebhooksSection) => {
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

      const endpointsJson = (await endpointsResponse.json()) as { data?: WebhookEndpoint[] };
      const deliveriesJson = (await deliveriesResponse.json()) as { data?: WebhookDelivery[] };
      setEndpoints(Array.isArray(endpointsJson.data) ? endpointsJson.data : []);
      setDeliveries(Array.isArray(deliveriesJson.data) ? deliveriesJson.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load webhooks");
    } finally {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create endpoint");
    } finally {
      setIsSaving(false);
    }
  };

  const sendTest = async (endpointId: string) => {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send test webhook");
    } finally {
      setTestingId(null);
    }
  };

  const toggleEndpoint = async (endpointId: string, enabled: boolean) => {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update endpoint");
    }
  };

  const deleteEndpoint = async (endpointId: string) => {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete endpoint");
    } finally {
      setDeletingId(null);
    }
  };

  const startEditing = (endpoint: WebhookEndpoint) => {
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
    if (!editingEndpoint) return;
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update endpoint");
    } finally {
      setIsSaving(false);
    }
  };

  const renderOverviewSection = () => (
    <>
      {!canList?.can ? (
        <SurfaceCard className="p-6">
          <p className="text-sm text-red-600">Missing permission: webhooks:list</p>
        </SurfaceCard>
      ) : null}

      {canList?.can ? (
        <>
          <SurfaceCard className="p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              {editingEndpoint ? "Edit endpoint" : "Create endpoint"}
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Name
                <input
                  type="text"
                  data-testid="webhooks-name"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Provider
                <select
                  data-testid="webhooks-provider"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={provider}
                  onChange={(event) => setProvider(event.target.value === "generic" ? "generic" : "discord")}
                >
                  <option value="discord">discord</option>
                  <option value="generic">generic</option>
                </select>
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200 md:col-span-2">
                URL
                <input
                  type="url"
                  data-testid="webhooks-url"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200 md:col-span-2">
                Event filters (comma separated; use <code>*</code> for all)
                <input
                  type="text"
                  data-testid="webhooks-event-filters"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={eventFilters}
                  onChange={(event) => setEventFilters(event.target.value)}
                />
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Secret (optional)
                <input
                  type="password"
                  data-testid="webhooks-secret"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={secret}
                  onChange={(event) => setSecret(event.target.value)}
                />
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Max attempts
                <input
                  type="number"
                  min={1}
                  max={10}
                  data-testid="webhooks-max-attempts"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={maxAttempts}
                  onChange={(event) => setMaxAttempts(Number(event.target.value) || 3)}
                />
              </label>
            </div>

            <div className="mt-4 flex items-center gap-3">
              {editingEndpoint ? (
                <>
                  <button
                    type="button"
                    data-testid="webhooks-update"
                    className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    disabled={!canUpdate?.can || isSaving || !name.trim() || !url.trim()}
                    onClick={() => void updateEndpoint()}
                  >
                    {isSaving ? "Updating..." : "Update Endpoint"}
                  </button>
                  <button
                    type="button"
                    className="rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                    onClick={cancelEditing}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-testid="webhooks-create"
                  className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  disabled={!canUpdate?.can || isSaving || !name.trim() || !url.trim()}
                  onClick={() => void createEndpoint()}
                >
                  {isSaving ? "Creating..." : "Create Endpoint"}
                </button>
              )}
              {info ? <p className="text-sm text-brand-700">{info}</p> : null}
              {error ? <p className="text-sm text-red-600">{error}</p> : null}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              Endpoints
            </h3>
            {isLoading ? <p className="mt-3 text-sm text-ink-500">Loading endpoints...</p> : null}
            {!isLoading ? (
              <div className="mt-3 overflow-x-auto">
                <TablePagination
                  className="mb-3"
                  totalItems={endpoints.length}
                  page={safeEndpointsPage}
                  pageSize={endpointsPageSize}
                  onPageChange={setEndpointsPage}
                />
                <table
                  className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200"
                  data-testid="webhooks-endpoints-table"
                >
                  <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                    <tr>
                      <th className="px-2 py-2">Name</th>
                      <th className="px-2 py-2">Provider</th>
                      <th className="px-2 py-2">Enabled</th>
                      <th className="px-2 py-2">Events</th>
                      <th className="px-2 py-2">Secret</th>
                      <th className="px-2 py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEndpoints.map((endpoint) => (
                      <tr key={endpoint.id} className="border-t border-surface-200 dark:border-slate-800">
                        <td className="px-2 py-2">{endpoint.name}</td>
                        <td className="px-2 py-2">{endpoint.provider}</td>
                        <td className="px-2 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                              endpoint.enabled
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {endpoint.enabled ? "enabled" : "disabled"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-xs">{endpoint.eventFilters.join(", ")}</td>
                        <td className="px-2 py-2">{endpoint.hasSecret ? "configured" : "none"}</td>
                        <td className="px-2 py-2">
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              data-testid="webhooks-test"
                              className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                              disabled={!canUpdate?.can || testingId === endpoint.id}
                              onClick={() => void sendTest(endpoint.id)}
                              title="Send test webhook"
                            >
                              {testingId === endpoint.id ? "..." : "Test"}
                            </button>
                            <button
                              type="button"
                              data-testid="webhooks-edit"
                              className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                              disabled={!canUpdate?.can}
                              onClick={() => startEditing(endpoint)}
                              title="Edit endpoint"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              data-testid="webhooks-toggle"
                              className={`rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-60 ${
                                endpoint.enabled
                                  ? "border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300"
                                  : "border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-300"
                              }`}
                              disabled={!canUpdate?.can}
                              onClick={() => void toggleEndpoint(endpoint.id, endpoint.enabled)}
                              title={endpoint.enabled ? "Disable endpoint" : "Enable endpoint"}
                            >
                              {endpoint.enabled ? "Disable" : "Enable"}
                            </button>
                            <button
                              type="button"
                              data-testid="webhooks-delete"
                              className="rounded-lg border border-rose-300 px-2 py-1 text-xs font-semibold text-rose-700 disabled:opacity-60 dark:border-rose-700 dark:text-rose-300"
                              disabled={!canUpdate?.can || deletingId === endpoint.id}
                              onClick={() => setShowDeleteConfirm(endpoint.id)}
                              title="Delete endpoint"
                            >
                              {deletingId === endpoint.id ? "..." : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </SurfaceCard>

          <SurfaceCard className="p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              Recent deliveries
            </h3>
            {isLoading ? <p className="mt-3 text-sm text-ink-500">Loading deliveries...</p> : null}
            {!isLoading ? (
              <div className="mt-3 overflow-x-auto">
                <TablePagination
                  className="mb-3"
                  totalItems={deliveries.length}
                  page={safeDeliveriesPage}
                  pageSize={deliveriesPageSize}
                  onPageChange={setDeliveriesPage}
                />
                <table
                  className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200"
                  data-testid="webhooks-deliveries-table"
                >
                  <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                    <tr>
                      <th className="px-2 py-2">Endpoint</th>
                      <th className="px-2 py-2">Event</th>
                      <th className="px-2 py-2">Status</th>
                      <th className="px-2 py-2">Attempts</th>
                      <th className="px-2 py-2">HTTP</th>
                      <th className="px-2 py-2">Error</th>
                      <th className="px-2 py-2">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedDeliveries.map((delivery) => (
                      <tr key={delivery.id} className="border-t border-surface-200 dark:border-slate-800">
                        <td className="px-2 py-2">{delivery.endpointName}</td>
                        <td className="px-2 py-2">{delivery.eventName}</td>
                        <td className="px-2 py-2">{delivery.status}</td>
                        <td className="px-2 py-2">
                          {delivery.attempts}/{delivery.maxAttempts}
                        </td>
                        <td className="px-2 py-2">{delivery.responseStatus ?? "-"}</td>
                        <td className="px-2 py-2">{delivery.lastError ?? "-"}</td>
                        <td className="px-2 py-2">{delivery.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </SurfaceCard>
        </>
      ) : null}
    </>
  );

  const renderSettingsSection = () => (
    <div className="space-y-4">
      <SurfaceCard className="p-6">
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Webhook Plugin Settings</h3>
        <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
          Configure delivery behavior with simple controls. Each block explains what to change and why.
        </p>
      </SurfaceCard>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SurfaceCard className="p-5">
          <div className="flex items-center gap-2 text-ink-900 dark:text-white">
            <IconRetry />
            <h4 className="font-semibold">Retries & Delivery Stability</h4>
          </div>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Use <strong>Max attempts</strong> per endpoint to control retry depth for temporary outages.
          </p>
          <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">Recommended: 3 to 5 retries.</p>
        </SurfaceCard>

        <SurfaceCard className="p-5">
          <div className="flex items-center gap-2 text-ink-900 dark:text-white">
            <IconShield />
            <h4 className="font-semibold">Security & Signature</h4>
          </div>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Set a <strong>Secret</strong> to sign payloads with HMAC (`X-Webhook-Signature`).
          </p>
          <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">Use per-destination secrets and rotate regularly.</p>
        </SurfaceCard>

        <SurfaceCard className="p-5">
          <div className="flex items-center gap-2 text-ink-900 dark:text-white">
            <IconWebhook />
            <h4 className="font-semibold">Event Filters</h4>
          </div>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Limit events by listing comma-separated keys (`auth.login.direct`, `admin.config.update`).
          </p>
          <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">Use `*` only when you truly need all events.</p>
        </SurfaceCard>

        <SurfaceCard className="p-5">
          <div className="flex items-center gap-2 text-ink-900 dark:text-white">
            <IconLink />
            <h4 className="font-semibold">Provider Profile</h4>
          </div>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Pick <strong>Discord</strong> for Discord-friendly formatting, or <strong>Generic</strong> for standard HTTP receivers.
          </p>
          <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">Switch provider based on destination requirements.</p>
        </SurfaceCard>
      </div>
    </div>
  );

  const renderInfoSection = () => (
    <div className="space-y-4">
      <SurfaceCard className="p-6">
        <div className="flex items-center gap-2 text-ink-900 dark:text-white">
          <IconInfo />
          <h3 className="text-base font-semibold">About This Plugin</h3>
        </div>
        <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
          The Webhooks plugin sends outbound activity events to external systems. It can run as a standalone integration
          module or as part of a larger automation pipeline.
        </p>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h4 className="font-semibold text-ink-900 dark:text-white">Where It Can Connect</h4>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-600 dark:text-slate-300">
          <li>Discord incoming webhooks</li>
          <li>Slack / Teams via generic webhook endpoints</li>
          <li>Zapier / Make / n8n webhook triggers</li>
          <li>Custom internal HTTP endpoints (security SIEM, audit collector, incident intake)</li>
        </ul>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h4 className="font-semibold text-ink-900 dark:text-white">Example Usage</h4>
        <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
          Example: forward `admin.config.update` and `auth.login.direct` to your incident channel to detect risky config
          changes quickly.
        </p>
        <pre className="mt-3 overflow-auto rounded-xl bg-white/60 p-3 text-xs text-ink-700 dark:bg-slate-950/50 dark:text-slate-200">
{`{
  "event": "admin.config.update",
  "status": "success",
  "actor": "admin@company.com",
  "correlationId": "corr_...",
  "timestamp": "2026-03-28T16:00:00.000Z"
}`}
        </pre>
      </SurfaceCard>
    </div>
  );

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Webhooks"
        subtitle="Outbound integrations with quick access to overview, settings, and plugin information."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Webhooks Menu
          </h3>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              data-testid="webhooks-nav-overview"
              onClick={() => goToSection("overview")}
              className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                activeSection === "overview"
                  ? "border-brand-400 bg-brand-50 text-brand-700"
                  : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"
              }`}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <IconWebhook /> Overview
              </span>
              <span className="mt-1 block text-xs opacity-80">Endpoints and delivery history</span>
            </button>
            <button
              type="button"
              data-testid="webhooks-nav-settings"
              onClick={() => goToSection("settings")}
              className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                activeSection === "settings"
                  ? "border-brand-400 bg-brand-50 text-brand-700"
                  : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"
              }`}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <IconSettings /> Settings
              </span>
              <span className="mt-1 block text-xs opacity-80">Easy explanations for each control</span>
            </button>
            <button
              type="button"
              data-testid="webhooks-nav-info"
              onClick={() => goToSection("info")}
              className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                activeSection === "info"
                  ? "border-brand-400 bg-brand-50 text-brand-700"
                  : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"
              }`}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <IconInfo /> App Info
              </span>
              <span className="mt-1 block text-xs opacity-80">What it does and where it connects</span>
            </button>
          </div>
        </SurfaceCard>

        <div className="space-y-4">
          {activeSection === "overview" ? renderOverviewSection() : null}
          {activeSection === "settings" ? renderSettingsSection() : null}
          {activeSection === "info" ? renderInfoSection() : null}
        </div>
      </div>

      {showDeleteConfirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-surface-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Delete Webhook Endpoint</h3>
            <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
              Are you sure you want to delete this webhook endpoint? This action cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                data-testid="webhooks-delete-cancel"
                className="rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                onClick={() => setShowDeleteConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="webhooks-delete-confirm"
                className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                disabled={deletingId === showDeleteConfirm}
                onClick={() => void deleteEndpoint(showDeleteConfirm)}
              >
                {deletingId === showDeleteConfirm ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
