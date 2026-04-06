import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

type ProviderProfile = {
  id: string;
  name: string;
  provider: "n8n";
  webhookUrl: string;
  status: "untested" | "healthy" | "failing";
  lastTestedAt: string | null;
  lastTestMessage: string | null;
};

type DispatchStatus =
  | "queued"
  | "dispatched"
  | "acknowledged"
  | "running"
  | "completed"
  | "failed"
  | "dead_letter";

type Dispatch = {
  id: string;
  providerProfileId: string;
  correlationId: string;
  eventType: string;
  status: DispatchStatus;
  attempts: number;
  maxAttempts?: number;
  nextRetryAt?: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt?: string;
};

type DispatchDetail = Dispatch & {
  payload: unknown;
};

type ProviderHealth = {
  providerId: string;
  status: "healthy" | "degraded";
  counts: {
    dispatches: number;
    completed: number;
    failed: number;
    deadLetters: number;
  };
};

type CallbackEvent = {
  id: string;
  providerProfileId: string;
  dispatchId: string;
  status: string;
  signatureValid: boolean;
  checkpoint: string | null;
  providerRunId: string | null;
  error: string | null;
  createdAt: string;
  sourceIp: string;
};

type Section = "overview" | "settings" | "info";

const resolveSection = (pathname: string): Section => {
  if (pathname.includes("/plugins/workflow-interop/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/workflow-interop/info")) {
    return "info";
  }
  return "overview";
};

const sectionClass = (active: boolean): string =>
  [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active
      ? "border-brand-400 bg-brand-50 text-brand-700"
      : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
  ].join(" ");

const secondaryButtonClass =
  "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

const statusClass: Record<DispatchStatus, string> = {
  queued: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  dispatched: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  acknowledged: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
  running: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300",
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  failed: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  dead_letter: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};

