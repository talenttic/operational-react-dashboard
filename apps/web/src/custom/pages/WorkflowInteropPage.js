import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/workflow-interop/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/workflow-interop/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active
        ? "border-brand-400 bg-brand-50 text-brand-700"
        : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
const secondaryButtonClass = "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
const statusClass = {
    queued: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    dispatched: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
    acknowledged: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
    running: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300",
    completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    failed: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    dead_letter: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};
const formatDateTime = (value) => {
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
    const [profiles, setProfiles] = useState([]);
    const [dispatches, setDispatches] = useState([]);
    const [deadLetters, setDeadLetters] = useState([]);
    const [selectedDispatchDetail, setSelectedDispatchDetail] = useState(null);
    const [providerHealth, setProviderHealth] = useState(null);
    const [callbackEvents, setCallbackEvents] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [name, setName] = useState("n8n Production");
    const [webhookUrl, setWebhookUrl] = useState("https://n8n.example.com/webhook/refine");
    const [secret, setSecret] = useState("");
    const [dispatchProfileId, setDispatchProfileId] = useState("");
    const [eventType, setEventType] = useState("incident.created");
    const [selectedDispatchId, setSelectedDispatchId] = useState("");
    const [filterProviderProfileId, setFilterProviderProfileId] = useState("");
    const [filterStatus, setFilterStatus] = useState("");
    const [filterCorrelationId, setFilterCorrelationId] = useState("");
    const [filterExecutionId, setFilterExecutionId] = useState("");
    const [filterFrom, setFilterFrom] = useState("");
    const [filterTo, setFilterTo] = useState("");
    const selectedProfile = useMemo(() => profiles.find((profile) => profile.id === dispatchProfileId) ?? null, [profiles, dispatchProfileId]);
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
            const profilesJson = (await profilesResponse.json());
            const dispatchesJson = (await dispatchesResponse.json());
            const deadLettersJson = (await deadLettersResponse.json());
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
        }
        catch (refreshError) {
            setError(refreshError instanceof Error ? refreshError.message : "Failed to load interop data");
        }
        finally {
            setLoading(false);
        }
    };
    const loadDispatchDetail = async (dispatchId) => {
        if (!dispatchId) {
            setSelectedDispatchDetail(null);
            return;
        }
        try {
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/dispatches/${encodeURIComponent(dispatchId)}`);
            if (!response.ok) {
                throw new Error(`Failed to load dispatch detail (${response.status})`);
            }
            const json = (await response.json());
            setSelectedDispatchDetail(json.data ?? null);
        }
        catch (detailError) {
            setError(detailError instanceof Error ? detailError.message : "Failed to load dispatch detail");
            setSelectedDispatchDetail(null);
        }
    };
    const loadProviderHealth = async (providerId) => {
        if (!providerId) {
            setProviderHealth(null);
            return;
        }
        try {
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/callbacks/${encodeURIComponent(providerId)}/health`);
            if (!response.ok) {
                throw new Error(`Failed to load callback health (${response.status})`);
            }
            const json = (await response.json());
            setProviderHealth(json.data ?? null);
        }
        catch (healthError) {
            setError(healthError instanceof Error ? healthError.message : "Failed to load callback health");
            setProviderHealth(null);
        }
    };
    const loadCallbackEvents = async (providerId) => {
        if (!providerId) {
            setCallbackEvents([]);
            return;
        }
        try {
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/callbacks/${encodeURIComponent(providerId)}/events?limit=25`);
            if (!response.ok) {
                throw new Error(`Failed to load callback events (${response.status})`);
            }
            const json = (await response.json());
            setCallbackEvents(json.data ?? []);
        }
        catch (callbackError) {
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
        }
        catch (createError) {
            setError(createError instanceof Error ? createError.message : "Failed to create provider profile");
        }
    };
    const deleteProfile = async (id) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/providers/${encodeURIComponent(id)}`, {
                method: "DELETE",
            });
            if (!response.ok) {
                throw new Error(`Failed to delete profile (${response.status})`);
            }
            await refresh();
        }
        catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Failed to delete profile");
        }
    };
    const testProfile = async (id) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/providers/${encodeURIComponent(id)}/test`, { method: "POST" });
            if (!response.ok) {
                throw new Error(`Profile test failed (${response.status})`);
            }
            await refresh();
        }
        catch (testError) {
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
        }
        catch (dispatchError) {
            setError(dispatchError instanceof Error ? dispatchError.message : "Failed to dispatch event");
        }
    };
    const retryDispatch = async (dispatchId) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/dispatches/${encodeURIComponent(dispatchId)}/retry`, { method: "POST" });
            if (!response.ok) {
                throw new Error(`Retry failed (${response.status})`);
            }
            await refresh();
            await loadDispatchDetail(dispatchId);
            await loadCallbackEvents(dispatchProfileId);
        }
        catch (retryError) {
            setError(retryError instanceof Error ? retryError.message : "Retry failed");
        }
    };
    const replayDispatch = async (dispatchId) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/dispatches/${encodeURIComponent(dispatchId)}/replay`, { method: "POST" });
            if (!response.ok) {
                throw new Error(`Replay failed (${response.status})`);
            }
            await refresh();
            await loadCallbackEvents(dispatchProfileId);
        }
        catch (replayError) {
            setError(replayError instanceof Error ? replayError.message : "Replay failed");
        }
    };
    const requeueDeadLetter = async (dispatchId) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/workflow-interop/dead-letters/${encodeURIComponent(dispatchId)}/requeue`, { method: "POST" });
            if (!response.ok) {
                throw new Error(`Requeue failed (${response.status})`);
            }
            await refresh();
            await loadDispatchDetail(dispatchId);
            await loadCallbackEvents(dispatchProfileId);
        }
        catch (requeueError) {
            setError(requeueError instanceof Error ? requeueError.message : "Requeue failed");
        }
    };
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/workflow-interop" : `/plugins/workflow-interop/${section}`);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Workflow Interop", subtitle: "n8n-first automation bridge for outbound triggers, callback health, and delivery recovery." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Interop Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsx("button", { type: "button", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: "Overview" }), _jsx("button", { type: "button", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: "Settings" }), _jsx("button", { type: "button", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: "App Info" })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Settings" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure callback signature policy, retry budgets, replay controls, and dead-letter thresholds." })] })) : null, activeSection === "info" ? (_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "App Info" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "This plugin now supports provider lifecycle, dispatch detail tracking, retry/replay controls, callback health checks, and dead-letter requeue operations." })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Provider Profiles" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("input", { value: name, onChange: (event) => setName(event.target.value), placeholder: "Profile Name", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: webhookUrl, onChange: (event) => setWebhookUrl(event.target.value), placeholder: "https://n8n.example.com/webhook/...", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: secret, type: "password", onChange: (event) => setSecret(event.target.value), placeholder: "Signing Secret", className: "rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("div", { className: "mt-4 flex gap-2", children: [_jsx("button", { type: "button", onClick: () => void createProfile(), className: secondaryButtonClass, children: "Create Provider" }), _jsx("button", { type: "button", onClick: () => void refresh(), className: secondaryButtonClass, disabled: loading, children: loading ? "Refreshing..." : "Refresh" })] }), _jsx("div", { className: "mt-4 space-y-3", children: profiles.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No provider profiles configured." })) : (profiles.map((profile) => (_jsx("div", { className: "rounded-lg border border-surface-200 p-3 dark:border-slate-700", children: _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: profile.name }), _jsx("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: profile.webhookUrl }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Last test: ", formatDateTime(profile.lastTestedAt), " \u2022 ", profile.lastTestMessage ?? "No test run yet"] })] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => { setDispatchProfileId(profile.id); void loadProviderHealth(profile.id); }, children: "Select" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void testProfile(profile.id), children: "Test" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void deleteProfile(profile.id), children: "Delete" })] })] }) }, profile.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Callback Health" }), selectedProfile ? (_jsxs("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: ["Provider: ", selectedProfile.name] })) : null, providerHealth ? (_jsxs("div", { className: "mt-3 rounded-lg border border-surface-200 p-3 text-sm dark:border-slate-700", children: [_jsxs("p", { className: "font-medium text-ink-900 dark:text-white", children: ["Status: ", providerHealth.status] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["dispatches: ", providerHealth.counts.dispatches, " \u2022 completed: ", providerHealth.counts.completed, " \u2022 failed: ", providerHealth.counts.failed, " \u2022 dead letters: ", providerHealth.counts.deadLetters] })] })) : (_jsx("p", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: "Select a provider to view callback health." }))] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Callback Inspection" }), _jsx("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: "Signature verdict, checkpoint, and callback metadata for selected provider." }), _jsx("div", { className: "mt-3 space-y-2", children: callbackEvents.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No callback events recorded yet." })) : (callbackEvents.map((event) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: event.status }), _jsx("span", { className: event.signatureValid ? "text-emerald-600" : "text-rose-500", children: event.signatureValid ? "signature: valid" : "signature: invalid" })] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["dispatch: ", event.dispatchId, " \u2022 checkpoint: ", event.checkpoint ?? "n/a", " \u2022 run: ", event.providerRunId ?? "n/a"] }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: [formatDateTime(event.createdAt), " \u2022 ip: ", event.sourceIp] }), event.error ? (_jsxs("p", { className: "text-xs text-rose-500", children: ["error: ", event.error] })) : null] }, event.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Dispatch Event" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsxs("select", { value: dispatchProfileId, onChange: (event) => setDispatchProfileId(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "Select profile" }), profiles.map((profile) => (_jsx("option", { value: profile.id, children: profile.name }, profile.id)))] }), _jsx("input", { value: eventType, onChange: (event) => setEventType(event.target.value), placeholder: "event.type", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", onClick: () => void dispatchEvent(), className: secondaryButtonClass, disabled: !dispatchProfileId, children: "Dispatch" }) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Dispatch Filters" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-3", children: [_jsxs("select", { value: filterProviderProfileId, onChange: (event) => setFilterProviderProfileId(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "All providers" }), profiles.map((profile) => (_jsx("option", { value: profile.id, children: profile.name }, profile.id)))] }), _jsxs("select", { value: filterStatus, onChange: (event) => setFilterStatus(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "All statuses" }), _jsx("option", { value: "queued", children: "queued" }), _jsx("option", { value: "dispatched", children: "dispatched" }), _jsx("option", { value: "acknowledged", children: "acknowledged" }), _jsx("option", { value: "running", children: "running" }), _jsx("option", { value: "completed", children: "completed" }), _jsx("option", { value: "failed", children: "failed" }), _jsx("option", { value: "dead_letter", children: "dead_letter" })] }), _jsx("input", { value: filterCorrelationId, onChange: (event) => setFilterCorrelationId(event.target.value), placeholder: "Correlation ID", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: filterExecutionId, onChange: (event) => setFilterExecutionId(event.target.value), placeholder: "Execution ID (provider run)", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: filterFrom, onChange: (event) => setFilterFrom(event.target.value), type: "datetime-local", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: filterTo, onChange: (event) => setFilterTo(event.target.value), type: "datetime-local", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => {
                                                        setFilterProviderProfileId("");
                                                        setFilterStatus("");
                                                        setFilterCorrelationId("");
                                                        setFilterExecutionId("");
                                                        setFilterFrom("");
                                                        setFilterTo("");
                                                    }, children: "Clear Filters" }) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Recent Dispatches" }), _jsx("div", { className: "mt-3 space-y-2", children: dispatches.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No dispatches yet." })) : (dispatches.map((dispatch) => (_jsxs("button", { type: "button", onClick: () => setSelectedDispatchId(dispatch.id), className: "w-full rounded-lg border border-surface-200 px-3 py-2 text-left text-sm dark:border-slate-700", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: dispatch.eventType }), _jsx("span", { className: ["inline-flex rounded-full px-2 py-1 text-[11px] font-semibold", statusClass[dispatch.status]].join(" "), children: dispatch.status })] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["attempts: ", dispatch.attempts, dispatch.maxAttempts ? `/${dispatch.maxAttempts}` : "", " \u2022 ", formatDateTime(dispatch.createdAt), dispatch.nextRetryAt ? ` • next retry: ${formatDateTime(dispatch.nextRetryAt)}` : ""] }), _jsx("p", { className: "text-[11px] text-ink-400 dark:text-slate-500", children: dispatch.correlationId })] }, dispatch.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Dispatch Detail" }), selectedDispatchDetail ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "mt-3 rounded-lg border border-surface-200 p-3 text-sm dark:border-slate-700", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: selectedDispatchDetail.eventType }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["status: ", selectedDispatchDetail.status, " \u2022 attempts: ", selectedDispatchDetail.attempts] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["updated: ", formatDateTime(selectedDispatchDetail.updatedAt)] }), _jsx("pre", { className: "mt-2 overflow-x-auto rounded bg-surface-100 p-2 text-[11px] dark:bg-slate-900", children: JSON.stringify(selectedDispatchDetail.payload ?? {}, null, 2) })] }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void replayDispatch(selectedDispatchDetail.id), children: "Replay" }), _jsx("button", { type: "button", className: secondaryButtonClass, disabled: selectedDispatchDetail.status !== "failed" && selectedDispatchDetail.status !== "dead_letter", onClick: () => void retryDispatch(selectedDispatchDetail.id), children: "Retry" })] })] })) : (_jsx("p", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: "Select a dispatch to inspect payload and controls." }))] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Dead Letters" }), _jsx("div", { className: "mt-3 space-y-2", children: deadLetters.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No dead-letter dispatches." })) : (deadLetters.map((dispatch) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: dispatch.eventType }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: [dispatch.id, " \u2022 attempts: ", dispatch.attempts, " \u2022 ", dispatch.lastError ?? "No error message"] }), _jsx("div", { className: "mt-2", children: _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void requeueDeadLetter(dispatch.id), children: "Requeue" }) })] }, dispatch.id)))) })] })] })) : null] })] })] }));
};
