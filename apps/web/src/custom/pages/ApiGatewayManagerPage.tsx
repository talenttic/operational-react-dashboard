import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

type GatewayProvider = "azure-apim" | "kong" | "apigee" | "aws-api-gateway";
type ProviderCapabilities = {
  provider: GatewayProvider;
  maturity: "ga" | "beta";
  supports: {
    gateways: boolean;
    apis: boolean;
    operations: boolean;
    policies: boolean;
    publish: boolean;
    subscriptions: boolean;
    routeTest: boolean;
    productPlans: boolean;
    deployments: boolean;
  };
};

type ProviderProfile = {
  id: string;
  name: string;
  provider: GatewayProvider;
  baseUrl: string;
  authType: "bearer" | "api_key" | "none";
  status: "untested" | "healthy" | "failing";
  lastTestedAt: string | null;
  lastTestMessage: string | null;
  capabilities?: ProviderCapabilities;
};

type GatewayApiLifecycle = "draft" | "published" | "retired";

type GatewayApi = {
  id: string;
  providerProfileId: string;
  name: string;
  path: string;
  version: string;
  lifecycle: GatewayApiLifecycle;
  openapiTitle: string | null;
  openapiVersion: string | null;
  createdAt: string;
  updatedAt: string;
};

type ApiOperation = {
  path: string;
  methods: string[];
};

type PublishEvent = {
  id: string;
  apiId: string;
  providerProfileId: string;
  note: string | null;
  createdAt: string;
};

type GatewayPolicy = {
  id: string;
  apiId: string;
  name: string;
  scope: string;
  config: Record<string, unknown>;
  updatedAt: string;
};

type GatewaySubscription = {
  id: string;
  providerProfileId: string;
  apiId: string;
  name: string;
  status: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
};

type RouteTest = {
  id: string;
  apiId: string;
  method: string;
  path: string;
  statusCode: number;
  success: boolean;
  message: string;
  createdAt: string;
};

type Section = "overview" | "settings" | "info";