const formatDateTime = (value: string | null | undefined): string => {
  if (!value) {
    return "Never";
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
};

export const WorkflowInteropPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = resolveSection(location.pathname);

  const [profiles, setProfiles] = useState<ProviderProfile[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [deadLetters, setDeadLetters] = useState<Dispatch[]>([]);
  const [selectedDispatchDetail, setSelectedDispatchDetail] = useState<DispatchDetail | null>(null);
  const [providerHealth, setProviderHealth] = useState<ProviderHealth | null>(null);
  const [callbackEvents, setCallbackEvents] = useState<CallbackEvent[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [name, setName] = useState("n8n Production");
  const [webhookUrl, setWebhookUrl] = useState("https://n8n.example.com/webhook/refine");
  const [secret, setSecret] = useState("");
  const [dispatchProfileId, setDispatchProfileId] = useState("");
  const [eventType, setEventType] = useState("incident.created");
  const [selectedDispatchId, setSelectedDispatchId] = useState("");
  const [filterProviderProfileId, setFilterProviderProfileId] = useState("");
  const [filterStatus, setFilterStatus] = useState<DispatchStatus | "">("");
  const [filterCorrelationId, setFilterCorrelationId] = useState("");
  const [filterExecutionId, setFilterExecutionId] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");

  const selectedProfile = useMemo(
    () => profiles.find((profile) => profile.id === dispatchProfileId) ?? null,
    [profiles, dispatchProfileId],
  );

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const dispatchParams = new URLSearchParams();
      dispatchParams.set("limit", "50");
      if (filterProviderProfileId) {
        dispatchParams.set("providerProfileId", filterProviderProfileId);
      }
      if (filterStatus) {
        dispatchParams.set("status", filterStatus);
      }
      if (filterCorrelationId.trim()) {
        dispatchParams.set("correlationId", filterCorrelationId.trim());
      }
      if (filterExecutionId.trim()) {
        dispatchParams.set("executionId", filterExecutionId.trim());
      }
      if (filterFrom) {
        dispatchParams.set("from", new Date(filterFrom).toISOString());
      }
      if (filterTo) {
        dispatchParams.set("to", new Date(filterTo).toISOString());
      }
      const [profilesResponse, dispatchesResponse, deadLettersResponse] = await Promise.all([
        apiFetch(`${API_URL}/plugin/workflow-interop/providers`),
        apiFetch(`${API_URL}/plugin/workflow-interop/dispatches?${dispatchParams.toString()}`),
        apiFetch(`${API_URL}/plugin/workflow-interop/dead-letters?limit=50`),
      ]);

      if (!profilesResponse.ok) {
        throw new Error(`Failed to load profiles (${profilesResponse.status})`);
      }
      if (!dispatchesResponse.ok) {
        throw new Error(`Failed to load dispatches (${dispatchesResponse.status})`);
      }
      if (!deadLettersResponse.ok) {
        throw new Error(`Failed to load dead letters (${deadLettersResponse.status})`);
      }

      const profilesJson = (await profilesResponse.json()) as { data?: ProviderProfile[] };
      const dispatchesJson = (await dispatchesResponse.json()) as { data?: Dispatch[] };
      const deadLettersJson = (await deadLettersResponse.json()) as { data?: Dispatch[] };
      const profilesData = profilesJson.data ?? [];
      const dispatchesData = dispatchesJson.data ?? [];

      setProfiles(profilesData);
      setDispatches(dispatchesData);
      setDeadLetters(deadLettersJson.data ?? []);

      if (!dispatchProfileId && profilesData.length > 0) {
        setDispatchProfileId(profilesData[0].id);
      }
      if (!selectedDispatchId && dispatchesData.length > 0) {
        setSelectedDispatchId(dispatchesData[0].id);
      }
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to load interop data");
    } finally {
      setLoading(false);
    }
  };

  const loadDispatchDetail = async (dispatchId: string) => {
    if (!dispatchId) {
      setSelectedDispatchDetail(null);
      return;
    }
    try {
      const response = await apiFetch(`${API_URL}/plugin/workflow-interop/dispatches/${encodeURIComponent(dispatchId)}`);
      if (!response.ok) {
        throw new Error(`Failed to load dispatch detail (${response.status})`);
      }
      const json = (await response.json()) as { data?: DispatchDetail };
      setSelectedDispatchDetail(json.data ?? null);
    } catch (detailError) {
      setError(detailError instanceof Error ? detailError.message : "Failed to load dispatch detail");
      setSelectedDispatchDetail(null);
    }
  };

  const loadProviderHealth = async (providerId: string) => {
    if (!providerId) {
      setProviderHealth(null);
      return;
    }
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/workflow-interop/callbacks/${encodeURIComponent(providerId)}/health`,
      );
      if (!response.ok) {
        throw new Error(`Failed to load callback health (${response.status})`);
      }
      const json = (await response.json()) as { data?: ProviderHealth };
      setProviderHealth(json.data ?? null);
    } catch (healthError) {
      setError(healthError instanceof Error ? healthError.message : "Failed to load callback health");
      setProviderHealth(null);
    }
  };

  const loadCallbackEvents = async (providerId: string) => {
    if (!providerId) {
      setCallbackEvents([]);
      return;
    }
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/workflow-interop/callbacks/${encodeURIComponent(providerId)}/events?limit=25`,
      );
      if (!response.ok) {
        throw new Error(`Failed to load callback events (${response.status})`);
      }
      const json = (await response.json()) as { data?: CallbackEvent[] };
      setCallbackEvents(json.data ?? []);
    } catch (callbackError) {
      setError(callbackError instanceof Error ? callbackError.message : "Failed to load callback events");
      setCallbackEvents([]);
    }
  };

  useEffect(() => {
    void refresh();
  }, [
    filterProviderProfileId,
    filterStatus,
    filterCorrelationId,
    filterExecutionId,
    filterFrom,
    filterTo,
  ]);

  useEffect(() => {
    void loadDispatchDetail(selectedDispatchId);
  }, [selectedDispatchId]);

  useEffect(() => {
    void loadProviderHealth(dispatchProfileId);
    void loadCallbackEvents(dispatchProfileId);
  }, [dispatchProfileId]);

  const createProfile = async () => {
    try {
      setError("");
      const response = await apiFetch(`${API_URL}/plugin/workflow-interop/providers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, webhookUrl, secret: secret || null }),
      });
      if (!response.ok) {
        throw new Error(`Failed to create provider profile (${response.status})`);
      }
      setSecret("");
      await refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create provider profile");
    }
  };

  const deleteProfile = async (id: string) => {
    try {
      setError("");
      const response = await apiFetch(`${API_URL}/plugin/workflow-interop/providers/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(`Failed to delete profile (${response.status})`);
      }
      await refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete profile");
    }
  };

  const testProfile = async (id: string) => {
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/workflow-interop/providers/${encodeURIComponent(id)}/test`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(`Profile test failed (${response.status})`);
      }
      await refresh();
    } catch (testError) {
      setError(testError instanceof Error ? testError.message : "Profile test failed");
      await refresh();
    }
  };

  const dispatchEvent = async () => {
    try {
      setError("");
      const response = await apiFetch(`${API_URL}/plugin/workflow-interop/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerProfileId: dispatchProfileId,
          eventType,
          payload: { emittedAt: new Date().toISOString(), source: "workflow-interop-ui" },
        }),
      });
      if (!response.ok) {
        throw new Error(`Failed to dispatch (${response.status})`);
      }
      await refresh();
      await loadCallbackEvents(dispatchProfileId);
    } catch (dispatchError) {
      setError(dispatchError instanceof Error ? dispatchError.message : "Failed to dispatch event");
    }
  };

  const retryDispatch = async (dispatchId: string) => {
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/workflow-interop/dispatches/${encodeURIComponent(dispatchId)}/retry`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(`Retry failed (${response.status})`);
      }
      await refresh();
      await loadDispatchDetail(dispatchId);
      await loadCallbackEvents(dispatchProfileId);
    } catch (retryError) {
      setError(retryError instanceof Error ? retryError.message : "Retry failed");
    }
  };

  const replayDispatch = async (dispatchId: string) => {
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/workflow-interop/dispatches/${encodeURIComponent(dispatchId)}/replay`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(`Replay failed (${response.status})`);
      }
      await refresh();
      await loadCallbackEvents(dispatchProfileId);
    } catch (replayError) {
      setError(replayError instanceof Error ? replayError.message : "Replay failed");
    }
  };

  const requeueDeadLetter = async (dispatchId: string) => {
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/workflow-interop/dead-letters/${encodeURIComponent(dispatchId)}/requeue`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(`Requeue failed (${response.status})`);
      }
      await refresh();
      await loadDispatchDetail(dispatchId);
      await loadCallbackEvents(dispatchProfileId);
    } catch (requeueError) {
      setError(requeueError instanceof Error ? requeueError.message : "Requeue failed");
    }
  };

  const goToSection = (section: Section) => {
    navigate(section === "overview" ? "/plugins/workflow-interop" : `/plugins/workflow-interop/${section}`);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Workflow Interop"
        subtitle="n8n-first automation bridge for outbound triggers, callback health, and delivery recovery."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Interop Menu</h3>
          <div className="mt-3 space-y-2">
            <button type="button" onClick={() => goToSection("overview")} className={sectionClass(activeSection === "overview")}>Overview</button>
            <button type="button" onClick={() => goToSection("settings")} className={sectionClass(activeSection === "settings")}>Settings</button>
            <button type="button" onClick={() => goToSection("info")} className={sectionClass(activeSection === "info")}>App Info</button>
          </div>
        </SurfaceCard>

        <div className="space-y-6">
          {activeSection === "settings" ? (
            <SurfaceCard className="p-5">
              <h4 className="font-semibold text-ink-900 dark:text-white">Settings</h4>
              <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                Configure callback signature policy, retry budgets, replay controls, and dead-letter thresholds.
              </p>
            </SurfaceCard>
          ) : null}

          {activeSection === "info" ? (
            <SurfaceCard className="p-5">
              <h4 className="font-semibold text-ink-900 dark:text-white">App Info</h4>
              <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                This plugin now supports provider lifecycle, dispatch detail tracking, retry/replay controls, callback
                health checks, and dead-letter requeue operations.
              </p>
            </SurfaceCard>
          ) : null}

          {activeSection === "overview" ? (
            <>
              {error ? (
                <SurfaceCard>
                  <p className="text-sm text-rose-500">{error}</p>
                </SurfaceCard>
              ) : null}

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Provider Profiles</h3>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Profile Name" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <input value={webhookUrl} onChange={(event) => setWebhookUrl(event.target.value)} placeholder="https://n8n.example.com/webhook/..." className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <input value={secret} type="password" onChange={(event) => setSecret(event.target.value)} placeholder="Signing Secret" className="rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => void createProfile()} className={secondaryButtonClass}>Create Provider</button>
                  <button type="button" onClick={() => void refresh()} className={secondaryButtonClass} disabled={loading}>{loading ? "Refreshing..." : "Refresh"}</button>
                </div>

                <div className="mt-4 space-y-3">
                  {profiles.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No provider profiles configured.</p>
                  ) : (
                    profiles.map((profile) => (
                      <div key={profile.id} className="rounded-lg border border-surface-200 p-3 dark:border-slate-700">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-ink-900 dark:text-white">{profile.name}</p>
                            <p className="text-xs text-ink-500 dark:text-slate-400">{profile.webhookUrl}</p>
                            <p className="text-xs text-ink-500 dark:text-slate-400">Last test: {formatDateTime(profile.lastTestedAt)} • {profile.lastTestMessage ?? "No test run yet"}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button type="button" className={secondaryButtonClass} onClick={() => { setDispatchProfileId(profile.id); void loadProviderHealth(profile.id); }}>Select</button>
                            <button type="button" className={secondaryButtonClass} onClick={() => void testProfile(profile.id)}>Test</button>
                            <button type="button" className={secondaryButtonClass} onClick={() => void deleteProfile(profile.id)}>Delete</button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Callback Health</h3>
                {selectedProfile ? (
                  <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">Provider: {selectedProfile.name}</p>
                ) : null}
                {providerHealth ? (
                  <div className="mt-3 rounded-lg border border-surface-200 p-3 text-sm dark:border-slate-700">
                    <p className="font-medium text-ink-900 dark:text-white">Status: {providerHealth.status}</p>
                    <p className="text-xs text-ink-600 dark:text-slate-300">dispatches: {providerHealth.counts.dispatches} • completed: {providerHealth.counts.completed} • failed: {providerHealth.counts.failed} • dead letters: {providerHealth.counts.deadLetters}</p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-ink-600 dark:text-slate-300">Select a provider to view callback health.</p>
                )}
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Callback Inspection</h3>
                <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">
                  Signature verdict, checkpoint, and callback metadata for selected provider.
                </p>
                <div className="mt-3 space-y-2">
                  {callbackEvents.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No callback events recorded yet.</p>
                  ) : (
                    callbackEvents.map((event) => (
                      <div key={event.id} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium text-ink-900 dark:text-white">{event.status}</p>
                          <span className={event.signatureValid ? "text-emerald-600" : "text-rose-500"}>
                            {event.signatureValid ? "signature: valid" : "signature: invalid"}
                          </span>
                        </div>
                        <p className="text-xs text-ink-600 dark:text-slate-300">
                          dispatch: {event.dispatchId} • checkpoint: {event.checkpoint ?? "n/a"} • run: {event.providerRunId ?? "n/a"}
                        </p>
                        <p className="text-xs text-ink-500 dark:text-slate-400">
                          {formatDateTime(event.createdAt)} • ip: {event.sourceIp}
                        </p>
                        {event.error ? (
                          <p className="text-xs text-rose-500">error: {event.error}</p>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Dispatch Event</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <select value={dispatchProfileId} onChange={(event) => setDispatchProfileId(event.target.value)} className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                    <option value="">Select profile</option>
                    {profiles.map((profile) => (
                      <option key={profile.id} value={profile.id}>{profile.name}</option>
                    ))}
                  </select>
                  <input value={eventType} onChange={(event) => setEventType(event.target.value)} placeholder="event.type" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div className="mt-3">
                  <button type="button" onClick={() => void dispatchEvent()} className={secondaryButtonClass} disabled={!dispatchProfileId}>Dispatch</button>
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Dispatch Filters</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <select
                    value={filterProviderProfileId}
                    onChange={(event) => setFilterProviderProfileId(event.target.value)}
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">All providers</option>
                    {profiles.map((profile) => (
                      <option key={profile.id} value={profile.id}>{profile.name}</option>
                    ))}
                  </select>
                  <select
                    value={filterStatus}
                    onChange={(event) => setFilterStatus(event.target.value as DispatchStatus | "")}
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">All statuses</option>
                    <option value="queued">queued</option>
                    <option value="dispatched">dispatched</option>
                    <option value="acknowledged">acknowledged</option>
                    <option value="running">running</option>
                    <option value="completed">completed</option>
                    <option value="failed">failed</option>
                    <option value="dead_letter">dead_letter</option>
                  </select>
                  <input
                    value={filterCorrelationId}
                    onChange={(event) => setFilterCorrelationId(event.target.value)}
                    placeholder="Correlation ID"
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={filterExecutionId}
                    onChange={(event) => setFilterExecutionId(event.target.value)}
                    placeholder="Execution ID (provider run)"
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={filterFrom}
                    onChange={(event) => setFilterFrom(event.target.value)}
                    type="datetime-local"
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={filterTo}
                    onChange={(event) => setFilterTo(event.target.value)}
                    type="datetime-local"
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div className="mt-3">
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => {
                      setFilterProviderProfileId("");
                      setFilterStatus("");
                      setFilterCorrelationId("");
                      setFilterExecutionId("");
                      setFilterFrom("");
                      setFilterTo("");
                    }}
                  >
                    Clear Filters
                  </button>
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Recent Dispatches</h3>
                <div className="mt-3 space-y-2">
                  {dispatches.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No dispatches yet.</p>
                  ) : (
                    dispatches.map((dispatch) => (
                      <button key={dispatch.id} type="button" onClick={() => setSelectedDispatchId(dispatch.id)} className="w-full rounded-lg border border-surface-200 px-3 py-2 text-left text-sm dark:border-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium text-ink-900 dark:text-white">{dispatch.eventType}</p>
                          <span className={["inline-flex rounded-full px-2 py-1 text-[11px] font-semibold", statusClass[dispatch.status]].join(" ")}>{dispatch.status}</span>
                        </div>
                        <p className="text-xs text-ink-600 dark:text-slate-300">
                          attempts: {dispatch.attempts}{dispatch.maxAttempts ? `/${dispatch.maxAttempts}` : ""} • {formatDateTime(dispatch.createdAt)}
                          {dispatch.nextRetryAt ? ` • next retry: ${formatDateTime(dispatch.nextRetryAt)}` : ""}
                        </p>
                        <p className="text-[11px] text-ink-400 dark:text-slate-500">{dispatch.correlationId}</p>
                      </button>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Dispatch Detail</h3>
                {selectedDispatchDetail ? (
                  <>
                    <div className="mt-3 rounded-lg border border-surface-200 p-3 text-sm dark:border-slate-700">
                      <p className="font-medium text-ink-900 dark:text-white">{selectedDispatchDetail.eventType}</p>
                      <p className="text-xs text-ink-600 dark:text-slate-300">status: {selectedDispatchDetail.status} • attempts: {selectedDispatchDetail.attempts}</p>
                      <p className="text-xs text-ink-600 dark:text-slate-300">updated: {formatDateTime(selectedDispatchDetail.updatedAt)}</p>
                      <pre className="mt-2 overflow-x-auto rounded bg-surface-100 p-2 text-[11px] dark:bg-slate-900">{JSON.stringify(selectedDispatchDetail.payload ?? {}, null, 2)}</pre>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" className={secondaryButtonClass} onClick={() => void replayDispatch(selectedDispatchDetail.id)}>Replay</button>
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        disabled={selectedDispatchDetail.status !== "failed" && selectedDispatchDetail.status !== "dead_letter"}
                        onClick={() => void retryDispatch(selectedDispatchDetail.id)}
                      >
                        Retry
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-ink-600 dark:text-slate-300">Select a dispatch to inspect payload and controls.</p>
                )}
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Dead Letters</h3>
                <div className="mt-3 space-y-2">
                  {deadLetters.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No dead-letter dispatches.</p>
                  ) : (
                    deadLetters.map((dispatch) => (
                      <div key={dispatch.id} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                        <p className="font-medium text-ink-900 dark:text-white">{dispatch.eventType}</p>
                        <p className="text-xs text-ink-600 dark:text-slate-300">{dispatch.id} • attempts: {dispatch.attempts} • {dispatch.lastError ?? "No error message"}</p>
                        <div className="mt-2">
                          <button type="button" className={secondaryButtonClass} onClick={() => void requeueDeadLetter(dispatch.id)}>Requeue</button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
