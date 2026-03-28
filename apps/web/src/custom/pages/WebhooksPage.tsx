import { useCallback, useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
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

export const WebhooksPage = () => {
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
  const { data: canList } = useCan({ resource: "webhooks", action: "list" });
  const { data: canUpdate } = useCan({ resource: "webhooks", action: "update" });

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
    if (!canList?.can) {
      return;
    }
    void loadData();
  }, [canList?.can, loadData]);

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

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Webhooks"
        subtitle="Configure outbound webhook endpoints (Discord or generic) for activity events."
      />

      {!canList?.can ? (
        <SurfaceCard className="p-6">
          <p className="text-sm text-red-600">Missing permission: webhooks:list</p>
        </SurfaceCard>
      ) : null}

      {canList?.can ? (
        <>
          <SurfaceCard className="p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              Create endpoint
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Name
                <input
                  type="text"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Provider
                <select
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
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200 md:col-span-2">
                Event filters (comma separated; use <code>*</code> for all)
                <input
                  type="text"
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={eventFilters}
                  onChange={(event) => setEventFilters(event.target.value)}
                />
              </label>
              <label className="text-sm text-ink-700 dark:text-slate-200">
                Secret (optional)
                <input
                  type="password"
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
                  className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={maxAttempts}
                  onChange={(event) => setMaxAttempts(Number(event.target.value) || 3)}
                />
              </label>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                disabled={!canUpdate?.can || isSaving || !name.trim() || !url.trim()}
                onClick={() => void createEndpoint()}
              >
                {isSaving ? "Creating..." : "Create Endpoint"}
              </button>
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
                <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
                  <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                    <tr>
                      <th className="px-2 py-2">Name</th>
                      <th className="px-2 py-2">Provider</th>
                      <th className="px-2 py-2">Enabled</th>
                      <th className="px-2 py-2">Events</th>
                      <th className="px-2 py-2">Secret</th>
                      <th className="px-2 py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEndpoints.map((endpoint) => (
                      <tr key={endpoint.id} className="border-t border-surface-200 dark:border-slate-800">
                        <td className="px-2 py-2">{endpoint.name}</td>
                        <td className="px-2 py-2">{endpoint.provider}</td>
                        <td className="px-2 py-2">{endpoint.enabled ? "yes" : "no"}</td>
                        <td className="px-2 py-2">{endpoint.eventFilters.join(", ")}</td>
                        <td className="px-2 py-2">{endpoint.hasSecret ? "configured" : "none"}</td>
                        <td className="px-2 py-2">
                          <button
                            type="button"
                            className="rounded-lg border border-surface-300 px-3 py-1 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                            disabled={!canUpdate?.can || testingId === endpoint.id}
                            onClick={() => void sendTest(endpoint.id)}
                          >
                            {testingId === endpoint.id ? "Sending..." : "Send Test"}
                          </button>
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
                <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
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
    </div>
  );
};