const resolveSection = (pathname: string): Section => {
  if (pathname.includes("/plugins/api-gateway-manager/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/api-gateway-manager/info")) {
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

const statusClass: Record<ProviderProfile["status"], string> = {
  healthy: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  failing: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  untested: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
};

const lifecycleClass: Record<GatewayApiLifecycle, string> = {
  draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  published: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  retired: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};

const formatDateTime = (value: string | null): string => {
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

  const [profiles, setProfiles] = useState<ProviderProfile[]>([]);
  const [apis, setApis] = useState<GatewayApi[]>([]);
  const [operations, setOperations] = useState<ApiOperation[]>([]);
  const [publishHistory, setPublishHistory] = useState<PublishEvent[]>([]);
  const [policies, setPolicies] = useState<GatewayPolicy[]>([]);
  const [subscriptions, setSubscriptions] = useState<GatewaySubscription[]>([]);
  const [routeTests, setRouteTests] = useState<RouteTest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  const [name, setName] = useState("APIM Prod");
  const [provider, setProvider] = useState<GatewayProvider>("azure-apim");
  const [baseUrl, setBaseUrl] = useState("https://example.azure-api.net");
  const [authType, setAuthType] = useState<"bearer" | "api_key" | "none">("bearer");
  const [secret, setSecret] = useState("");

  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [selectedApiId, setSelectedApiId] = useState("");

  const [apiName, setApiName] = useState("orders-api");
  const [apiPath, setApiPath] = useState("/orders");
  const [apiVersion, setApiVersion] = useState("v1");
  const [apiLifecycle, setApiLifecycle] = useState<GatewayApiLifecycle>("draft");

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
  const selectedProvider = useMemo(
    () => profiles.find((profile) => profile.id === effectiveProviderId) ?? null,
    [profiles, effectiveProviderId],
  );
  const pendingDeleteProfile = useMemo(
    () => profiles.find((profile) => profile.id === pendingDeleteProfileId) ?? null,
    [profiles, pendingDeleteProfileId],
  );
  const pendingDeleteApi = useMemo(
    () => apis.find((api) => api.id === pendingDeleteApiId) ?? null,
    [apis, pendingDeleteApiId],
  );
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

      const profilesJson = (await profilesResponse.json()) as { data?: ProviderProfile[] };
      const apisJson = (await apisResponse.json()) as { data?: GatewayApi[] };
      const subscriptionsJson = (await subscriptionsResponse.json()) as { data?: GatewaySubscription[] };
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
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to load gateway data");
    } finally {
      setLoading(false);
    }
  };

  const loadApiDetails = async (apiId: string) => {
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

      const operationsJson = (await operationsResponse.json()) as { data?: ApiOperation[] };
      const historyJson = (await historyResponse.json()) as { data?: PublishEvent[] };
      const policiesJson = (await policiesResponse.json()) as { data?: GatewayPolicy[] };
      const routeTestsJson = (await routeTestsResponse.json()) as { data?: RouteTest[] };
      setOperations(operationsJson.data ?? []);
      setPublishHistory(historyJson.data ?? []);
      setPolicies(policiesJson.data ?? []);
      setRouteTests(routeTestsJson.data ?? []);
    } catch (detailsError) {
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
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create provider profile");
    }
  };

  const testProfile = async (id: string) => {
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/api-gateway-manager/providers/${encodeURIComponent(id)}/test`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(`Profile test failed (${response.status})`);
      }
      await refresh();
      setToastMessage("Provider profile test succeeded");
    } catch (testError) {
      setError(testError instanceof Error ? testError.message : "Profile test failed");
      await refresh();
    }
  };

  const deleteProfile = async (id: string) => {
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/api-gateway-manager/providers/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        throw new Error(`Failed to delete profile (${response.status})`);
      }
      await refresh();
      setToastMessage("Provider profile deleted");
    } catch (deleteError) {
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
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create API");
    }
  };

  const updateApiLifecycle = async (id: string, lifecycle: GatewayApiLifecycle) => {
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
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Failed to update API");
    }
  };

  const deleteApi = async (id: string) => {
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
    } catch (deleteError) {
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
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "OpenAPI import failed");
    }
  };

  const publishApi = async () => {
    if (!selectedApiId) {
      return;
    }
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(selectedApiId)}/publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note: publishNote || null }),
        },
      );
      if (!response.ok) {
        throw new Error(`Publish failed (${response.status})`);
      }
      setPublishNote("");
      await refresh();
      await loadApiDetails(selectedApiId);
      setToastMessage("API published");
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Publish failed");
    }
  };

  const upsertPolicy = async () => {
    if (!selectedApiId) {
      return;
    }
    let config: Record<string, unknown>;
    try {
      config = JSON.parse(policyConfigJson) as Record<string, unknown>;
    } catch {
      setError("Policy config must be valid JSON");
      return;
    }
    try {
      setError("");
      const response = await apiFetch(
        `${API_URL}/plugin/api-gateway-manager/apis/${encodeURIComponent(selectedApiId)}/policies`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: policyName, scope: policyScope, config }),
        },
      );
      if (!response.ok) {
        throw new Error(`Failed to save policy (${response.status})`);
      }
      await loadApiDetails(selectedApiId);
      setToastMessage("Policy saved");
    } catch (policyError) {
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
    } catch (subError) {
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
      const json = (await response.json()) as { meta?: { history?: RouteTest[] } };
      if (json.meta?.history) {
        setRouteTests(json.meta.history);
      }
      if (!response.ok) {
        throw new Error(`Route test failed (${response.status})`);
      }
      setToastMessage("Route test completed");
    } catch (routeError) {
      setError(routeError instanceof Error ? routeError.message : "Route test failed");
    }
  };

  const goToSection = (section: Section) => {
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

  return (
    <>
    <div className="space-y-8">
      <SectionHeader
        title="API Gateway Manager"
        subtitle="Provider-agnostic gateway operations for profile health, API inventory, OpenAPI import, and publish tracking."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Gateway Menu</h3>
          <div className="mt-3 space-y-2">
            <button data-testid="apigw-nav-overview" type="button" onClick={() => goToSection("overview")} className={sectionClass(activeSection === "overview")}>Overview</button>
            <button data-testid="apigw-nav-settings" type="button" onClick={() => goToSection("settings")} className={sectionClass(activeSection === "settings")}>Settings</button>
            <button data-testid="apigw-nav-info" type="button" onClick={() => goToSection("info")} className={sectionClass(activeSection === "info")}>App Info</button>
          </div>
        </SurfaceCard>

        <div className="space-y-6">
          {activeSection === "settings" ? (
            <SurfaceCard className="p-5">
              <h4 className="font-semibold text-ink-900 dark:text-white">Settings</h4>
              <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                Configure provider capability policies, credential rotation cadence, and publish approval guardrails.
              </p>
            </SurfaceCard>
          ) : null}

          {activeSection === "info" ? (
            <SurfaceCard className="p-5">
              <h4 className="font-semibold text-ink-900 dark:text-white">App Info</h4>
              <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                This plugin provides provider profile lifecycle, API inventory CRUD, OpenAPI import operations discovery,
                and publish event history.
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

              {loading && profiles.length === 0 && apis.length === 0 ? (
                <SurfaceCard className="p-5">
                  <div className="space-y-3">
                    <div className="h-4 w-40 animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                    <div className="h-10 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                    <div className="h-10 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                    <div className="h-28 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                  </div>
                </SurfaceCard>
              ) : null}

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Provider Profiles</h3>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <input data-testid="apigw-profile-name-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Profile Name" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <select data-testid="apigw-profile-provider-select" value={provider} onChange={(event) => setProvider(event.target.value as GatewayProvider)} className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                    <option value="azure-apim">azure-apim</option>
                    <option value="kong">kong</option>
                    <option value="apigee">apigee</option>
                    <option value="aws-api-gateway">aws-api-gateway</option>
                  </select>
                  <input data-testid="apigw-profile-base-url-input" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://gateway.example.com" className="rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900" />
                  <select data-testid="apigw-profile-auth-type-select" value={authType} onChange={(event) => setAuthType(event.target.value as "bearer" | "api_key" | "none")} className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                    <option value="bearer">bearer</option>
                    <option value="api_key">api_key</option>
                    <option value="none">none</option>
                  </select>
                  <input data-testid="apigw-profile-secret-input" value={secret} type="password" onChange={(event) => setSecret(event.target.value)} placeholder="Credential/Token" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div className="mt-4 flex gap-2">
                  <button data-testid="apigw-action-create-profile" type="button" onClick={() => void createProfile()} className={secondaryButtonClass}>Create Profile</button>
                  <button data-testid="apigw-action-refresh" type="button" onClick={() => void refresh()} className={secondaryButtonClass} disabled={loading}>{loading ? "Refreshing..." : "Refresh"}</button>
                </div>

                <div className="mt-4 space-y-3">
                  {profiles.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No profiles configured.</p>
                  ) : (
                    profiles.map((profile) => (
                      <div data-testid={`apigw-profile-card-${profile.id}`} key={profile.id} className="rounded-lg border border-surface-200 p-3 dark:border-slate-700">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-ink-900 dark:text-white">{profile.name}</p>
                            <p className="text-xs text-ink-500 dark:text-slate-400">{profile.provider} • {profile.baseUrl}</p>
                            <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">Last test: {formatDateTime(profile.lastTestedAt)} • {profile.lastTestMessage ?? "No test run yet"}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={["inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", statusClass[profile.status]].join(" ")}>{profile.status}</span>
                            <button data-testid={`apigw-profile-test-${profile.id}`} type="button" className={secondaryButtonClass} onClick={() => void testProfile(profile.id)}>Test</button>
                            <button data-testid={`apigw-profile-delete-${profile.id}`} type="button" className={secondaryButtonClass} onClick={() => setPendingDeleteProfileId(profile.id)}>Delete</button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">API Inventory</h3>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <select data-testid="apigw-provider-select" value={selectedProviderId} onChange={(event) => setSelectedProviderId(event.target.value)} className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                    <option value="">Select provider profile</option>
                    {profiles.map((profile) => (
                      <option key={profile.id} value={profile.id}>{profile.name}</option>
                    ))}
                  </select>
                  <input data-testid="apigw-api-name-input" value={apiName} onChange={(event) => setApiName(event.target.value)} placeholder="API Name" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <input data-testid="apigw-api-path-input" value={apiPath} onChange={(event) => setApiPath(event.target.value)} placeholder="/orders" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <input data-testid="apigw-api-version-input" value={apiVersion} onChange={(event) => setApiVersion(event.target.value)} placeholder="v1" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <select data-testid="apigw-api-lifecycle-select" value={apiLifecycle} onChange={(event) => setApiLifecycle(event.target.value as GatewayApiLifecycle)} className="rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900">
                    <option value="draft">draft</option>
                    <option value="published">published</option>
                    <option value="retired">retired</option>
                  </select>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button data-testid="apigw-action-create-api" type="button" onClick={() => void createApi()} disabled={!selectedProviderId || !supportsApis} className={secondaryButtonClass}>Create API</button>
                  <button data-testid="apigw-action-import-openapi" type="button" onClick={() => void importOpenApi()} disabled={!selectedProviderId || !supportsApis} className={secondaryButtonClass}>Import OpenAPI</button>
                </div>
                {selectedProviderId && !supportsApis ? (
                  <p data-testid="apigw-capability-apis-unsupported" className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                    Selected provider does not support API inventory operations.
                  </p>
                ) : null}
                <textarea data-testid="apigw-openapi-payload-input" value={openApiPayload} onChange={(event) => setOpenApiPayload(event.target.value)} rows={10} className="mt-3 w-full rounded-md border border-ink-200 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />

                <div className="mt-4 space-y-3">
                  {apis.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No APIs configured.</p>
                  ) : (
                    apis.map((api) => (
                      <button
                        key={api.id}
                        type="button"
                        onClick={() => setSelectedApiId(api.id)}
                        className={[
                          "w-full rounded-lg border p-3 text-left transition",
                          selectedApiId === api.id
                            ? "border-brand-400 bg-brand-50 dark:bg-brand-900/20"
                            : "border-surface-200 hover:bg-surface-50 dark:border-slate-700 dark:hover:bg-slate-900",
                        ].join(" ")}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-ink-900 dark:text-white">{api.name}</p>
                            <p className="text-xs text-ink-500 dark:text-slate-400">{api.path} • {api.version} • profile: {api.providerProfileId}</p>
                            <p className="text-xs text-ink-500 dark:text-slate-400">Updated: {formatDateTime(api.updatedAt)}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={["inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", lifecycleClass[api.lifecycle]].join(" ")}>{api.lifecycle}</span>
                            <button type="button" className={secondaryButtonClass} onClick={(event) => { event.stopPropagation(); void updateApiLifecycle(api.id, api.lifecycle === "retired" ? "draft" : "retired"); }}>
                              {api.lifecycle === "retired" ? "Restore" : "Retire"}
                            </button>
                            <button type="button" className={secondaryButtonClass} onClick={(event) => { event.stopPropagation(); setPendingDeleteApiId(api.id); }}>Delete</button>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Selected API Operations</h3>
                {selectedApi ? (
                  <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">
                    {selectedApi.name} • {selectedApi.path} • OpenAPI {selectedApi.openapiVersion ?? "n/a"}
                  </p>
                ) : null}
                <div className="mt-3 space-y-2">
                  {selectedApiId ? (
                    !supportsOperations ? (
                      <p data-testid="apigw-capability-operations-unsupported" className="text-sm text-ink-600 dark:text-slate-300">
                        Operations inventory is not supported by selected provider.
                      </p>
                    ) : (
                    operations.length === 0 ? (
                      <p className="text-sm text-ink-600 dark:text-slate-300">No operations found for this API.</p>
                    ) : (
                      operations.map((operation) => (
                        <div key={operation.path} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                          <p className="font-medium text-ink-900 dark:text-white">{operation.path}</p>
                          <p className="text-xs text-ink-600 dark:text-slate-300">{operation.methods.join(", ") || "No methods"}</p>
                        </div>
                      ))
                    )
                    )
                  ) : (
                    <p className="text-sm text-ink-600 dark:text-slate-300">Select an API to view operations.</p>
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Publish</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]">
                  <input data-testid="apigw-publish-note-input" value={publishNote} onChange={(event) => setPublishNote(event.target.value)} placeholder="Release note" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <button data-testid="apigw-action-publish" type="button" onClick={() => void publishApi()} disabled={!selectedApiId || !supportsPublish} className={secondaryButtonClass}>Publish Selected API</button>
                </div>
                {!supportsPublish ? (
                  <p data-testid="apigw-capability-publish-unsupported" className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                    Publish lifecycle actions are not supported by selected provider.
                  </p>
                ) : null}

                <h4 className="mt-4 text-sm font-semibold text-ink-900 dark:text-white">Publish History</h4>
                <div className="mt-2 space-y-2">
                  {selectedApiId ? (
                    publishHistory.length === 0 ? (
                      <p className="text-sm text-ink-600 dark:text-slate-300">No publish events yet.</p>
                    ) : (
                      publishHistory.map((event) => (
                        <div key={event.id} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                          <p className="font-medium text-ink-900 dark:text-white">{event.note ?? "Published without note"}</p>
                          <p className="text-xs text-ink-600 dark:text-slate-300">{formatDateTime(event.createdAt)} • profile: {event.providerProfileId}</p>
                        </div>
                      ))
                    )
                  ) : (
                    <p className="text-sm text-ink-600 dark:text-slate-300">Select an API to view publish history.</p>
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Policies</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <input data-testid="apigw-policy-name-input" value={policyName} onChange={(event) => setPolicyName(event.target.value)} placeholder="Policy name" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <input data-testid="apigw-policy-scope-input" value={policyScope} onChange={(event) => setPolicyScope(event.target.value)} placeholder="Scope" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <textarea data-testid="apigw-policy-config-input" value={policyConfigJson} onChange={(event) => setPolicyConfigJson(event.target.value)} rows={6} className="mt-3 w-full rounded-md border border-ink-200 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
                <div className="mt-3">
                  <button data-testid="apigw-action-save-policy" type="button" onClick={() => void upsertPolicy()} disabled={!selectedApiId || !supportsPolicies} className={secondaryButtonClass}>Save Policy</button>
                </div>
                {!supportsPolicies ? (
                  <p data-testid="apigw-capability-policies-unsupported" className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                    Policy management is not supported by selected provider.
                  </p>
                ) : null}
                <div className="mt-3 space-y-2">
                  {!supportsPolicies ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">Policy list unavailable for this provider.</p>
                  ) : policies.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No policies configured for selected API.</p>
                  ) : (
                    policies.map((policy) => (
                      <div key={policy.id} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                        <p className="font-medium text-ink-900 dark:text-white">{policy.name}</p>
                        <p className="text-xs text-ink-600 dark:text-slate-300">scope: {policy.scope} • updated: {formatDateTime(policy.updatedAt)}</p>
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Subscriptions</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]">
                  <input data-testid="apigw-subscription-name-input" value={subscriptionName} onChange={(event) => setSubscriptionName(event.target.value)} placeholder="Subscription name" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <button data-testid="apigw-action-create-subscription" type="button" onClick={() => void createSubscription()} disabled={!selectedProviderId || !selectedApiId || !supportsSubscriptions} className={secondaryButtonClass}>Create Subscription</button>
                </div>
                {!supportsSubscriptions ? (
                  <p data-testid="apigw-capability-subscriptions-unsupported" className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                    Subscription management is not supported by selected provider.
                  </p>
                ) : null}
                <div className="mt-3 space-y-2">
                  {!supportsSubscriptions ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">Subscriptions unavailable for this provider.</p>
                  ) : subscriptions.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No subscriptions yet.</p>
                  ) : (
                    subscriptions.map((subscription) => (
                      <div key={subscription.id} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                        <p className="font-medium text-ink-900 dark:text-white">{subscription.name}</p>
                        <p className="text-xs text-ink-600 dark:text-slate-300">status: {subscription.status} • api: {subscription.apiId}</p>
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Runtime Route Test</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[120px_1fr_auto]">
                  <select data-testid="apigw-route-test-method-select" value={routeTestMethod} onChange={(event) => setRouteTestMethod(event.target.value)} className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                  <input data-testid="apigw-route-test-path-input" value={routeTestPath} onChange={(event) => setRouteTestPath(event.target.value)} placeholder="/orders/123" className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  <button data-testid="apigw-action-route-test" type="button" onClick={() => void runRouteTest()} disabled={!selectedApiId || !supportsRouteTest} className={secondaryButtonClass}>Run Test</button>
                </div>
                {!supportsRouteTest ? (
                  <p data-testid="apigw-capability-route-test-unsupported" className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                    Runtime route testing is not supported by selected provider.
                  </p>
                ) : null}
                <div className="mt-3 space-y-2">
                  {!supportsRouteTest ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">Route tests unavailable for this provider.</p>
                  ) : routeTests.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No route tests yet.</p>
                  ) : (
                    routeTests.map((test) => (
                      <div key={test.id} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                        <p className="font-medium text-ink-900 dark:text-white">{test.method} {test.path}</p>
                        <p className="text-xs text-ink-600 dark:text-slate-300">{test.statusCode} • {test.success ? "success" : "failure"} • {test.message}</p>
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
    {pendingDeleteProfile ? (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
        <div className="w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <h4 className="text-base font-semibold text-ink-900 dark:text-white">Delete Provider Profile</h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            This will remove profile <span className="font-semibold">{pendingDeleteProfile.name}</span> and related mapped records.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setPendingDeleteProfileId("")}>Cancel</button>
            <button type="button" className={secondaryButtonClass} onClick={() => void confirmDeleteProfile()}>Confirm Delete</button>
          </div>
        </div>
      </div>
    ) : null}
    {pendingDeleteApi ? (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
        <div className="w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <h4 className="text-base font-semibold text-ink-900 dark:text-white">Delete API</h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            This will remove API <span className="font-semibold">{pendingDeleteApi.name}</span> and its related policies, publish history, tests, and subscriptions.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setPendingDeleteApiId("")}>Cancel</button>
            <button type="button" className={secondaryButtonClass} onClick={() => void confirmDeleteApi()}>Confirm Delete</button>
          </div>
        </div>
      </div>
    ) : null}
    {toastMessage ? (
      <div className="fixed bottom-4 right-4 z-50 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 shadow-md dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300">
        {toastMessage}
      </div>
    ) : null}
    </>
  );
};
