import { useCallback, useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";

interface NotificationRule {
  id: string;
  name: string;
  eventType: string;
  severity: "info" | "warn" | "error";
  channelId: string;
  enabled: boolean;
  updatedAt: string;
}

interface NotificationDelivery {
  id: string;
  eventType: string;
  severity: "info" | "warn" | "error";
  status: "success" | "failed";
  detail: string;
  createdAt: string;
  readAt: string | null;
}

type NotificationSection = "overview" | "settings" | "info";

const resolveSection = (pathname: string): NotificationSection => {
  if (pathname.includes("/plugins/notifications/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/notifications/info")) {
    return "info";
  }
  return "overview";
};

const sectionClass = (active: boolean): string =>
  [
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
  const [rules, setRules] = useState<NotificationRule[]>([]);
  const [deliveries, setDeliveries] = useState<NotificationDelivery[]>([]);
  const [rulesPage, setRulesPage] = useState(1);
  const [deliveriesPage, setDeliveriesPage] = useState(1);
  const [name, setName] = useState("");
  const [eventType, setEventType] = useState("incident.created");
  const [severity, setSeverity] = useState<"info" | "warn" | "error">("warn");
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
      const payload = (await response.json()) as { data?: NotificationRule[] };
      setRules(Array.isArray(payload.data) ? payload.data : []);

      const deliveriesResponse = await apiFetch(`${API_URL}/plugin/notifications/deliveries?limit=200`);
      if (deliveriesResponse.ok) {
        const deliveriesPayload = (await deliveriesResponse.json()) as { data?: NotificationDelivery[] };
        setDeliveries(Array.isArray(deliveriesPayload.data) ? deliveriesPayload.data : []);
      } else {
        setDeliveries([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load rules");
    } finally {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send test notification");
    } finally {
      setSendingTest(false);
    }
  };

  const setDeliveryReadState = async (deliveryId: string, read: boolean) => {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update delivery state");
    } finally {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark deliveries as read");
    } finally {
      setUpdatingReadState(false);
    }
  };

  const goToSection = (section: NotificationSection) => {
    navigate(section === "overview" ? "/plugins/notifications" : `/plugins/notifications/${section}`);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Notification Center"
        subtitle="Manage alert rules and send test notifications."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Notifications Menu</h3>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              data-testid="notifications-nav-overview"
              onClick={() => goToSection("overview")}
              className={sectionClass(activeSection === "overview")}
            >
              <span className="font-semibold">Overview</span>
              <span className="mt-1 block text-xs opacity-80">Rules, test sends, and recent delivery status</span>
            </button>
            <button
              type="button"
              data-testid="notifications-nav-settings"
              onClick={() => goToSection("settings")}
              className={sectionClass(activeSection === "settings")}
            >
              <span className="font-semibold">Settings</span>
              <span className="mt-1 block text-xs opacity-80">Routing defaults, channels, and retry behavior</span>
            </button>
            <button
              type="button"
              data-testid="notifications-nav-info"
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
                <h4 className="font-semibold text-ink-900 dark:text-white">Routing Defaults</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Configure fallback channels, event-to-severity mappings, and escalation destinations.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Reliability Controls</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Define retry windows, dead-letter behavior, and acknowledgement expectations.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "info" ? (
            <div className="space-y-4">
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Purpose</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Notification Center routes key operational events to the right channels and audiences.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Integrations</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Integrates with incident, policy, queue, and workflow systems for real-time alerting.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Example Usage</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Define a high-severity rule, send a test event, and verify delivery status and acknowledgement.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "overview" ? (
            <>
              {!canList?.can ? (
                <SurfaceCard className="p-6">
                  <p className="text-sm text-red-600">Missing permission: notifications:list</p>
                </SurfaceCard>
              ) : null}

              {canList?.can ? (
                <>
                  <SurfaceCard className="p-6">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                      Create Rule
                    </h3>
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                      <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Rule name"
                        className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={eventType}
                        onChange={(event) => setEventType(event.target.value)}
                        placeholder="Event type"
                        className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                      <select
                        value={severity}
                        onChange={(event) => setSeverity(event.target.value as "info" | "warn" | "error")}
                        className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="info">info</option>
                        <option value="warn">warn</option>
                        <option value="error">error</option>
                      </select>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void createRule()}
                        disabled={!canUpdate?.can || !name.trim()}
                        className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        Add Rule
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendTest()}
                        disabled={!canTest?.can || sendingTest}
                        className="rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60"
                      >
                        {sendingTest ? "Sending..." : "Send Test"}
                      </button>
                      {info ? <p className="text-sm text-emerald-600">{info}</p> : null}
                      {error ? <p className="text-sm text-red-600">{error}</p> : null}
                    </div>
                  </SurfaceCard>

                  <SurfaceCard className="p-6">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                      Rules
                    </h3>
                    {loading ? <p className="mt-3 text-sm text-ink-500">Loading...</p> : null}
                    {!loading ? (
                      <div className="mt-3 overflow-x-auto">
                        <TablePagination
                          className="mb-3"
                          totalItems={rules.length}
                          page={safeRulesPage}
                          pageSize={rulesPageSize}
                          onPageChange={setRulesPage}
                        />
                        <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
                          <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                            <tr>
                              <th className="px-2 py-2">Name</th>
                              <th className="px-2 py-2">Event</th>
                              <th className="px-2 py-2">Severity</th>
                              <th className="px-2 py-2">Enabled</th>
                              <th className="px-2 py-2">Updated</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pagedRules.map((rule) => (
                              <tr key={rule.id} className="border-t border-surface-200 dark:border-slate-800">
                                <td className="px-2 py-2">{rule.name}</td>
                                <td className="px-2 py-2">{rule.eventType}</td>
                                <td className="px-2 py-2">{rule.severity}</td>
                                <td className="px-2 py-2">{rule.enabled ? "yes" : "no"}</td>
                                <td className="px-2 py-2">{rule.updatedAt}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                  </SurfaceCard>

                  <SurfaceCard className="p-6">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                      Recent Deliveries
                    </h3>
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void markVisibleRead()}
                        disabled={updatingReadState || !canList?.can}
                        className="rounded-xl border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60"
                      >
                        Mark Visible Read
                      </button>
                    </div>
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
                            <th className="px-2 py-2">Event</th>
                            <th className="px-2 py-2">Severity</th>
                            <th className="px-2 py-2">Status</th>
                            <th className="px-2 py-2">Detail</th>
                            <th className="px-2 py-2">Created</th>
                            <th className="px-2 py-2">Read</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedDeliveries.map((delivery) => (
                            <tr key={delivery.id} className="border-t border-surface-200 dark:border-slate-800">
                              <td className="px-2 py-2">{delivery.eventType}</td>
                              <td className="px-2 py-2">{delivery.severity}</td>
                              <td className="px-2 py-2">{delivery.status}</td>
                              <td className="px-2 py-2">{delivery.detail}</td>
                              <td className="px-2 py-2">{delivery.createdAt}</td>
                              <td className="px-2 py-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={[
                                      "inline-flex rounded-full px-2 py-0.5 text-xs font-semibold",
                                      delivery.readAt
                                        ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                        : "bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200",
                                    ].join(" ")}
                                  >
                                    {delivery.readAt ? "Read" : "Unread"}
                                  </span>
                                  {canList?.can ? (
                                    <button
                                      type="button"
                                      onClick={() => void setDeliveryReadState(delivery.id, !delivery.readAt)}
                                      disabled={updatingReadState}
                                      className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60"
                                    >
                                      {delivery.readAt ? "Mark Unread" : "Mark Read"}
                                    </button>
                                  ) : null}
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
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
