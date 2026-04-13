import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/api-gateway-manager/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/api-gateway-manager/info")) {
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
    healthy: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    failing: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
    untested: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
};
const lifecycleClass = {
    draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    published: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    retired: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};
const formatDateTime = (value) => {
    if (!value) {
        return "Never";
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
};
export const ApiGatewayManagerPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const [profiles, setProfiles] = useState([]);
    const [apis, setApis] = useState([]);
    const [operations, setOperations] = useState([]);
    const [publishHistory, setPublishHistory] = useState([]);
    const [policies, setPolicies] = useState([]);
    const [subscriptions, setSubscriptions] = useState([]);
    const [routeTests, setRouteTests] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [toastMessage, setToastMessage] = useState("");
    const [name, setName] = useState("APIM Prod");
    const [provider, setProvider] = useState("azure-apim");
    const [baseUrl, setBaseUrl] = useState("https://example.azure-api.net");
    const [authType, setAuthType] = useState("bearer");
    const [secret, setSecret] = useState("");
    const [selectedProviderId, setSelectedProviderId] = useState("");
    const [selectedApiId, setSelectedApiId] = useState("");
    const [apiName, setApiName] = useState("orders-api");
    const [apiPath, setApiPath] = useState("/orders");
    const [apiVersion, setApiVersion] = useState("v1");
    const [apiLifecycle, setApiLifecycle] = useState("draft");
    const [openApiPayload, setOpenApiPayload] = useState(`{
  "openapi": "3.0.0",
  "info": { "title": "Orders API", "version": "1.0.0" },
  "paths": {
    "/orders": { "get": {}, "post": {} },
    "/orders/{id}": { "get": {}, "put": {}, "delete": {} }
  }
}`);
    const [publishNote, setPublishNote] = useState("");
    const [policyName, setPolicyName] = useState("rate-limit");
    const [policyScope, setPolicyScope] = useState("api");
    const [policyConfigJson, setPolicyConfigJson] = useState("{\n  \"requestsPerMinute\": 120\n}");
    const [subscriptionName, setSubscriptionName] = useState("Default Consumer");
    const [routeTestMethod, setRouteTestMethod] = useState("GET");
    const [routeTestPath, setRouteTestPath] = useState("/orders");
    const [pendingDeleteProfileId, setPendingDeleteProfileId] = useState("");
    const [pendingDeleteApiId, setPendingDeleteApiId] = useState("");
    const selectedApi = useMemo(() => apis.find((api) => api.id === selectedApiId) ?? null, [apis, selectedApiId]);
    const effectiveProviderId = selectedApi?.providerProfileId ?? selectedProviderId;
    const selectedProvider = useMemo(() => profiles.find((profile) => profile.id === effectiveProviderId) ?? null, [profiles, effectiveProviderId]);
    const pendingDeleteProfile = useMemo(() => profiles.find((profile) => profile.id === pendingDeleteProfileId) ?? null, [profiles, pendingDeleteProfileId]);
    const pendingDeleteApi = useMemo(() => apis.find((api) => api.id === pendingDeleteApiId) ?? null, [apis, pendingDeleteApiId]);
    const selectedProviderCapabilities = selectedProvider?.capabilities?.supports;
    const supportsApis = selectedProviderCapabilities?.apis ?? true;
    const supportsOperations = selectedProviderCapabilities?.operations ?? true;
    const supportsPolicies = selectedProviderCapabilities?.policies ?? true;
    const supportsPublish = selectedProviderCapabilities?.publish ?? true;
    const supportsSubscriptions = selectedProviderCapabilities?.subscriptions ?? true;
    const supportsRouteTest = selectedProviderCapabilities?.routeTest ?? true;
    const refresh = async () => {
        setLoading(true);
        setError("");
        try {
            const [profilesResponse, apisResponse, subscriptionsResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/api-gateway-manager/providers`),
                apiFetch(`${API_URL}/plugin/api-gateway-manager/apis`),
                apiFetch(`${API_URL}/plugin/api-gateway-manager/subscriptions`),
            ]);
            if (!profilesResponse.ok) {
                throw new Error(`Failed to load providers (${profilesResponse.status})`);
            }
            if (!apisResponse.ok) {
                throw new Error(`Failed to load APIs (${apisResponse.status})`);
            }
            if (!subscriptionsResponse.ok) {
                throw new Error(`Failed to load subscriptions (${subscriptionsResponse.status})`);
            }
            const profilesJson = (await profilesResponse.json());
            const apisJson = (await apisResponse.json());
            const subscriptionsJson = (await subscriptionsResponse.json());
            const providerData = profilesJson.data ?? [];
            const apiData = apisJson.data ?? [];
            setProfiles(providerData);
            setApis(apiData);
            setSubscriptions(subscriptionsJson.data ?? []);
            const providerExists = providerData.some((item) => item.id === selectedProviderId);
            if (!providerExists) {
                setSelectedProviderId(providerData[0]?.id ?? "");
            }
            const apiExists = apiData.some((item) => item.id === selectedApiId);
            if (!apiExists) {
                setSelectedApiId(apiData[0]?.id ?? "");
            }
        }
        catch (refreshError) {
            setError(refreshError instanceof Error ? refreshError.message : "Failed to load gateway data");
        }
        finally {
            setLoading(false);
        }
    };
    const loadApiDetails = async (apiId) => {
        if (!apiId) {
            setOperations([]);
            setPublishHistory([]);
            setPolicies([]);
            setRouteTests([]);
            return;
        }
        try {
            const [operationsResponse, historyResponse, policiesResponse, routeTestsResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/operations`),
                apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/publish-history?limit=50`),
                apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/policies`),
                apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/route-tests?limit=10`),
            ]);
            if (!operationsResponse.ok) {
                throw new Error(`Failed to load operations (${operationsResponse.status})`);
            }
            if (!historyResponse.ok) {
                throw new Error(`Failed to load publish history (${historyResponse.status})`);
            }
            if (!policiesResponse.ok) {
                throw new Error(`Failed to load policies (${policiesResponse.status})`);
            }
            if (!routeTestsResponse.ok) {
                throw new Error(`Failed to load route tests (${routeTestsResponse.status})`);
            }
            const operationsJson = (await operationsResponse.json());
            const historyJson = (await historyResponse.json());
            const policiesJson = (await policiesResponse.json());
            const routeTestsJson = (await routeTestsResponse.json());
            setOperations(operationsJson.data ?? []);
            setPublishHistory(historyJson.data ?? []);
            setPolicies(policiesJson.data ?? []);
            setRouteTests(routeTestsJson.data ?? []);
        }
        catch (detailsError) {
            setError(detailsError instanceof Error ? detailsError.message : "Failed to load API details");
            setOperations([]);
            setPublishHistory([]);
            setPolicies([]);
            setRouteTests([]);
        }
    };
    useEffect(() => {
        void refresh();
    }, []);
    useEffect(() => {
        void loadApiDetails(selectedApiId);
    }, [selectedApiId]);
    useEffect(() => {
        if (!toastMessage) {
            return;
        }
        const timer = setTimeout(() => setToastMessage(""), 2500);
        return () => clearTimeout(timer);
    }, [toastMessage]);
    const createProfile = async () => {
        if (!name.trim()) {
            setError("Profile name is required");
            return;
        }
        if (!baseUrl.trim()) {
            setError("Provider base URL is required");
            return;
        }
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/providers`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, provider, baseUrl, authType, secret: secret || null }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create provider profile (${response.status})`);
            }
            setSecret("");
            await refresh();
            setToastMessage("Provider profile created");
        }
        catch (createError) {
            setError(createError instanceof Error ? createError.message : "Failed to create provider profile");
        }
    };
    const testProfile = async (id) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/providers/${encodeURIComponent(id)}/test`, { method: "POST" });
            if (!response.ok) {
                throw new Error(`Profile test failed (${response.status})`);
            }
            await refresh();
            setToastMessage("Provider profile test succeeded");
        }
        catch (testError) {
            setError(testError instanceof Error ? testError.message : "Profile test failed");
            await refresh();
        }
    };
    const deleteProfile = async (id) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/providers/${encodeURIComponent(id)}`, { method: "DELETE" });
            if (!response.ok) {
                throw new Error(`Failed to delete profile (${response.status})`);
            }
            await refresh();
            setToastMessage("Provider profile deleted");
        }
        catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Failed to delete profile");
        }
    };
    const createApi = async () => {
        if (!apiName.trim()) {
            setError("API name is required");
            return;
        }
        if (!apiPath.trim()) {
            setError("API path is required");
            return;
        }
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/apis`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    providerProfileId: selectedProviderId,
                    name: apiName,
                    path: apiPath,
                    version: apiVersion,
                    lifecycle: apiLifecycle,
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create API (${response.status})`);
            }
            await refresh();
            setToastMessage("API created");
        }
        catch (createError) {
            setError(createError instanceof Error ? createError.message : "Failed to create API");
        }
    };
    const updateApiLifecycle = async (id, lifecycle) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(id)}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ lifecycle }),
            });
            if (!response.ok) {
                throw new Error(`Failed to update API (${response.status})`);
            }
            await refresh();
            setToastMessage("API lifecycle updated");
        }
        catch (updateError) {
            setError(updateError instanceof Error ? updateError.message : "Failed to update API");
        }
    };
    const deleteApi = async (id) => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(id)}`, {
                method: "DELETE",
            });
            if (!response.ok) {
                throw new Error(`Failed to delete API (${response.status})`);
            }
            await refresh();
            setToastMessage("API deleted");
        }
        catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Failed to delete API");
        }
    };
    const importOpenApi = async () => {
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/import-openapi`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    providerProfileId: selectedProviderId,
                    name: apiName,
                    path: apiPath,
                    version: apiVersion,
                    lifecycle: apiLifecycle,
                    openapi: openApiPayload,
                }),
            });
            if (!response.ok) {
                throw new Error(`OpenAPI import failed (${response.status})`);
            }
            await refresh();
            setToastMessage("OpenAPI imported");
        }
        catch (importError) {
            setError(importError instanceof Error ? importError.message : "OpenAPI import failed");
        }
    };
    const publishApi = async () => {
        if (!selectedApiId) {
            return;
        }
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(selectedApiId)}/publish`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ note: publishNote || null }),
            });
            if (!response.ok) {
                throw new Error(`Publish failed (${response.status})`);
            }
            setPublishNote("");
            await refresh();
            await loadApiDetails(selectedApiId);
            setToastMessage("API published");
        }
        catch (publishError) {
            setError(publishError instanceof Error ? publishError.message : "Publish failed");
        }
    };
    const upsertPolicy = async () => {
        if (!selectedApiId) {
            return;
        }
        let config;
        try {
            config = JSON.parse(policyConfigJson);
        }
        catch {
            setError("Policy config must be valid JSON");
            return;
        }
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(selectedApiId)}/policies`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: policyName, scope: policyScope, config }),
            });
            if (!response.ok) {
                throw new Error(`Failed to save policy (${response.status})`);
            }
            await loadApiDetails(selectedApiId);
            setToastMessage("Policy saved");
        }
        catch (policyError) {
            setError(policyError instanceof Error ? policyError.message : "Failed to save policy");
        }
    };
    const createSubscription = async () => {
        if (!selectedProviderId || !selectedApiId || !subscriptionName.trim()) {
            return;
        }
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/subscriptions`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    providerProfileId: selectedProviderId,
                    apiId: selectedApiId,
                    name: subscriptionName.trim(),
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create subscription (${response.status})`);
            }
            await refresh();
            setToastMessage("Subscription created");
        }
        catch (subError) {
            setError(subError instanceof Error ? subError.message : "Failed to create subscription");
        }
    };
    const runRouteTest = async () => {
        if (!selectedApiId || !routeTestPath.trim()) {
            return;
        }
        try {
            setError("");
            const response = await apiFetch(`${API_URL}/plugin/api-gateway-manager/routes/test`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    apiId: selectedApiId,
                    method: routeTestMethod,
                    path: routeTestPath.trim(),
                }),
            });
            const json = (await response.json());
            if (json.meta?.history) {
                setRouteTests(json.meta.history);
            }
            if (!response.ok) {
                throw new Error(`Route test failed (${response.status})`);
            }
            setToastMessage("Route test completed");
        }
        catch (routeError) {
            setError(routeError instanceof Error ? routeError.message : "Route test failed");
        }
    };
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/api-gateway-manager" : `/plugins/api-gateway-manager/${section}`);
    };
    const confirmDeleteProfile = async () => {
        const id = pendingDeleteProfileId;
        if (!id) {
            return;
        }
        setPendingDeleteProfileId("");
        await deleteProfile(id);
    };
    const confirmDeleteApi = async () => {
        const id = pendingDeleteApiId;
        if (!id) {
            return;
        }
        setPendingDeleteApiId("");
        await deleteApi(id);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "API Gateway Manager", subtitle: "Provider-agnostic gateway operations for profile health, API inventory, OpenAPI import, and publish tracking." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Gateway Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsx("button", { "data-testid": "apigw-nav-overview", type: "button", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: "Overview" }), _jsx("button", { "data-testid": "apigw-nav-settings", type: "button", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: "Settings" }), _jsx("button", { "data-testid": "apigw-nav-info", type: "button", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: "App Info" })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Settings" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure provider capability policies, credential rotation cadence, and publish approval guardrails." })] })) : null, activeSection === "info" ? (_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "App Info" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "This plugin provides provider profile lifecycle, API inventory CRUD, OpenAPI import operations discovery, and publish event history." })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, loading && profiles.length === 0 && apis.length === 0 ? (_jsx(SurfaceCard, { className: "p-5", children: _jsxs("div", { className: "space-y-3", children: [_jsx("div", { className: "h-4 w-40 animate-pulse rounded bg-surface-200 dark:bg-slate-700" }), _jsx("div", { className: "h-10 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" }), _jsx("div", { className: "h-10 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" }), _jsx("div", { className: "h-28 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" })] }) })) : null, _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Provider Profiles" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("input", { "data-testid": "apigw-profile-name-input", value: name, onChange: (event) => setName(event.target.value), placeholder: "Profile Name", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { "data-testid": "apigw-profile-provider-select", value: provider, onChange: (event) => setProvider(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "azure-apim", children: "azure-apim" }), _jsx("option", { value: "kong", children: "kong" }), _jsx("option", { value: "apigee", children: "apigee" }), _jsx("option", { value: "aws-api-gateway", children: "aws-api-gateway" })] }), _jsx("input", { "data-testid": "apigw-profile-base-url-input", value: baseUrl, onChange: (event) => setBaseUrl(event.target.value), placeholder: "https://gateway.example.com", className: "rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { "data-testid": "apigw-profile-auth-type-select", value: authType, onChange: (event) => setAuthType(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "bearer", children: "bearer" }), _jsx("option", { value: "api_key", children: "api_key" }), _jsx("option", { value: "none", children: "none" })] }), _jsx("input", { "data-testid": "apigw-profile-secret-input", value: secret, type: "password", onChange: (event) => setSecret(event.target.value), placeholder: "Credential/Token", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("div", { className: "mt-4 flex gap-2", children: [_jsx("button", { "data-testid": "apigw-action-create-profile", type: "button", onClick: () => void createProfile(), className: secondaryButtonClass, children: "Create Profile" }), _jsx("button", { "data-testid": "apigw-action-refresh", type: "button", onClick: () => void refresh(), className: secondaryButtonClass, disabled: loading, children: loading ? "Refreshing..." : "Refresh" })] }), _jsx("div", { className: "mt-4 space-y-3", children: profiles.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No profiles configured." })) : (profiles.map((profile) => (_jsx("div", { "data-testid": `apigw-profile-card-${profile.id}`, className: "rounded-lg border border-surface-200 p-3 dark:border-slate-700", children: _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: profile.name }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: [profile.provider, " \u2022 ", profile.baseUrl] }), _jsxs("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: ["Last test: ", formatDateTime(profile.lastTestedAt), " \u2022 ", profile.lastTestMessage ?? "No test run yet"] })] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: ["inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", statusClass[profile.status]].join(" "), children: profile.status }), _jsx("button", { "data-testid": `apigw-profile-test-${profile.id}`, type: "button", className: secondaryButtonClass, onClick: () => void testProfile(profile.id), children: "Test" }), _jsx("button", { "data-testid": `apigw-profile-delete-${profile.id}`, type: "button", className: secondaryButtonClass, onClick: () => setPendingDeleteProfileId(profile.id), children: "Delete" })] })] }) }, profile.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "API Inventory" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsxs("select", { "data-testid": "apigw-provider-select", value: selectedProviderId, onChange: (event) => setSelectedProviderId(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "Select provider profile" }), profiles.map((profile) => (_jsx("option", { value: profile.id, children: profile.name }, profile.id)))] }), _jsx("input", { "data-testid": "apigw-api-name-input", value: apiName, onChange: (event) => setApiName(event.target.value), placeholder: "API Name", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { "data-testid": "apigw-api-path-input", value: apiPath, onChange: (event) => setApiPath(event.target.value), placeholder: "/orders", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { "data-testid": "apigw-api-version-input", value: apiVersion, onChange: (event) => setApiVersion(event.target.value), placeholder: "v1", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { "data-testid": "apigw-api-lifecycle-select", value: apiLifecycle, onChange: (event) => setApiLifecycle(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "draft", children: "draft" }), _jsx("option", { value: "published", children: "published" }), _jsx("option", { value: "retired", children: "retired" })] })] }), _jsxs("div", { className: "mt-4 flex flex-wrap gap-2", children: [_jsx("button", { "data-testid": "apigw-action-create-api", type: "button", onClick: () => void createApi(), disabled: !selectedProviderId || !supportsApis, className: secondaryButtonClass, children: "Create API" }), _jsx("button", { "data-testid": "apigw-action-import-openapi", type: "button", onClick: () => void importOpenApi(), disabled: !selectedProviderId || !supportsApis, className: secondaryButtonClass, children: "Import OpenAPI" })] }), selectedProviderId && !supportsApis ? (_jsx("p", { "data-testid": "apigw-capability-apis-unsupported", className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Selected provider does not support API inventory operations." })) : null, _jsx("textarea", { "data-testid": "apigw-openapi-payload-input", value: openApiPayload, onChange: (event) => setOpenApiPayload(event.target.value), rows: 10, className: "mt-3 w-full rounded-md border border-ink-200 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" }), _jsx("div", { className: "mt-4 space-y-3", children: apis.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No APIs configured." })) : (apis.map((api) => (_jsx("button", { type: "button", onClick: () => setSelectedApiId(api.id), className: [
                                                                "w-full rounded-lg border p-3 text-left transition",
                                                                selectedApiId === api.id
                                                                    ? "border-brand-400 bg-brand-50 dark:bg-brand-900/20"
                                                                    : "border-surface-200 hover:bg-surface-50 dark:border-slate-700 dark:hover:bg-slate-900",
                                                            ].join(" "), children: _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: api.name }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: [api.path, " \u2022 ", api.version, " \u2022 profile: ", api.providerProfileId] }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Updated: ", formatDateTime(api.updatedAt)] })] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: ["inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", lifecycleClass[api.lifecycle]].join(" "), children: api.lifecycle }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: (event) => { event.stopPropagation(); void updateApiLifecycle(api.id, api.lifecycle === "retired" ? "draft" : "retired"); }, children: api.lifecycle === "retired" ? "Restore" : "Retire" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: (event) => { event.stopPropagation(); setPendingDeleteApiId(api.id); }, children: "Delete" })] })] }) }, api.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Selected API Operations" }), selectedApi ? (_jsxs("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: [selectedApi.name, " \u2022 ", selectedApi.path, " \u2022 OpenAPI ", selectedApi.openapiVersion ?? "n/a"] })) : null, _jsx("div", { className: "mt-3 space-y-2", children: selectedApiId ? (!supportsOperations ? (_jsx("p", { "data-testid": "apigw-capability-operations-unsupported", className: "text-sm text-ink-600 dark:text-slate-300", children: "Operations inventory is not supported by selected provider." })) : (operations.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No operations found for this API." })) : (operations.map((operation) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: operation.path }), _jsx("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: operation.methods.join(", ") || "No methods" })] }, operation.path)))))) : (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Select an API to view operations." })) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Publish" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]", children: [_jsx("input", { "data-testid": "apigw-publish-note-input", value: publishNote, onChange: (event) => setPublishNote(event.target.value), placeholder: "Release note", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { "data-testid": "apigw-action-publish", type: "button", onClick: () => void publishApi(), disabled: !selectedApiId || !supportsPublish, className: secondaryButtonClass, children: "Publish Selected API" })] }), !supportsPublish ? (_jsx("p", { "data-testid": "apigw-capability-publish-unsupported", className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Publish lifecycle actions are not supported by selected provider." })) : null, _jsx("h4", { className: "mt-4 text-sm font-semibold text-ink-900 dark:text-white", children: "Publish History" }), _jsx("div", { className: "mt-2 space-y-2", children: selectedApiId ? (publishHistory.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No publish events yet." })) : (publishHistory.map((event) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: event.note ?? "Published without note" }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: [formatDateTime(event.createdAt), " \u2022 profile: ", event.providerProfileId] })] }, event.id))))) : (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Select an API to view publish history." })) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Policies" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("input", { "data-testid": "apigw-policy-name-input", value: policyName, onChange: (event) => setPolicyName(event.target.value), placeholder: "Policy name", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { "data-testid": "apigw-policy-scope-input", value: policyScope, onChange: (event) => setPolicyScope(event.target.value), placeholder: "Scope", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("textarea", { "data-testid": "apigw-policy-config-input", value: policyConfigJson, onChange: (event) => setPolicyConfigJson(event.target.value), rows: 6, className: "mt-3 w-full rounded-md border border-ink-200 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" }), _jsx("div", { className: "mt-3", children: _jsx("button", { "data-testid": "apigw-action-save-policy", type: "button", onClick: () => void upsertPolicy(), disabled: !selectedApiId || !supportsPolicies, className: secondaryButtonClass, children: "Save Policy" }) }), !supportsPolicies ? (_jsx("p", { "data-testid": "apigw-capability-policies-unsupported", className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Policy management is not supported by selected provider." })) : null, _jsx("div", { className: "mt-3 space-y-2", children: !supportsPolicies ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Policy list unavailable for this provider." })) : policies.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No policies configured for selected API." })) : (policies.map((policy) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: policy.name }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["scope: ", policy.scope, " \u2022 updated: ", formatDateTime(policy.updatedAt)] })] }, policy.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Subscriptions" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]", children: [_jsx("input", { "data-testid": "apigw-subscription-name-input", value: subscriptionName, onChange: (event) => setSubscriptionName(event.target.value), placeholder: "Subscription name", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { "data-testid": "apigw-action-create-subscription", type: "button", onClick: () => void createSubscription(), disabled: !selectedProviderId || !selectedApiId || !supportsSubscriptions, className: secondaryButtonClass, children: "Create Subscription" })] }), !supportsSubscriptions ? (_jsx("p", { "data-testid": "apigw-capability-subscriptions-unsupported", className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Subscription management is not supported by selected provider." })) : null, _jsx("div", { className: "mt-3 space-y-2", children: !supportsSubscriptions ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Subscriptions unavailable for this provider." })) : subscriptions.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No subscriptions yet." })) : (subscriptions.map((subscription) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: subscription.name }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["status: ", subscription.status, " \u2022 api: ", subscription.apiId] })] }, subscription.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Runtime Route Test" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-[120px_1fr_auto]", children: [_jsxs("select", { "data-testid": "apigw-route-test-method-select", value: routeTestMethod, onChange: (event) => setRouteTestMethod(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "GET", children: "GET" }), _jsx("option", { value: "POST", children: "POST" }), _jsx("option", { value: "PUT", children: "PUT" }), _jsx("option", { value: "PATCH", children: "PATCH" }), _jsx("option", { value: "DELETE", children: "DELETE" })] }), _jsx("input", { "data-testid": "apigw-route-test-path-input", value: routeTestPath, onChange: (event) => setRouteTestPath(event.target.value), placeholder: "/orders/123", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { "data-testid": "apigw-action-route-test", type: "button", onClick: () => void runRouteTest(), disabled: !selectedApiId || !supportsRouteTest, className: secondaryButtonClass, children: "Run Test" })] }), !supportsRouteTest ? (_jsx("p", { "data-testid": "apigw-capability-route-test-unsupported", className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Runtime route testing is not supported by selected provider." })) : null, _jsx("div", { className: "mt-3 space-y-2", children: !supportsRouteTest ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Route tests unavailable for this provider." })) : routeTests.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No route tests yet." })) : (routeTests.map((test) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsxs("p", { className: "font-medium text-ink-900 dark:text-white", children: [test.method, " ", test.path] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: [test.statusCode, " \u2022 ", test.success ? "success" : "failure", " \u2022 ", test.message] })] }, test.id)))) })] })] })) : null] })] })] }), pendingDeleteProfile ? (_jsx("div", { className: "fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4", children: _jsxs("div", { className: "w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900", children: [_jsx("h4", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Delete Provider Profile" }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["This will remove profile ", _jsx("span", { className: "font-semibold", children: pendingDeleteProfile.name }), " and related mapped records."] }), _jsxs("div", { className: "mt-4 flex justify-end gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => setPendingDeleteProfileId(""), children: "Cancel" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void confirmDeleteProfile(), children: "Confirm Delete" })] })] }) })) : null, pendingDeleteApi ? (_jsx("div", { className: "fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4", children: _jsxs("div", { className: "w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900", children: [_jsx("h4", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Delete API" }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["This will remove API ", _jsx("span", { className: "font-semibold", children: pendingDeleteApi.name }), " and its related policies, publish history, tests, and subscriptions."] }), _jsxs("div", { className: "mt-4 flex justify-end gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => setPendingDeleteApiId(""), children: "Cancel" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void confirmDeleteApi(), children: "Confirm Delete" })] })] }) })) : null, toastMessage ? (_jsx("div", { className: "fixed bottom-4 right-4 z-50 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 shadow-md dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300", children: toastMessage })) : null] }));
};
