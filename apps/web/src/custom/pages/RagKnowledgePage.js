import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
const OverviewIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M4 4.75A1.75 1.75 0 0 1 5.75 3h4.5A1.75 1.75 0 0 1 12 4.75v4.5A1.75 1.75 0 0 1 10.25 11h-4.5A1.75 1.75 0 0 1 4 9.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 3h4.5A1.75 1.75 0 0 1 20 4.75v4.5A1.75 1.75 0 0 1 18.25 11h-4.5A1.75 1.75 0 0 1 12 9.25v-4.5Zm-8 10A1.75 1.75 0 0 1 5.75 13h4.5A1.75 1.75 0 0 1 12 14.75v4.5A1.75 1.75 0 0 1 10.25 21h-4.5A1.75 1.75 0 0 1 4 19.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 13h4.5A1.75 1.75 0 0 1 20 14.75v4.5A1.75 1.75 0 0 1 18.25 21h-4.5A1.75 1.75 0 0 1 12 19.25v-4.5Z" }) }));
const SettingsIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M9.92 3.25a1.75 1.75 0 0 1 2.16 0l.82.67a1 1 0 0 0 .91.2l1.01-.27a1.75 1.75 0 0 1 2.03 1.12l.37.98a1 1 0 0 0 .72.62l1.03.25a1.75 1.75 0 0 1 1.24 1.77l-.07 1.06a1 1 0 0 0 .37.85l.82.67a1.75 1.75 0 0 1 0 2.16l-.67.82a1 1 0 0 0-.2.91l.27 1.01a1.75 1.75 0 0 1-1.12 2.03l-.98.37a1 1 0 0 0-.62.72l-.25 1.03a1.75 1.75 0 0 1-1.77 1.24l-1.06-.07a1 1 0 0 0-.85.37l-.67.82a1.75 1.75 0 0 1-2.16 0l-.82-.67a1 1 0 0 0-.91-.2l-1.01.27a1.75 1.75 0 0 1-2.03-1.12l-.37-.98a1 1 0 0 0-.72-.62l-1.03-.25a1.75 1.75 0 0 1-1.24-1.77l.07-1.06a1 1 0 0 0-.37-.85l-.82-.67a1.75 1.75 0 0 1 0-2.16l.67-.82a1 1 0 0 0 .2-.91l-.27-1.01a1.75 1.75 0 0 1 1.12-2.03l.98-.37a1 1 0 0 0 .62-.72l.25-1.03a1.75 1.75 0 0 1 1.77-1.24l1.06.07a1 1 0 0 0 .85-.37l.67-.82ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" }) }));
const InfoIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm0 4a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm1 5.5a.75.75 0 0 0-1.5 0v5a.75.75 0 0 0 1.5 0v-5Z" }) }));
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/rag/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/rag/info")) {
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
const tabClass = (active) => [
    "rounded-lg border px-3 py-1.5 text-xs font-semibold",
    active
        ? "border-brand-500 bg-brand-500 text-white"
        : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
export const RagKnowledgePage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = useMemo(() => resolveSection(location.pathname), [location.pathname]);
    const [activeTab, setActiveTab] = useState("collections");
    const [loadingHealth, setLoadingHealth] = useState(false);
    const [healthError, setHealthError] = useState("");
    const [health, setHealth] = useState(null);
    const [deepHealth, setDeepHealth] = useState(null);
    const [jobs, setJobs] = useState([]);
    const [jobsLoading, setJobsLoading] = useState(false);
    const [jobsError, setJobsError] = useState("");
    const [collections, setCollections] = useState([]);
    const [collectionsLoading, setCollectionsLoading] = useState(false);
    const [collectionsError, setCollectionsError] = useState("");
    const [records, setRecords] = useState([]);
    const [recordsLoading, setRecordsLoading] = useState(false);
    const [recordsError, setRecordsError] = useState("");
    const [selectedRecord, setSelectedRecord] = useState(null);
    const [recordDetailLoading, setRecordDetailLoading] = useState(false);
    const [recordDetailError, setRecordDetailError] = useState("");
    const [chunks, setChunks] = useState([]);
    const [chunksLoading, setChunksLoading] = useState(false);
    const [chunksError, setChunksError] = useState("");
    const [selectedChunk, setSelectedChunk] = useState(null);
    const [chunkDetailLoading, setChunkDetailLoading] = useState(false);
    const [chunkDetailError, setChunkDetailError] = useState("");
    const [queryInput, setQueryInput] = useState("deployment policy");
    const [queryResult, setQueryResult] = useState(null);
    const [queryLoading, setQueryLoading] = useState(false);
    const [queryError, setQueryError] = useState("");
    const [queryTrace, setQueryTrace] = useState(null);
    const [queryTraceLoading, setQueryTraceLoading] = useState(false);
    const [queryTraceError, setQueryTraceError] = useState("");
    const [actionMessage, setActionMessage] = useState("");
    const [actionError, setActionError] = useState("");
    const [indexing, setIndexing] = useState(false);
    const [retrying, setRetrying] = useState(false);
    const [ingesting, setIngesting] = useState(false);
    const [settings, setSettings] = useState(null);
    const [settingsLoading, setSettingsLoading] = useState(false);
    const [settingsSaving, setSettingsSaving] = useState(false);
    const [settingsError, setSettingsError] = useState("");
    const [settingsWarnings, setSettingsWarnings] = useState([]);
    const [settingsRuntime, setSettingsRuntime] = useState(null);
    const { data: canList } = useCan({ resource: "rag", action: "list" });
    const { data: canQuery } = useCan({ resource: "rag", action: "query" });
    const { data: canIndex } = useCan({ resource: "rag", action: "index" });
    const { data: canUpdate } = useCan({ resource: "rag", action: "update" });
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/rag" : `/plugins/rag/${section}`);
    };
    const loadHealth = useCallback(async () => {
        setLoadingHealth(true);
        setHealthError("");
        try {
            const [healthResponse, deepHealthResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/rag/health`),
                apiFetch(`${API_URL}/plugin/rag/health/deep`),
            ]);
            if (!healthResponse.ok) {
                throw new Error(`Failed to load RAG health (${healthResponse.status})`);
            }
            const healthJson = (await healthResponse.json());
            setHealth(healthJson.data ?? null);
            if (deepHealthResponse.ok) {
                const deepHealthJson = (await deepHealthResponse.json());
                setDeepHealth(deepHealthJson.data ?? null);
            }
            else {
                setDeepHealth(null);
            }
        }
        catch (error) {
            setHealthError(error instanceof Error ? error.message : "Failed to load RAG health");
            setHealth(null);
            setDeepHealth(null);
        }
        finally {
            setLoadingHealth(false);
        }
    }, []);
    const loadJobs = useCallback(async () => {
        setJobsLoading(true);
        setJobsError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/jobs?limit=50`);
            if (!response.ok) {
                throw new Error(`Failed to load RAG jobs (${response.status})`);
            }
            const json = (await response.json());
            setJobs(Array.isArray(json.data) ? json.data : []);
        }
        catch (error) {
            setJobsError(error instanceof Error ? error.message : "Failed to load RAG jobs");
            setJobs([]);
        }
        finally {
            setJobsLoading(false);
        }
    }, []);
    const loadCollections = useCallback(async () => {
        setCollectionsLoading(true);
        setCollectionsError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/collections?limit=50&page=1&sortBy=updatedAt&sortDir=desc`);
            if (!response.ok) {
                throw new Error(`Failed to load RAG collections (${response.status})`);
            }
            const json = (await response.json());
            setCollections(Array.isArray(json.data?.items) ? json.data.items : []);
        }
        catch (error) {
            setCollectionsError(error instanceof Error ? error.message : "Failed to load RAG collections");
            setCollections([]);
        }
        finally {
            setCollectionsLoading(false);
        }
    }, []);
    const loadRecords = useCallback(async () => {
        setRecordsLoading(true);
        setRecordsError("");
        setSelectedRecord(null);
        setRecordDetailError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/records?limit=50&page=1&sortBy=updatedAt&sortDir=desc`);
            if (!response.ok) {
                throw new Error(`Failed to load RAG records (${response.status})`);
            }
            const json = (await response.json());
            setRecords(Array.isArray(json.data?.items) ? json.data.items : []);
        }
        catch (error) {
            setRecordsError(error instanceof Error ? error.message : "Failed to load RAG records");
            setRecords([]);
        }
        finally {
            setRecordsLoading(false);
        }
    }, []);
    const loadRecordDetail = useCallback(async (id) => {
        setRecordDetailLoading(true);
        setRecordDetailError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/records/${encodeURIComponent(id)}`);
            if (!response.ok) {
                throw new Error(`Failed to load record detail (${response.status})`);
            }
            const json = (await response.json());
            setSelectedRecord(json.data ?? null);
        }
        catch (error) {
            setRecordDetailError(error instanceof Error ? error.message : "Failed to load record detail");
            setSelectedRecord(null);
        }
        finally {
            setRecordDetailLoading(false);
        }
    }, []);
    const loadChunks = useCallback(async () => {
        setChunksLoading(true);
        setChunksError("");
        setSelectedChunk(null);
        setChunkDetailError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/chunks?limit=50&page=1&sortBy=chunkIndex&sortDir=asc`);
            if (!response.ok) {
                throw new Error(`Failed to load RAG chunks (${response.status})`);
            }
            const json = (await response.json());
            setChunks(Array.isArray(json.data?.items) ? json.data.items : []);
        }
        catch (error) {
            setChunksError(error instanceof Error ? error.message : "Failed to load RAG chunks");
            setChunks([]);
        }
        finally {
            setChunksLoading(false);
        }
    }, []);
    const loadChunkDetail = useCallback(async (id) => {
        setChunkDetailLoading(true);
        setChunkDetailError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/chunks/${encodeURIComponent(id)}`);
            if (!response.ok) {
                throw new Error(`Failed to load chunk detail (${response.status})`);
            }
            const json = (await response.json());
            setSelectedChunk(json.data ?? null);
        }
        catch (error) {
            setChunkDetailError(error instanceof Error ? error.message : "Failed to load chunk detail");
            setSelectedChunk(null);
        }
        finally {
            setChunkDetailLoading(false);
        }
    }, []);
    useEffect(() => {
        if (activeSection !== "overview" || !canList?.can) {
            return;
        }
        void loadHealth();
    }, [activeSection, canList?.can, loadHealth]);
    useEffect(() => {
        if (activeSection !== "overview" || activeTab !== "jobs" || !canList?.can) {
            return;
        }
        void loadJobs();
    }, [activeSection, activeTab, canList?.can, loadJobs]);
    useEffect(() => {
        if (activeSection !== "overview" || !canList?.can || jobs.length > 0 || jobsLoading) {
            return;
        }
        void loadJobs();
    }, [activeSection, canList?.can, jobs.length, jobsLoading, loadJobs]);
    useEffect(() => {
        if (activeSection !== "overview" || !canList?.can) {
            return;
        }
        if (activeTab === "collections") {
            void loadCollections();
            return;
        }
        if (activeTab === "records") {
            void loadRecords();
            return;
        }
        if (activeTab === "chunks") {
            void loadChunks();
        }
    }, [activeSection, activeTab, canList?.can, loadCollections, loadRecords, loadChunks]);
    const runQuery = async () => {
        if (!canQuery?.can) {
            return;
        }
        const value = queryInput.trim();
        if (!value) {
            setQueryError("Query is required.");
            setQueryResult(null);
            return;
        }
        setQueryLoading(true);
        setQueryError("");
        setQueryTrace(null);
        setQueryTraceError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/query`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    query: value,
                    topK: 5,
                }),
            });
            if (!response.ok) {
                throw new Error(`Query failed (${response.status})`);
            }
            const json = (await response.json());
            setQueryResult(json.data ?? null);
        }
        catch (error) {
            setQueryError(error instanceof Error ? error.message : "Failed to run query");
            setQueryResult(null);
        }
        finally {
            setQueryLoading(false);
        }
    };
    const exportQueryTrace = async () => {
        if (!queryResult?.logId || !canList?.can) {
            return;
        }
        setQueryTraceLoading(true);
        setQueryTraceError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/query-logs/${encodeURIComponent(queryResult.logId)}/export`);
            if (!response.ok) {
                throw new Error(`Trace export failed (${response.status})`);
            }
            const json = (await response.json());
            setQueryTrace(json.data ?? null);
        }
        catch (error) {
            setQueryTraceError(error instanceof Error ? error.message : "Failed to export query trace");
            setQueryTrace(null);
        }
        finally {
            setQueryTraceLoading(false);
        }
    };
    const runIndex = async () => {
        if (!canIndex?.can) {
            setActionError("Missing permission: rag:index");
            setActionMessage("");
            return;
        }
        setIndexing(true);
        setActionError("");
        setActionMessage("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/index`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    sourceType: "document",
                    sourceRef: "ui/manual-index",
                    idempotencyKey: `ui-index-${Date.now()}`,
                }),
            });
            if (!response.ok) {
                throw new Error(`Index request failed (${response.status})`);
            }
            const json = (await response.json());
            setActionMessage(`Index job submitted: ${json.data?.id ?? "unknown"}`);
            if (activeTab === "jobs" && canList?.can) {
                void loadJobs();
            }
        }
        catch (error) {
            setActionError(error instanceof Error ? error.message : "Failed to submit index job");
        }
        finally {
            setIndexing(false);
        }
    };
    const retryFailedJob = async () => {
        if (!canUpdate?.can) {
            setActionError("Missing permission: rag:update");
            setActionMessage("");
            return;
        }
        const failedJob = jobs.find((job) => job.status === "failed");
        if (!failedJob) {
            setActionError("No failed jobs available to retry.");
            setActionMessage("");
            return;
        }
        setRetrying(true);
        setActionError("");
        setActionMessage("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/jobs/${encodeURIComponent(failedJob.id)}/retry`, {
                method: "POST",
            });
            if (!response.ok) {
                throw new Error(`Retry failed (${response.status})`);
            }
            setActionMessage(`Retry submitted for ${failedJob.id}`);
            if (canList?.can) {
                void loadJobs();
            }
        }
        catch (error) {
            setActionError(error instanceof Error ? error.message : "Failed to retry job");
        }
        finally {
            setRetrying(false);
        }
    };
    const ingestFromConnector = async () => {
        if (!canIndex?.can) {
            setActionError("Missing permission: rag:index");
            setActionMessage("");
            return;
        }
        setIngesting(true);
        setActionError("");
        setActionMessage("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/connectors/connector_canto/sync`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    eventType: "update",
                    limit: 1,
                }),
            });
            if (!response.ok) {
                throw new Error(`Connector ingest failed (${response.status})`);
            }
            const json = (await response.json());
            setActionMessage(`Connector ingest complete: assets=${json.data?.assetsProcessed ?? 0}, jobs=${json.data?.jobsTriggered ?? 0}`);
            if (canList?.can) {
                void loadCollections();
                void loadRecords();
                void loadJobs();
            }
        }
        catch (error) {
            setActionError(error instanceof Error ? error.message : "Failed connector ingest");
        }
        finally {
            setIngesting(false);
        }
    };
    const loadSettings = useCallback(async () => {
        const normalizeSettings = (input) => {
            if (!input) {
                return null;
            }
            return {
                vectorDbProvider: String(input.vectorDbProvider ?? "sqlite_local"),
                embeddingMode: input.embeddingMode === "internal" ? "internal" : "external",
                embeddingProvider: String(input.embeddingProvider ?? "openai"),
                embeddingModel: String(input.embeddingModel ?? "mock-embedding-v1"),
                retrievalModel: String(input.retrievalModel ?? "mock-retrieval-v1"),
                topK: Number(input.topK ?? 5),
                chunkSize: Number(input.chunkSize ?? 800),
                chunkOverlap: Number(input.chunkOverlap ?? 120),
                timeoutMs: Number(input.timeoutMs ?? 15000),
                retryLimit: Number(input.retryLimit ?? 3),
                agenticModeEnabled: Boolean(input.agenticModeEnabled ?? false),
                deterministicFallbackEnabled: Boolean(input.deterministicFallbackEnabled ?? true),
            };
        };
        setSettingsLoading(true);
        setSettingsError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/settings`);
            if (!response.ok) {
                throw new Error(`Failed to load settings (${response.status})`);
            }
            const json = (await response.json());
            setSettings(normalizeSettings(json.data?.settings ?? null));
            setSettingsWarnings(Array.isArray(json.data?.warnings) ? json.data.warnings : []);
            setSettingsRuntime(json.data?.runtime ?? null);
        }
        catch (error) {
            setSettingsError(error instanceof Error ? error.message : "Failed to load settings");
            setSettings(null);
            setSettingsWarnings([]);
            setSettingsRuntime(null);
        }
        finally {
            setSettingsLoading(false);
        }
    }, []);
    const saveSettings = async () => {
        if (!settings || !canUpdate?.can) {
            return;
        }
        setSettingsSaving(true);
        setSettingsError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/rag/settings`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(settings),
            });
            if (!response.ok) {
                const body = (await response.json().catch(() => ({})));
                throw new Error(Array.isArray(body.errors) && body.errors.length > 0
                    ? body.errors.join("; ")
                    : body.message || `Failed to save settings (${response.status})`);
            }
            const json = (await response.json());
            if (json.data?.settings) {
                setSettings((previous) => {
                    const normalized = {
                        vectorDbProvider: String(json.data?.settings?.vectorDbProvider ?? previous?.vectorDbProvider ?? "sqlite_local"),
                        embeddingMode: json.data?.settings?.embeddingMode === "internal" ? "internal" : "external",
                        embeddingProvider: String(json.data?.settings?.embeddingProvider ?? previous?.embeddingProvider ?? "openai"),
                        embeddingModel: String(json.data?.settings?.embeddingModel ?? previous?.embeddingModel ?? "mock-embedding-v1"),
                        retrievalModel: String(json.data?.settings?.retrievalModel ?? previous?.retrievalModel ?? "mock-retrieval-v1"),
                        topK: Number(json.data?.settings?.topK ?? previous?.topK ?? 5),
                        chunkSize: Number(json.data?.settings?.chunkSize ?? previous?.chunkSize ?? 800),
                        chunkOverlap: Number(json.data?.settings?.chunkOverlap ?? previous?.chunkOverlap ?? 120),
                        timeoutMs: Number(json.data?.settings?.timeoutMs ?? previous?.timeoutMs ?? 15000),
                        retryLimit: Number(json.data?.settings?.retryLimit ?? previous?.retryLimit ?? 3),
                        agenticModeEnabled: Boolean(json.data?.settings?.agenticModeEnabled ?? previous?.agenticModeEnabled ?? false),
                        deterministicFallbackEnabled: Boolean(json.data?.settings?.deterministicFallbackEnabled ?? previous?.deterministicFallbackEnabled ?? true),
                    };
                    return normalized;
                });
            }
            setSettingsWarnings(Array.isArray(json.data?.warnings) ? json.data.warnings : []);
            setSettingsRuntime(json.data?.runtime ?? settingsRuntime);
        }
        catch (error) {
            setSettingsError(error instanceof Error ? error.message : "Failed to save settings");
        }
        finally {
            setSettingsSaving(false);
        }
    };
    useEffect(() => {
        if (activeSection !== "settings" || !canList?.can) {
            return;
        }
        void loadSettings();
    }, [activeSection, canList?.can, loadSettings]);
    const renderOverview = () => (_jsxs("div", { className: "space-y-4", children: [!canList?.can ? (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-rose-500", children: "Missing permission: rag:list" }) })) : null, canList?.can ? (_jsxs(_Fragment, { children: [_jsx("div", { "data-testid": "rag-health-card", children: _jsxs(SurfaceCard, { className: "p-6", children: [_jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "RAG Health" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Provider readiness, vector connectivity, and queue backlog summary." })] }), _jsx("button", { type: "button", className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", onClick: () => void loadHealth(), disabled: loadingHealth, children: loadingHealth ? "Refreshing..." : "Refresh" })] }), healthError ? (_jsx("p", { className: "mt-3 text-sm text-rose-500", "data-testid": "rag-health-error", children: healthError })) : null, !healthError ? (_jsxs(_Fragment, { children: [!health?.provider?.embedding?.ready || !health?.vectorStore?.ready ? (_jsx("div", { className: "mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900", "data-testid": "rag-provider-warning", children: "Provider or vector store is not ready. Query and indexing may be degraded." })) : null, _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-4", children: [_jsxs("div", { className: "rounded-xl border border-surface-200 p-3 dark:border-slate-700", children: [_jsx("p", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Embedding" }), _jsx("p", { className: "mt-1 text-sm font-semibold text-ink-900 dark:text-white", children: health?.provider?.embedding?.status ?? "unknown" })] }), _jsxs("div", { className: "rounded-xl border border-surface-200 p-3 dark:border-slate-700", children: [_jsx("p", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Vector DB" }), _jsx("p", { className: "mt-1 text-sm font-semibold text-ink-900 dark:text-white", children: health?.vectorStore?.status ?? "unknown" })] }), _jsxs("div", { className: "rounded-xl border border-surface-200 p-3 dark:border-slate-700", children: [_jsx("p", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Queue Backlog" }), _jsxs("p", { className: "mt-1 text-sm font-semibold text-ink-900 dark:text-white", children: [String(health?.queue?.pendingJobs ?? 0), " pending"] })] }), _jsxs("div", { className: "rounded-xl border border-surface-200 p-3 dark:border-slate-700", children: [_jsx("p", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Failed Jobs" }), _jsxs("p", { className: "mt-1 text-sm font-semibold text-ink-900 dark:text-white", children: [String(health?.queue?.failedJobs ?? 0), " failed"] })] })] }), deepHealth ? (_jsxs("div", { "data-testid": "rag-health-deep-card", className: "mt-3 rounded-lg border border-surface-200 p-3 text-xs dark:border-slate-700", children: [_jsxs("p", { "data-testid": "rag-health-deep-embedding", children: ["embedding=", deepHealth.provider?.embedding?.status ?? "unknown", " reason=", deepHealth.provider?.embedding?.reason ?? "unknown"] }), _jsxs("p", { "data-testid": "rag-health-deep-retrieval", children: ["retrieval=", deepHealth.provider?.retrieval?.status ?? "unknown", " reason=", deepHealth.provider?.retrieval?.reason ?? "unknown"] }), _jsxs("p", { "data-testid": "rag-health-deep-vector", children: ["vectorStore=", deepHealth.vectorStore?.status ?? "unknown", " provider=", deepHealth.vectorStore?.provider ?? "unknown", " reason=", deepHealth.vectorStore?.reason ?? "unknown"] }), _jsxs("p", { "data-testid": "rag-health-deep-vector-probe", children: ["probeUrl=", deepHealth.vectorStore?.probeUrl ?? "-", " status=", String(deepHealth.vectorStore?.probeStatusCode ?? "-"), " latencyMs=", String(deepHealth.vectorStore?.probeLatencyMs ?? "-")] })] })) : null] })) : null] }) }), _jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h4", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Actions" }), _jsxs("div", { className: "mt-2 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "rag-action-index", className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", onClick: () => void runIndex(), disabled: indexing || !canIndex?.can, children: indexing ? "Submitting..." : "Run Index Job" }), _jsx("button", { type: "button", "data-testid": "rag-action-retry", className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", onClick: () => void retryFailedJob(), disabled: retrying || !canUpdate?.can || jobs.filter((job) => job.status === "failed").length === 0, children: retrying ? "Retrying..." : "Retry Failed Job" }), _jsx("button", { type: "button", "data-testid": "rag-action-query", className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", onClick: () => setActiveTab("query-playground"), disabled: !canQuery?.can, children: "Open Query Playground" }), _jsx("button", { type: "button", "data-testid": "rag-action-ingest-connector", className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", onClick: () => void ingestFromConnector(), disabled: ingesting || !canIndex?.can, children: ingesting ? "Syncing..." : "Ingest from Connector" })] }), actionError ? (_jsx("p", { className: "mt-2 text-xs text-rose-500", "data-testid": "rag-action-error", children: actionError })) : null, actionMessage ? (_jsx("p", { className: "mt-2 text-xs text-emerald-600", "data-testid": "rag-action-message", children: actionMessage })) : null] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "rag-tab-collections", className: tabClass(activeTab === "collections"), onClick: () => setActiveTab("collections"), children: "Collections" }), _jsx("button", { type: "button", "data-testid": "rag-tab-records", className: tabClass(activeTab === "records"), onClick: () => setActiveTab("records"), children: "Records" }), _jsx("button", { type: "button", "data-testid": "rag-tab-chunks", className: tabClass(activeTab === "chunks"), onClick: () => setActiveTab("chunks"), children: "Chunks" }), _jsx("button", { type: "button", "data-testid": "rag-tab-jobs", className: tabClass(activeTab === "jobs"), onClick: () => setActiveTab("jobs"), children: "Jobs" }), _jsx("button", { type: "button", "data-testid": "rag-tab-query-playground", className: tabClass(activeTab === "query-playground"), onClick: () => setActiveTab("query-playground"), children: "Query Playground" })] }), _jsxs("div", { className: "mt-4 rounded-xl border border-surface-200 p-4 text-sm text-ink-700 dark:border-slate-700 dark:text-slate-200", children: [activeTab === "collections" ? (_jsxs("div", { className: "space-y-3", children: [_jsx("p", { children: "Collections inventory exposes ownership, update recency, and index coverage counts." }), collectionsError ? _jsx("p", { className: "text-rose-500", children: collectionsError }) : null, collectionsLoading ? _jsx("p", { children: "Loading collections..." }) : null, !collectionsLoading && !collectionsError ? (collections.length === 0 ? (_jsxs("p", { "data-testid": "rag-collections-empty", children: ["No collections found.", _jsx("span", { className: "ml-1", "data-testid": "rag-empty-index-state", children: "Index content to populate records and chunks." })] })) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-xs", "data-testid": "rag-collections-table", children: [_jsx("thead", { className: "text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1", children: "Collection" }), _jsx("th", { className: "px-2 py-1", children: "Owner" }), _jsx("th", { className: "px-2 py-1", children: "Records" }), _jsx("th", { className: "px-2 py-1", children: "Chunks" }), _jsx("th", { className: "px-2 py-1", children: "Updated" })] }) }), _jsx("tbody", { children: collections.slice(0, 20).map((collection) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-700", children: [_jsx("td", { className: "px-2 py-1", children: collection.name }), _jsx("td", { className: "px-2 py-1", children: collection.owner ?? "-" }), _jsx("td", { className: "px-2 py-1", children: collection.recordCount }), _jsx("td", { className: "px-2 py-1", children: collection.chunkCount }), _jsx("td", { className: "px-2 py-1", children: collection.updatedAt })] }, collection.id))) })] }) }))) : null] })) : null, activeTab === "records" ? (_jsxs("div", { className: "space-y-3", children: [_jsx("p", { children: "Records view exposes provenance metadata, status, and extraction previews." }), recordsError ? _jsx("p", { className: "text-rose-500", children: recordsError }) : null, recordsLoading ? _jsx("p", { children: "Loading records..." }) : null, !recordsLoading && !recordsError ? (records.length === 0 ? (_jsx("p", { "data-testid": "rag-records-empty", children: "No records found." })) : (_jsxs("div", { className: "grid grid-cols-1 gap-3 lg:grid-cols-[1fr_minmax(0,360px)]", children: [_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-xs", "data-testid": "rag-records-table", children: [_jsx("thead", { className: "text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1", children: "Source" }), _jsx("th", { className: "px-2 py-1", children: "Collection" }), _jsx("th", { className: "px-2 py-1", children: "Status" }), _jsx("th", { className: "px-2 py-1", children: "Chunks" }), _jsx("th", { className: "px-2 py-1", children: "Action" })] }) }), _jsx("tbody", { children: records.slice(0, 20).map((record) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-700", children: [_jsx("td", { className: "px-2 py-1", children: record.sourceRef }), _jsx("td", { className: "px-2 py-1", children: record.collectionName }), _jsx("td", { className: "px-2 py-1", children: record.status }), _jsx("td", { className: "px-2 py-1", children: record.chunkCount }), _jsx("td", { className: "px-2 py-1", children: _jsx("button", { type: "button", "data-testid": `rag-record-open-${record.id}`, className: "rounded border border-surface-300 px-2 py-0.5 text-xs dark:border-slate-700", onClick: () => void loadRecordDetail(record.id), children: "Inspect" }) })] }, record.id))) })] }) }), _jsxs("div", { className: "rounded-lg border border-surface-200 p-3 dark:border-slate-700", "data-testid": "rag-record-detail", children: [_jsx("p", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Record Detail" }), recordDetailError ? _jsx("p", { className: "mt-2 text-rose-500", children: recordDetailError }) : null, recordDetailLoading ? _jsx("p", { className: "mt-2", children: "Loading detail..." }) : null, !recordDetailLoading && !selectedRecord ? _jsx("p", { className: "mt-2", children: "Select a record to inspect." }) : null, selectedRecord ? (_jsxs("div", { className: "mt-2 space-y-2 text-xs", children: [_jsxs("p", { children: [_jsx("span", { className: "font-semibold", children: "Source:" }), " ", selectedRecord.provenance.sourceRef] }), _jsxs("p", { children: [_jsx("span", { className: "font-semibold", children: "Version:" }), " ", selectedRecord.provenance.versionHash ?? "unknown"] }), _jsxs("p", { children: [_jsx("span", { className: "font-semibold", children: "Updated:" }), " ", selectedRecord.provenance.sourceUpdatedAt ?? "unknown"] }), _jsxs("p", { children: [_jsx("span", { className: "font-semibold", children: "Chunk Range:" }), " ", selectedRecord.chunks.firstChunkIndex ?? "-", " to ", selectedRecord.chunks.lastChunkIndex ?? "-"] }), _jsx("p", { "data-testid": "rag-record-extracted-preview", children: selectedRecord.extractedPreview || "-" }), _jsx("pre", { "data-testid": "rag-record-metadata-json", className: "overflow-x-auto rounded border border-surface-200 bg-surface-50 p-2 text-[11px] dark:border-slate-700 dark:bg-slate-900", children: JSON.stringify(selectedRecord.metadata ?? {}, null, 2) })] })) : null] })] }))) : null] })) : null, activeTab === "chunks" ? (_jsxs("div", { className: "space-y-3", children: [_jsx("p", { children: "Chunk inspector exposes offsets, source linkage, and embedding footprint." }), chunksError ? _jsx("p", { className: "text-rose-500", children: chunksError }) : null, chunksLoading ? _jsx("p", { children: "Loading chunks..." }) : null, !chunksLoading && !chunksError ? (chunks.length === 0 ? (_jsx("p", { "data-testid": "rag-chunks-empty", children: "No chunks found." })) : (_jsxs("div", { className: "grid grid-cols-1 gap-3 lg:grid-cols-[1fr_minmax(0,360px)]", children: [_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-xs", "data-testid": "rag-chunks-table", children: [_jsx("thead", { className: "text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1", children: "Chunk" }), _jsx("th", { className: "px-2 py-1", children: "Record" }), _jsx("th", { className: "px-2 py-1", children: "Offsets" }), _jsx("th", { className: "px-2 py-1", children: "Action" })] }) }), _jsx("tbody", { children: chunks.slice(0, 20).map((chunk) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-700", children: [_jsx("td", { className: "px-2 py-1", children: chunk.id }), _jsx("td", { className: "px-2 py-1", children: chunk.recordId }), _jsxs("td", { className: "px-2 py-1", children: [chunk.startOffset ?? "-", "..", chunk.endOffset ?? "-"] }), _jsx("td", { className: "px-2 py-1", children: _jsx("button", { type: "button", "data-testid": `rag-chunk-open-${chunk.id}`, className: "rounded border border-surface-300 px-2 py-0.5 text-xs dark:border-slate-700", onClick: () => void loadChunkDetail(chunk.id), children: "Inspect" }) })] }, chunk.id))) })] }) }), _jsxs("div", { className: "rounded-lg border border-surface-200 p-3 dark:border-slate-700", "data-testid": "rag-chunk-detail", children: [_jsx("p", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Chunk Detail" }), chunkDetailError ? _jsx("p", { className: "mt-2 text-rose-500", children: chunkDetailError }) : null, chunkDetailLoading ? _jsx("p", { className: "mt-2", children: "Loading detail..." }) : null, !chunkDetailLoading && !selectedChunk ? _jsx("p", { className: "mt-2", children: "Select a chunk to inspect." }) : null, selectedChunk ? (_jsxs("div", { className: "mt-2 space-y-2 text-xs", children: [_jsxs("p", { children: [_jsx("span", { className: "font-semibold", children: "Source:" }), " ", selectedChunk.provenance.sourceRef] }), _jsxs("p", { children: [_jsx("span", { className: "font-semibold", children: "Version:" }), " ", selectedChunk.provenance.versionHash ?? "unknown"] }), _jsxs("p", { children: [_jsx("span", { className: "font-semibold", children: "Embeddings:" }), " ", selectedChunk.embeddings.count] }), _jsx("p", { "data-testid": "rag-chunk-content-preview", children: selectedChunk.contentPreview }), _jsx("pre", { "data-testid": "rag-chunk-metadata-json", className: "overflow-x-auto rounded border border-surface-200 bg-surface-50 p-2 text-[11px] dark:border-slate-700 dark:bg-slate-900", children: JSON.stringify(selectedChunk.metadata ?? {}, null, 2) })] })) : null] })] }))) : null] })) : null, activeTab === "jobs" ? (_jsxs("div", { className: "space-y-3", children: [_jsx("p", { children: "Job lifecycle view exposes retries, dead-letter state, and machine-readable failures." }), jobs.some((job) => job.status === "failed" || job.status === "dead_letter") ? (_jsx("p", { className: "rounded-md border border-rose-300 bg-rose-50 px-2 py-1 text-rose-700", "data-testid": "rag-jobs-failure-alert", children: "Failed or dead-letter jobs detected. Use Retry Failed Job to requeue recoverable failures." })) : null, _jsxs("div", { className: "flex flex-wrap gap-2 text-xs", children: [_jsx("span", { className: "rounded-full border border-amber-300 bg-amber-50 px-2 py-1", "data-testid": "rag-job-status-pending", children: "pending" }), _jsx("span", { className: "rounded-full border border-rose-300 bg-rose-50 px-2 py-1", "data-testid": "rag-job-status-failed", children: "failed" }), _jsx("span", { className: "rounded-full border border-emerald-300 bg-emerald-50 px-2 py-1", "data-testid": "rag-job-status-succeeded", children: "succeeded" })] }), jobsError ? _jsx("p", { className: "text-rose-500", children: jobsError }) : null, jobsLoading ? _jsx("p", { children: "Loading jobs..." }) : null, !jobsLoading && !jobsError ? (jobs.length === 0 ? (_jsx("p", { children: "No jobs yet." })) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-xs", children: [_jsx("thead", { className: "text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1", children: "Job" }), _jsx("th", { className: "px-2 py-1", children: "Status" }), _jsx("th", { className: "px-2 py-1", children: "Attempts" }), _jsx("th", { className: "px-2 py-1", children: "Error" }), _jsx("th", { className: "px-2 py-1", children: "Updated" })] }) }), _jsx("tbody", { children: jobs.slice(0, 10).map((job) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-700", children: [_jsx("td", { className: "px-2 py-1", children: job.id }), _jsx("td", { className: "px-2 py-1", children: job.status }), _jsxs("td", { className: "px-2 py-1", children: [job.attempts, "/", job.maxAttempts] }), _jsx("td", { className: "px-2 py-1", children: job.errorCode ?? "-" }), _jsx("td", { className: "px-2 py-1", children: job.updatedAt })] }, job.id))) })] }) }))) : null] })) : null, activeTab === "query-playground"
                                        ? (_jsxs("div", { className: "space-y-3", children: [!canQuery?.can ? _jsx("p", { className: "text-rose-500", children: "Missing permission: rag:query" }) : null, _jsxs("div", { className: "grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto]", children: [_jsx("input", { "data-testid": "rag-query-input", value: queryInput, onChange: (event) => setQueryInput(event.target.value), placeholder: "Ask a retrieval question...", className: "rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { type: "button", "data-testid": "rag-query-submit", onClick: () => void runQuery(), disabled: queryLoading || !canQuery?.can, className: "rounded-lg border border-surface-300 px-3 py-2 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", children: queryLoading ? "Running..." : "Run Query" })] }), queryError ? _jsx("p", { className: "text-rose-500", children: queryError }) : null, queryResult ? (_jsxs("div", { "data-testid": "rag-query-result", className: "space-y-2 rounded-lg border border-surface-200 p-3 dark:border-slate-700", children: [_jsx("p", { className: "font-medium text-ink-900 dark:text-white", children: queryResult.answer }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["strategy=", queryResult.trace.retrievalStrategy, " candidates=", queryResult.trace.totalCandidates, " latencyMs=", queryResult.latencyMs] }), _jsx("button", { type: "button", "data-testid": "rag-query-export-trace", onClick: () => void exportQueryTrace(), disabled: queryTraceLoading || !canList?.can, className: "rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", children: queryTraceLoading ? "Exporting..." : "Export Trace" }), queryTraceError ? (_jsx("p", { className: "text-xs text-rose-500", "data-testid": "rag-query-trace-error", children: queryTraceError })) : null, queryTrace ? (_jsxs("div", { "data-testid": "rag-query-trace-export", className: "rounded-md border border-surface-200 p-2 text-xs dark:border-slate-700", children: [_jsxs("p", { children: ["traceId=", queryTrace.id, " correlationId=", queryTrace.correlationId ?? "-"] }), _jsxs("p", { children: ["topK=", queryTrace.topK, " retrievedRefs=", queryTrace.retrievedRefs.length, " createdAt=", queryTrace.createdAt] }), _jsx("pre", { className: "mt-1 overflow-x-auto whitespace-pre-wrap text-[11px]", children: JSON.stringify(queryTrace.trace, null, 2) })] })) : null, _jsx("div", { className: "space-y-2", children: queryResult.citations.map((citation) => (_jsxs("div", { "data-testid": "rag-query-citation", className: "rounded-md border border-surface-200 p-2 text-xs dark:border-slate-700", children: [_jsx("p", { className: "font-semibold", children: citation.sourceRef }), _jsxs("p", { children: ["score=", citation.score] }), _jsx("p", { children: citation.excerpt })] }, citation.chunkId))) })] })) : null] }))
                                        : null] })] })] })) : null] }));
    const renderSettings = () => (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "RAG Settings" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Configure provider, retrieval defaults, and retry/timeout controls for each environment profile." })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("h4", { className: "inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white", children: [_jsx(OverviewIcon, {}), "Providers"] }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Select embedding model, retrieval model, and vector database provider. Save is blocked until health checks pass." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("h4", { className: "inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white", children: [_jsx(InfoIcon, {}), "Retrieval Defaults"] }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Set default top-k, chunk size/overlap, and query timeout for stable retrieval behavior." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("h4", { className: "inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white", children: [_jsx(SettingsIcon, {}), "Reliability"] }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure retry limits and dead-letter policy for indexing operations routed through Queue Ops." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("h4", { className: "inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white", children: [_jsx(SettingsIcon, {}), "Access Controls"] }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Sensitive reindex/delete actions should be protected by policy and approval gates before execution." })] })] }), !canUpdate?.can ? (_jsx(SurfaceCard, { className: "p-5", children: _jsx("p", { className: "text-sm text-rose-500", children: "Missing permission: rag:update" }) })) : null, _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Runtime Configuration" }), _jsx("button", { type: "button", onClick: () => void loadSettings(), className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700", disabled: settingsLoading, children: settingsLoading ? "Refreshing..." : "Refresh" })] }), settingsError ? (_jsx("p", { className: "mt-3 text-sm text-rose-500", "data-testid": "rag-settings-error", children: settingsError })) : null, settingsWarnings.map((warning) => (_jsx("p", { className: "mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-800", "data-testid": "rag-settings-warning", children: warning }, warning))), settings ? (_jsxs("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsxs("label", { className: "text-xs", children: [_jsx("span", { className: "mb-1 block text-ink-600 dark:text-slate-300", children: "Vector DB Provider" }), _jsx("input", { "data-testid": "rag-settings-vector-db", className: "w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900", value: settings.vectorDbProvider, onChange: (event) => setSettings((previous) => previous ? { ...previous, vectorDbProvider: event.target.value } : previous) })] }), _jsxs("label", { className: "text-xs", children: [_jsx("span", { className: "mb-1 block text-ink-600 dark:text-slate-300", children: "Embedding Mode" }), _jsxs("select", { "data-testid": "rag-settings-embedding-mode", className: "w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900", value: settings.embeddingMode, onChange: (event) => setSettings((previous) => previous
                                            ? {
                                                ...previous,
                                                embeddingMode: event.target.value === "internal" ? "internal" : "external",
                                            }
                                            : previous), children: [_jsx("option", { value: "external", children: "external" }), _jsx("option", { value: "internal", children: "internal" })] })] }), _jsxs("label", { className: "text-xs", children: [_jsx("span", { className: "mb-1 block text-ink-600 dark:text-slate-300", children: "Embedding Provider" }), _jsx("input", { "data-testid": "rag-settings-embedding-provider", className: "w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900", value: settings.embeddingProvider, onChange: (event) => setSettings((previous) => previous ? { ...previous, embeddingProvider: event.target.value } : previous) })] }), _jsxs("label", { className: "text-xs", children: [_jsx("span", { className: "mb-1 block text-ink-600 dark:text-slate-300", children: "Embedding Model" }), _jsx("input", { "data-testid": "rag-settings-embedding-model", className: "w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900", value: settings.embeddingModel, onChange: (event) => setSettings((previous) => previous ? { ...previous, embeddingModel: event.target.value } : previous) })] }), _jsxs("label", { className: "text-xs", children: [_jsx("span", { className: "mb-1 block text-ink-600 dark:text-slate-300", children: "Retrieval Model" }), _jsx("input", { "data-testid": "rag-settings-retrieval-model", className: "w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900", value: settings.retrievalModel, onChange: (event) => setSettings((previous) => previous ? { ...previous, retrievalModel: event.target.value } : previous) })] }), _jsxs("label", { className: "text-xs", children: [_jsx("span", { className: "mb-1 block text-ink-600 dark:text-slate-300", children: "Top K" }), _jsx("input", { "data-testid": "rag-settings-top-k", type: "number", className: "w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900", value: settings.topK, onChange: (event) => setSettings((previous) => previous ? { ...previous, topK: Number(event.target.value) } : previous) })] }), _jsxs("div", { className: "rounded border border-surface-200 bg-surface-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900 md:col-span-2", children: [_jsx("p", { className: "font-semibold text-ink-800 dark:text-slate-100", children: "TopK Guidance" }), _jsxs("p", { className: "mt-1", children: ["recommended=", settingsRuntime?.topKGuidance?.recommendedRange ?? "3-8", " low-latency=", settingsRuntime?.topKGuidance?.lowLatencyRange ?? "1-3", " high-recall=", settingsRuntime?.topKGuidance?.highRecallRange ?? "8-20"] }), (settingsRuntime?.topKGuidance?.notes ?? []).slice(0, 3).map((note) => (_jsxs("p", { className: "mt-1 text-ink-600 dark:text-slate-300", children: ["- ", note] }, note)))] }), _jsxs("div", { className: "rounded border border-surface-200 bg-surface-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900 md:col-span-2", children: [_jsx("p", { className: "font-semibold text-ink-800 dark:text-slate-100", children: "Bootstrap Defaults (RAG_*)" }), _jsxs("p", { className: "mt-1", "data-testid": "rag-settings-bootstrap-defaults", children: ["vectorDb=", settingsRuntime?.bootstrapDefaults?.vectorDbProvider ?? "-", " embeddingMode=", settingsRuntime?.bootstrapDefaults?.embeddingMode ?? "-", " provider=", settingsRuntime?.bootstrapDefaults?.embeddingProvider ?? "-", " model=", settingsRuntime?.bootstrapDefaults?.embeddingModel ?? "-", " topK=", String(settingsRuntime?.bootstrapDefaults?.topK ?? "-")] })] })] })) : null, _jsx("div", { className: "mt-4", children: _jsx("button", { type: "button", "data-testid": "rag-settings-save", onClick: () => void saveSettings(), disabled: settingsSaving || !settings || !canUpdate?.can, className: "rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700", children: settingsSaving ? "Saving..." : "Save Settings" }) })] })] }));
    const renderInfo = () => (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "About RAG Knowledge" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "RAG Knowledge provides retrieval and indexing through a provider-agnostic contract so enterprise data sources can be ingested and inspected without vendor lock-in." })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Supported Integration Pattern" }), _jsxs("ul", { className: "mt-2 list-disc space-y-1 pl-5 text-sm text-ink-600 dark:text-slate-300", children: [_jsx("li", { children: "Integration Hub connector emits create/update/delete sync events." }), _jsx("li", { children: "RAG queues index/reindex jobs through Queue Ops controls." }), _jsx("li", { children: "Failures emit notification events for operator triage." }), _jsx("li", { children: "Sensitive operations can be gated by Policy + Approval workflows." })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Permission Keys" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "This plugin uses `rag:list`, `rag:query`, `rag:index`, and `rag:update` for route/API control." }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Current session capability: list=", String(canList?.can), " query=", String(canQuery?.can), " index=", String(canIndex?.can), "update=", String(canUpdate?.can)] })] })] }));
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "RAG Knowledge", subtitle: "Retrieval, indexing, and health visibility for enterprise knowledge operations." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "RAG Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "rag-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsxs("span", { className: "inline-flex items-center gap-2 font-semibold", children: [_jsx(OverviewIcon, {}), "Overview"] }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Collections, records, chunks, jobs, and query playground" })] }), _jsxs("button", { type: "button", "data-testid": "rag-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsxs("span", { className: "inline-flex items-center gap-2 font-semibold", children: [_jsx(SettingsIcon, {}), "Settings"] }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Provider/model setup and runtime controls" })] }), _jsxs("button", { type: "button", "data-testid": "rag-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsxs("span", { className: "inline-flex items-center gap-2 font-semibold", children: [_jsx(InfoIcon, {}), "App Info"] }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-4", children: [activeSection === "overview" ? renderOverview() : null, activeSection === "settings" ? renderSettings() : null, activeSection === "info" ? renderInfo() : null] })] })] }));
};
