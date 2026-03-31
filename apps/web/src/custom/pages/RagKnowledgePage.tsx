import { useCallback, useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";

type RagSection = "overview" | "settings" | "info";
type RagTab = "collections" | "records" | "chunks" | "jobs" | "query-playground";

type RagHealthResponse = {
  provider?: {
    embedding?: { ready?: boolean; status?: string };
    retrieval?: { ready?: boolean; status?: string };
  };
  vectorStore?: { ready?: boolean; status?: string };
  queue?: { ready?: boolean; pendingJobs?: number; failedJobs?: number };
  lastSuccessfulIndexAt?: string | null;
  checkedAt?: string;
};

type RagDeepHealthResponse = {
  provider?: {
    embedding?: { ready?: boolean; status?: string; reason?: string };
    retrieval?: { ready?: boolean; status?: string; reason?: string };
  };
  vectorStore?: {
    ready?: boolean;
    status?: string;
    reason?: string;
    provider?: string;
    probeUrl?: string | null;
    probeStatusCode?: number | null;
    probeLatencyMs?: number | null;
  };
  queue?: { ready?: boolean; pendingJobs?: number; failedJobs?: number };
  checkedAt?: string;
  lastSuccessfulIndexAt?: string | null;
};

type RagIndexJob = {
  id: string;
  status: "pending" | "running" | "succeeded" | "failed" | "dead_letter";
  attempts: number;
  maxAttempts: number;
  updatedAt: string;
  errorCode: string | null;
};

type RagQueryCitation = {
  chunkId: string;
  sourceRef: string;
  score: number;
  excerpt: string;
};

type RagQueryResponse = {
  answer: string;
  citations: RagQueryCitation[];
  trace: {
    retrievalStrategy: string;
    totalCandidates: number;
  };
  latencyMs: number;
  logId: string;
  correlationId?: string;
};

type RagQueryTraceExport = {
  id: string;
  query: string;
  topK: number;
  latencyMs: number | null;
  retrievedRefs: string[];
  trace: Record<string, unknown>;
  correlationId: string | null;
  createdAt: string;
};

const OverviewIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
    <path d="M4 4.75A1.75 1.75 0 0 1 5.75 3h4.5A1.75 1.75 0 0 1 12 4.75v4.5A1.75 1.75 0 0 1 10.25 11h-4.5A1.75 1.75 0 0 1 4 9.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 3h4.5A1.75 1.75 0 0 1 20 4.75v4.5A1.75 1.75 0 0 1 18.25 11h-4.5A1.75 1.75 0 0 1 12 9.25v-4.5Zm-8 10A1.75 1.75 0 0 1 5.75 13h4.5A1.75 1.75 0 0 1 12 14.75v4.5A1.75 1.75 0 0 1 10.25 21h-4.5A1.75 1.75 0 0 1 4 19.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 13h4.5A1.75 1.75 0 0 1 20 14.75v4.5A1.75 1.75 0 0 1 18.25 21h-4.5A1.75 1.75 0 0 1 12 19.25v-4.5Z" />
  </svg>
);

const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
    <path d="M9.92 3.25a1.75 1.75 0 0 1 2.16 0l.82.67a1 1 0 0 0 .91.2l1.01-.27a1.75 1.75 0 0 1 2.03 1.12l.37.98a1 1 0 0 0 .72.62l1.03.25a1.75 1.75 0 0 1 1.24 1.77l-.07 1.06a1 1 0 0 0 .37.85l.82.67a1.75 1.75 0 0 1 0 2.16l-.67.82a1 1 0 0 0-.2.91l.27 1.01a1.75 1.75 0 0 1-1.12 2.03l-.98.37a1 1 0 0 0-.62.72l-.25 1.03a1.75 1.75 0 0 1-1.77 1.24l-1.06-.07a1 1 0 0 0-.85.37l-.67.82a1.75 1.75 0 0 1-2.16 0l-.82-.67a1 1 0 0 0-.91-.2l-1.01.27a1.75 1.75 0 0 1-2.03-1.12l-.37-.98a1 1 0 0 0-.72-.62l-1.03-.25a1.75 1.75 0 0 1-1.24-1.77l.07-1.06a1 1 0 0 0-.37-.85l-.82-.67a1.75 1.75 0 0 1 0-2.16l.67-.82a1 1 0 0 0 .2-.91l-.27-1.01a1.75 1.75 0 0 1 1.12-2.03l.98-.37a1 1 0 0 0 .62-.72l.25-1.03a1.75 1.75 0 0 1 1.77-1.24l1.06.07a1 1 0 0 0 .85-.37l.67-.82ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
  </svg>
);

const InfoIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
    <path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm0 4a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm1 5.5a.75.75 0 0 0-1.5 0v5a.75.75 0 0 0 1.5 0v-5Z" />
  </svg>
);

type RagCollectionItem = {
  id: string;
  name: string;
  owner: string | null;
  recordCount: number;
  chunkCount: number;
  updatedAt: string;
};

type RagRecordItem = {
  id: string;
  collectionId: string;
  collectionName: string;
  sourceRef: string;
  sourceType: string;
  status: "pending" | "indexed" | "partial" | "failed";
  extractedPreview: string;
  chunkCount: number;
};

type RagRecordDetail = RagRecordItem & {
  provenance: {
    sourceRef: string;
    sourceType: string;
    versionHash: string | null;
    sourceUpdatedAt: string | null;
  };
  metadata: Record<string, unknown>;
  chunks: {
    total: number;
    firstChunkIndex: number | null;
    lastChunkIndex: number | null;
  };
};

type RagChunkItem = {
  id: string;
  recordId: string;
  collectionId: string;
  sourceRef: string;
  chunkIndex: number;
  startOffset: number | null;
  endOffset: number | null;
  contentPreview: string;
};

type RagChunkDetail = RagChunkItem & {
  content: string;
  provenance: {
    sourceRef: string;
    sourceType: string;
    versionHash: string | null;
  };
  metadata: Record<string, unknown>;
  embeddings: {
    count: number;
    providers: string[];
    models: string[];
  };
};

type RagSettings = {
  vectorDbProvider: string;
  embeddingMode: "external" | "internal";
  embeddingProvider: string;
  embeddingModel: string;
  retrievalModel: string;
  topK: number;
  chunkSize: number;
  chunkOverlap: number;
  timeoutMs: number;
  retryLimit: number;
  agenticModeEnabled: boolean;
  deterministicFallbackEnabled: boolean;
};

type RagSettingsRuntime = {
  envAgenticEnabled?: boolean;
  effectiveAgenticEnabled?: boolean;
  deterministicFallbackEnabled?: boolean;
  bootstrapDefaults?: Partial<RagSettings>;
  topKGuidance?: {
    recommendedRange?: string;
    lowLatencyRange?: string;
    highRecallRange?: string;
    notes?: string[];
  };
};

const resolveSection = (pathname: string): RagSection => {
  if (pathname.includes("/plugins/rag/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/rag/info")) {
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

const tabClass = (active: boolean): string =>
  [
    "rounded-lg border px-3 py-1.5 text-xs font-semibold",
    active
      ? "border-brand-500 bg-brand-500 text-white"
      : "border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200",
  ].join(" ");

export const RagKnowledgePage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = useMemo(() => resolveSection(location.pathname), [location.pathname]);
  const [activeTab, setActiveTab] = useState<RagTab>("collections");
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [healthError, setHealthError] = useState("");
  const [health, setHealth] = useState<RagHealthResponse | null>(null);
  const [deepHealth, setDeepHealth] = useState<RagDeepHealthResponse | null>(null);
  const [jobs, setJobs] = useState<RagIndexJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState("");
  const [collections, setCollections] = useState<RagCollectionItem[]>([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [collectionsError, setCollectionsError] = useState("");
  const [records, setRecords] = useState<RagRecordItem[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<RagRecordDetail | null>(null);
  const [recordDetailLoading, setRecordDetailLoading] = useState(false);
  const [recordDetailError, setRecordDetailError] = useState("");
  const [chunks, setChunks] = useState<RagChunkItem[]>([]);
  const [chunksLoading, setChunksLoading] = useState(false);
  const [chunksError, setChunksError] = useState("");
  const [selectedChunk, setSelectedChunk] = useState<RagChunkDetail | null>(null);
  const [chunkDetailLoading, setChunkDetailLoading] = useState(false);
  const [chunkDetailError, setChunkDetailError] = useState("");
  const [queryInput, setQueryInput] = useState("deployment policy");
  const [queryResult, setQueryResult] = useState<RagQueryResponse | null>(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState("");
  const [queryTrace, setQueryTrace] = useState<RagQueryTraceExport | null>(null);
  const [queryTraceLoading, setQueryTraceLoading] = useState(false);
  const [queryTraceError, setQueryTraceError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [indexing, setIndexing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [settings, setSettings] = useState<RagSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsWarnings, setSettingsWarnings] = useState<string[]>([]);
  const [settingsRuntime, setSettingsRuntime] = useState<RagSettingsRuntime | null>(null);

  const { data: canList } = useCan({ resource: "rag", action: "list" });
  const { data: canQuery } = useCan({ resource: "rag", action: "query" });
  const { data: canIndex } = useCan({ resource: "rag", action: "index" });
  const { data: canUpdate } = useCan({ resource: "rag", action: "update" });

  const goToSection = (section: RagSection) => {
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
      const healthJson = (await healthResponse.json()) as { data?: RagHealthResponse };
      setHealth(healthJson.data ?? null);
      if (deepHealthResponse.ok) {
        const deepHealthJson = (await deepHealthResponse.json()) as { data?: RagDeepHealthResponse };
        setDeepHealth(deepHealthJson.data ?? null);
      } else {
        setDeepHealth(null);
      }
    } catch (error) {
      setHealthError(error instanceof Error ? error.message : "Failed to load RAG health");
      setHealth(null);
      setDeepHealth(null);
    } finally {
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
      const json = (await response.json()) as { data?: RagIndexJob[] };
      setJobs(Array.isArray(json.data) ? json.data : []);
    } catch (error) {
      setJobsError(error instanceof Error ? error.message : "Failed to load RAG jobs");
      setJobs([]);
    } finally {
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
      const json = (await response.json()) as { data?: { items?: RagCollectionItem[] } };
      setCollections(Array.isArray(json.data?.items) ? json.data.items : []);
    } catch (error) {
      setCollectionsError(error instanceof Error ? error.message : "Failed to load RAG collections");
      setCollections([]);
    } finally {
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
      const json = (await response.json()) as { data?: { items?: RagRecordItem[] } };
      setRecords(Array.isArray(json.data?.items) ? json.data.items : []);
    } catch (error) {
      setRecordsError(error instanceof Error ? error.message : "Failed to load RAG records");
      setRecords([]);
    } finally {
      setRecordsLoading(false);
    }
  }, []);

  const loadRecordDetail = useCallback(async (id: string) => {
    setRecordDetailLoading(true);
    setRecordDetailError("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/rag/records/${encodeURIComponent(id)}`);
      if (!response.ok) {
        throw new Error(`Failed to load record detail (${response.status})`);
      }
      const json = (await response.json()) as { data?: RagRecordDetail };
      setSelectedRecord(json.data ?? null);
    } catch (error) {
      setRecordDetailError(error instanceof Error ? error.message : "Failed to load record detail");
      setSelectedRecord(null);
    } finally {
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
      const json = (await response.json()) as { data?: { items?: RagChunkItem[] } };
      setChunks(Array.isArray(json.data?.items) ? json.data.items : []);
    } catch (error) {
      setChunksError(error instanceof Error ? error.message : "Failed to load RAG chunks");
      setChunks([]);
    } finally {
      setChunksLoading(false);
    }
  }, []);

  const loadChunkDetail = useCallback(async (id: string) => {
    setChunkDetailLoading(true);
    setChunkDetailError("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/rag/chunks/${encodeURIComponent(id)}`);
      if (!response.ok) {
        throw new Error(`Failed to load chunk detail (${response.status})`);
      }
      const json = (await response.json()) as { data?: RagChunkDetail };
      setSelectedChunk(json.data ?? null);
    } catch (error) {
      setChunkDetailError(error instanceof Error ? error.message : "Failed to load chunk detail");
      setSelectedChunk(null);
    } finally {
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
      const json = (await response.json()) as { data?: RagQueryResponse };
      setQueryResult(json.data ?? null);
    } catch (error) {
      setQueryError(error instanceof Error ? error.message : "Failed to run query");
      setQueryResult(null);
    } finally {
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
      const response = await apiFetch(
        `${API_URL}/plugin/rag/query-logs/${encodeURIComponent(queryResult.logId)}/export`,
      );
      if (!response.ok) {
        throw new Error(`Trace export failed (${response.status})`);
      }
      const json = (await response.json()) as { data?: RagQueryTraceExport };
      setQueryTrace(json.data ?? null);
    } catch (error) {
      setQueryTraceError(error instanceof Error ? error.message : "Failed to export query trace");
      setQueryTrace(null);
    } finally {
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
      const json = (await response.json()) as { data?: { id?: string } };
      setActionMessage(`Index job submitted: ${json.data?.id ?? "unknown"}`);
      if (activeTab === "jobs" && canList?.can) {
        void loadJobs();
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Failed to submit index job");
    } finally {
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
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Failed to retry job");
    } finally {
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
      const json = (await response.json()) as { data?: { jobsTriggered?: number; assetsProcessed?: number } };
      setActionMessage(
        `Connector ingest complete: assets=${json.data?.assetsProcessed ?? 0}, jobs=${json.data?.jobsTriggered ?? 0}`,
      );
      if (canList?.can) {
        void loadCollections();
        void loadRecords();
        void loadJobs();
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Failed connector ingest");
    } finally {
      setIngesting(false);
    }
  };

  const loadSettings = useCallback(async () => {
    const normalizeSettings = (input?: Partial<RagSettings> | null): RagSettings | null => {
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
      const json = (await response.json()) as {
        data?: { settings?: Partial<RagSettings>; warnings?: string[]; runtime?: RagSettingsRuntime };
      };
      setSettings(normalizeSettings(json.data?.settings ?? null));
      setSettingsWarnings(Array.isArray(json.data?.warnings) ? json.data!.warnings! : []);
      setSettingsRuntime((json.data?.runtime as RagSettingsRuntime | undefined) ?? null);
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Failed to load settings");
      setSettings(null);
      setSettingsWarnings([]);
      setSettingsRuntime(null);
    } finally {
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
        const body = (await response.json().catch(() => ({}))) as { errors?: string[]; message?: string };
        throw new Error(
          Array.isArray(body.errors) && body.errors.length > 0
            ? body.errors.join("; ")
            : body.message || `Failed to save settings (${response.status})`,
        );
      }
      const json = (await response.json()) as {
        data?: { settings?: Partial<RagSettings>; warnings?: string[]; runtime?: RagSettingsRuntime };
      };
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
            agenticModeEnabled: Boolean(
              json.data?.settings?.agenticModeEnabled ?? previous?.agenticModeEnabled ?? false,
            ),
            deterministicFallbackEnabled: Boolean(
              json.data?.settings?.deterministicFallbackEnabled ?? previous?.deterministicFallbackEnabled ?? true,
            ),
          } as RagSettings;
          return normalized;
        });
      }
      setSettingsWarnings(Array.isArray(json.data?.warnings) ? json.data!.warnings! : []);
      setSettingsRuntime((json.data?.runtime as RagSettingsRuntime | undefined) ?? settingsRuntime);
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Failed to save settings");
    } finally {
      setSettingsSaving(false);
    }
  };

  useEffect(() => {
    if (activeSection !== "settings" || !canList?.can) {
      return;
    }
    void loadSettings();
  }, [activeSection, canList?.can, loadSettings]);

  const renderOverview = () => (
    <div className="space-y-4">
      {!canList?.can ? (
        <SurfaceCard className="p-6">
          <p className="text-sm text-rose-500">Missing permission: rag:list</p>
        </SurfaceCard>
      ) : null}

      {canList?.can ? (
        <>
          <div data-testid="rag-health-card">
            <SurfaceCard className="p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">RAG Health</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Provider readiness, vector connectivity, and queue backlog summary.
                </p>
              </div>
              <button
                type="button"
                className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                onClick={() => void loadHealth()}
                disabled={loadingHealth}
              >
                {loadingHealth ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {healthError ? (
              <p className="mt-3 text-sm text-rose-500" data-testid="rag-health-error">
                {healthError}
              </p>
            ) : null}

            {!healthError ? (
              <>
                {!health?.provider?.embedding?.ready || !health?.vectorStore?.ready ? (
                  <div
                    className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                    data-testid="rag-provider-warning"
                  >
                    Provider or vector store is not ready. Query and indexing may be degraded.
                  </div>
                ) : null}

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
                  <div className="rounded-xl border border-surface-200 p-3 dark:border-slate-700">
                    <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Embedding</p>
                    <p className="mt-1 text-sm font-semibold text-ink-900 dark:text-white">
                      {health?.provider?.embedding?.status ?? "unknown"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-surface-200 p-3 dark:border-slate-700">
                    <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Vector DB</p>
                    <p className="mt-1 text-sm font-semibold text-ink-900 dark:text-white">
                      {health?.vectorStore?.status ?? "unknown"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-surface-200 p-3 dark:border-slate-700">
                    <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Queue Backlog</p>
                    <p className="mt-1 text-sm font-semibold text-ink-900 dark:text-white">
                      {String(health?.queue?.pendingJobs ?? 0)} pending
                    </p>
                  </div>
                  <div className="rounded-xl border border-surface-200 p-3 dark:border-slate-700">
                    <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Failed Jobs</p>
                    <p className="mt-1 text-sm font-semibold text-ink-900 dark:text-white">
                      {String(health?.queue?.failedJobs ?? 0)} failed
                    </p>
                  </div>
                </div>
                {deepHealth ? (
                  <div data-testid="rag-health-deep-card" className="mt-3 rounded-lg border border-surface-200 p-3 text-xs dark:border-slate-700">
                    <p data-testid="rag-health-deep-embedding">
                      embedding={deepHealth.provider?.embedding?.status ?? "unknown"} reason={deepHealth.provider?.embedding?.reason ?? "unknown"}
                    </p>
                    <p data-testid="rag-health-deep-retrieval">
                      retrieval={deepHealth.provider?.retrieval?.status ?? "unknown"} reason={deepHealth.provider?.retrieval?.reason ?? "unknown"}
                    </p>
                    <p data-testid="rag-health-deep-vector">
                      vectorStore={deepHealth.vectorStore?.status ?? "unknown"} provider={deepHealth.vectorStore?.provider ?? "unknown"} reason={deepHealth.vectorStore?.reason ?? "unknown"}
                    </p>
                    <p data-testid="rag-health-deep-vector-probe">
                      probeUrl={deepHealth.vectorStore?.probeUrl ?? "-"} status={String(deepHealth.vectorStore?.probeStatusCode ?? "-")} latencyMs={String(deepHealth.vectorStore?.probeLatencyMs ?? "-")}
                    </p>
                  </div>
                ) : null}
              </>
            ) : null}
            </SurfaceCard>
          </div>

          <SurfaceCard className="p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">Actions</h4>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="rag-action-index"
                className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                onClick={() => void runIndex()}
                disabled={indexing || !canIndex?.can}
              >
                {indexing ? "Submitting..." : "Run Index Job"}
              </button>
              <button
                type="button"
                data-testid="rag-action-retry"
                className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                onClick={() => void retryFailedJob()}
                disabled={retrying || !canUpdate?.can || jobs.filter((job) => job.status === "failed").length === 0}
              >
                {retrying ? "Retrying..." : "Retry Failed Job"}
              </button>
              <button
                type="button"
                data-testid="rag-action-query"
                className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                onClick={() => setActiveTab("query-playground")}
                disabled={!canQuery?.can}
              >
                Open Query Playground
              </button>
              <button
                type="button"
                data-testid="rag-action-ingest-connector"
                className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                onClick={() => void ingestFromConnector()}
                disabled={ingesting || !canIndex?.can}
              >
                {ingesting ? "Syncing..." : "Ingest from Connector"}
              </button>
            </div>
            {actionError ? (
              <p className="mt-2 text-xs text-rose-500" data-testid="rag-action-error">
                {actionError}
              </p>
            ) : null}
            {actionMessage ? (
              <p className="mt-2 text-xs text-emerald-600" data-testid="rag-action-message">
                {actionMessage}
              </p>
            ) : null}
          </SurfaceCard>

          <SurfaceCard className="p-6">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="rag-tab-collections"
                className={tabClass(activeTab === "collections")}
                onClick={() => setActiveTab("collections")}
              >
                Collections
              </button>
              <button
                type="button"
                data-testid="rag-tab-records"
                className={tabClass(activeTab === "records")}
                onClick={() => setActiveTab("records")}
              >
                Records
              </button>
              <button
                type="button"
                data-testid="rag-tab-chunks"
                className={tabClass(activeTab === "chunks")}
                onClick={() => setActiveTab("chunks")}
              >
                Chunks
              </button>
              <button
                type="button"
                data-testid="rag-tab-jobs"
                className={tabClass(activeTab === "jobs")}
                onClick={() => setActiveTab("jobs")}
              >
                Jobs
              </button>
              <button
                type="button"
                data-testid="rag-tab-query-playground"
                className={tabClass(activeTab === "query-playground")}
                onClick={() => setActiveTab("query-playground")}
              >
                Query Playground
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-surface-200 p-4 text-sm text-ink-700 dark:border-slate-700 dark:text-slate-200">
              {activeTab === "collections" ? (
                <div className="space-y-3">
                  <p>Collections inventory exposes ownership, update recency, and index coverage counts.</p>
                  {collectionsError ? <p className="text-rose-500">{collectionsError}</p> : null}
                  {collectionsLoading ? <p>Loading collections...</p> : null}
                  {!collectionsLoading && !collectionsError ? (
                    collections.length === 0 ? (
                      <p data-testid="rag-collections-empty">
                        No collections found.
                        <span className="ml-1" data-testid="rag-empty-index-state">
                          Index content to populate records and chunks.
                        </span>
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-left text-xs" data-testid="rag-collections-table">
                          <thead className="text-ink-500 dark:text-slate-400">
                            <tr>
                              <th className="px-2 py-1">Collection</th>
                              <th className="px-2 py-1">Owner</th>
                              <th className="px-2 py-1">Records</th>
                              <th className="px-2 py-1">Chunks</th>
                              <th className="px-2 py-1">Updated</th>
                            </tr>
                          </thead>
                          <tbody>
                            {collections.slice(0, 20).map((collection) => (
                              <tr key={collection.id} className="border-t border-surface-200 dark:border-slate-700">
                                <td className="px-2 py-1">{collection.name}</td>
                                <td className="px-2 py-1">{collection.owner ?? "-"}</td>
                                <td className="px-2 py-1">{collection.recordCount}</td>
                                <td className="px-2 py-1">{collection.chunkCount}</td>
                                <td className="px-2 py-1">{collection.updatedAt}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : null}
                </div>
              ) : null}
              {activeTab === "records" ? (
                <div className="space-y-3">
                  <p>Records view exposes provenance metadata, status, and extraction previews.</p>
                  {recordsError ? <p className="text-rose-500">{recordsError}</p> : null}
                  {recordsLoading ? <p>Loading records...</p> : null}
                  {!recordsLoading && !recordsError ? (
                    records.length === 0 ? (
                      <p data-testid="rag-records-empty">No records found.</p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_minmax(0,360px)]">
                        <div className="overflow-x-auto">
                          <table className="min-w-full text-left text-xs" data-testid="rag-records-table">
                            <thead className="text-ink-500 dark:text-slate-400">
                              <tr>
                                <th className="px-2 py-1">Source</th>
                                <th className="px-2 py-1">Collection</th>
                                <th className="px-2 py-1">Status</th>
                                <th className="px-2 py-1">Chunks</th>
                                <th className="px-2 py-1">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {records.slice(0, 20).map((record) => (
                                <tr key={record.id} className="border-t border-surface-200 dark:border-slate-700">
                                  <td className="px-2 py-1">{record.sourceRef}</td>
                                  <td className="px-2 py-1">{record.collectionName}</td>
                                  <td className="px-2 py-1">{record.status}</td>
                                  <td className="px-2 py-1">{record.chunkCount}</td>
                                  <td className="px-2 py-1">
                                    <button
                                      type="button"
                                      data-testid={`rag-record-open-${record.id}`}
                                      className="rounded border border-surface-300 px-2 py-0.5 text-xs dark:border-slate-700"
                                      onClick={() => void loadRecordDetail(record.id)}
                                    >
                                      Inspect
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="rounded-lg border border-surface-200 p-3 dark:border-slate-700" data-testid="rag-record-detail">
                          <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Record Detail</p>
                          {recordDetailError ? <p className="mt-2 text-rose-500">{recordDetailError}</p> : null}
                          {recordDetailLoading ? <p className="mt-2">Loading detail...</p> : null}
                          {!recordDetailLoading && !selectedRecord ? <p className="mt-2">Select a record to inspect.</p> : null}
                          {selectedRecord ? (
                            <div className="mt-2 space-y-2 text-xs">
                              <p>
                                <span className="font-semibold">Source:</span> {selectedRecord.provenance.sourceRef}
                              </p>
                              <p>
                                <span className="font-semibold">Version:</span> {selectedRecord.provenance.versionHash ?? "unknown"}
                              </p>
                              <p>
                                <span className="font-semibold">Updated:</span> {selectedRecord.provenance.sourceUpdatedAt ?? "unknown"}
                              </p>
                              <p>
                                <span className="font-semibold">Chunk Range:</span>{" "}
                                {selectedRecord.chunks.firstChunkIndex ?? "-"} to {selectedRecord.chunks.lastChunkIndex ?? "-"}
                              </p>
                              <p data-testid="rag-record-extracted-preview">{selectedRecord.extractedPreview || "-"}</p>
                              <pre
                                data-testid="rag-record-metadata-json"
                                className="overflow-x-auto rounded border border-surface-200 bg-surface-50 p-2 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              >
                                {JSON.stringify(selectedRecord.metadata ?? {}, null, 2)}
                              </pre>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )
                  ) : null}
                </div>
              ) : null}
              {activeTab === "chunks" ? (
                <div className="space-y-3">
                  <p>Chunk inspector exposes offsets, source linkage, and embedding footprint.</p>
                  {chunksError ? <p className="text-rose-500">{chunksError}</p> : null}
                  {chunksLoading ? <p>Loading chunks...</p> : null}
                  {!chunksLoading && !chunksError ? (
                    chunks.length === 0 ? (
                      <p data-testid="rag-chunks-empty">No chunks found.</p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_minmax(0,360px)]">
                        <div className="overflow-x-auto">
                          <table className="min-w-full text-left text-xs" data-testid="rag-chunks-table">
                            <thead className="text-ink-500 dark:text-slate-400">
                              <tr>
                                <th className="px-2 py-1">Chunk</th>
                                <th className="px-2 py-1">Record</th>
                                <th className="px-2 py-1">Offsets</th>
                                <th className="px-2 py-1">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {chunks.slice(0, 20).map((chunk) => (
                                <tr key={chunk.id} className="border-t border-surface-200 dark:border-slate-700">
                                  <td className="px-2 py-1">{chunk.id}</td>
                                  <td className="px-2 py-1">{chunk.recordId}</td>
                                  <td className="px-2 py-1">
                                    {chunk.startOffset ?? "-"}..{chunk.endOffset ?? "-"}
                                  </td>
                                  <td className="px-2 py-1">
                                    <button
                                      type="button"
                                      data-testid={`rag-chunk-open-${chunk.id}`}
                                      className="rounded border border-surface-300 px-2 py-0.5 text-xs dark:border-slate-700"
                                      onClick={() => void loadChunkDetail(chunk.id)}
                                    >
                                      Inspect
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="rounded-lg border border-surface-200 p-3 dark:border-slate-700" data-testid="rag-chunk-detail">
                          <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Chunk Detail</p>
                          {chunkDetailError ? <p className="mt-2 text-rose-500">{chunkDetailError}</p> : null}
                          {chunkDetailLoading ? <p className="mt-2">Loading detail...</p> : null}
                          {!chunkDetailLoading && !selectedChunk ? <p className="mt-2">Select a chunk to inspect.</p> : null}
                          {selectedChunk ? (
                            <div className="mt-2 space-y-2 text-xs">
                              <p>
                                <span className="font-semibold">Source:</span> {selectedChunk.provenance.sourceRef}
                              </p>
                              <p>
                                <span className="font-semibold">Version:</span> {selectedChunk.provenance.versionHash ?? "unknown"}
                              </p>
                              <p>
                                <span className="font-semibold">Embeddings:</span> {selectedChunk.embeddings.count}
                              </p>
                              <p data-testid="rag-chunk-content-preview">{selectedChunk.contentPreview}</p>
                              <pre
                                data-testid="rag-chunk-metadata-json"
                                className="overflow-x-auto rounded border border-surface-200 bg-surface-50 p-2 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              >
                                {JSON.stringify(selectedChunk.metadata ?? {}, null, 2)}
                              </pre>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )
                  ) : null}
                </div>
              ) : null}
              {activeTab === "jobs" ? (
                <div className="space-y-3">
                  <p>Job lifecycle view exposes retries, dead-letter state, and machine-readable failures.</p>
                  {jobs.some((job) => job.status === "failed" || job.status === "dead_letter") ? (
                    <p
                      className="rounded-md border border-rose-300 bg-rose-50 px-2 py-1 text-rose-700"
                      data-testid="rag-jobs-failure-alert"
                    >
                      Failed or dead-letter jobs detected. Use Retry Failed Job to requeue recoverable failures.
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-1" data-testid="rag-job-status-pending">
                      pending
                    </span>
                    <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-1" data-testid="rag-job-status-failed">
                      failed
                    </span>
                    <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-1" data-testid="rag-job-status-succeeded">
                      succeeded
                    </span>
                  </div>
                  {jobsError ? <p className="text-rose-500">{jobsError}</p> : null}
                  {jobsLoading ? <p>Loading jobs...</p> : null}
                  {!jobsLoading && !jobsError ? (
                    jobs.length === 0 ? (
                      <p>No jobs yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-left text-xs">
                          <thead className="text-ink-500 dark:text-slate-400">
                            <tr>
                              <th className="px-2 py-1">Job</th>
                              <th className="px-2 py-1">Status</th>
                              <th className="px-2 py-1">Attempts</th>
                              <th className="px-2 py-1">Error</th>
                              <th className="px-2 py-1">Updated</th>
                            </tr>
                          </thead>
                          <tbody>
                            {jobs.slice(0, 10).map((job) => (
                              <tr key={job.id} className="border-t border-surface-200 dark:border-slate-700">
                                <td className="px-2 py-1">{job.id}</td>
                                <td className="px-2 py-1">{job.status}</td>
                                <td className="px-2 py-1">
                                  {job.attempts}/{job.maxAttempts}
                                </td>
                                <td className="px-2 py-1">{job.errorCode ?? "-"}</td>
                                <td className="px-2 py-1">{job.updatedAt}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : null}
                </div>
              ) : null}
              {activeTab === "query-playground"
                ? (
                  <div className="space-y-3">
                    {!canQuery?.can ? <p className="text-rose-500">Missing permission: rag:query</p> : null}
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto]">
                      <input
                        data-testid="rag-query-input"
                        value={queryInput}
                        onChange={(event) => setQueryInput(event.target.value)}
                        placeholder="Ask a retrieval question..."
                        className="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        data-testid="rag-query-submit"
                        onClick={() => void runQuery()}
                        disabled={queryLoading || !canQuery?.can}
                        className="rounded-lg border border-surface-300 px-3 py-2 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                      >
                        {queryLoading ? "Running..." : "Run Query"}
                      </button>
                    </div>
                    {queryError ? <p className="text-rose-500">{queryError}</p> : null}
                    {queryResult ? (
                      <div data-testid="rag-query-result" className="space-y-2 rounded-lg border border-surface-200 p-3 dark:border-slate-700">
                        <p className="font-medium text-ink-900 dark:text-white">{queryResult.answer}</p>
                        <p className="text-xs text-ink-500 dark:text-slate-400">
                          strategy={queryResult.trace.retrievalStrategy} candidates={queryResult.trace.totalCandidates} latencyMs={queryResult.latencyMs}
                        </p>
                        <button
                          type="button"
                          data-testid="rag-query-export-trace"
                          onClick={() => void exportQueryTrace()}
                          disabled={queryTraceLoading || !canList?.can}
                          className="rounded-lg border border-surface-300 px-2 py-1 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
                        >
                          {queryTraceLoading ? "Exporting..." : "Export Trace"}
                        </button>
                        {queryTraceError ? (
                          <p className="text-xs text-rose-500" data-testid="rag-query-trace-error">
                            {queryTraceError}
                          </p>
                        ) : null}
                        {queryTrace ? (
                          <div
                            data-testid="rag-query-trace-export"
                            className="rounded-md border border-surface-200 p-2 text-xs dark:border-slate-700"
                          >
                            <p>
                              traceId={queryTrace.id} correlationId={queryTrace.correlationId ?? "-"}
                            </p>
                            <p>
                              topK={queryTrace.topK} retrievedRefs={queryTrace.retrievedRefs.length} createdAt={queryTrace.createdAt}
                            </p>
                            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-[11px]">
                              {JSON.stringify(queryTrace.trace, null, 2)}
                            </pre>
                          </div>
                        ) : null}
                        <div className="space-y-2">
                          {queryResult.citations.map((citation) => (
                            <div key={citation.chunkId} data-testid="rag-query-citation" className="rounded-md border border-surface-200 p-2 text-xs dark:border-slate-700">
                              <p className="font-semibold">{citation.sourceRef}</p>
                              <p>score={citation.score}</p>
                              <p>{citation.excerpt}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )
                : null}
            </div>
          </SurfaceCard>
        </>
      ) : null}
    </div>
  );

  const renderSettings = () => (
    <div className="space-y-4">
      <SurfaceCard className="p-6">
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">RAG Settings</h3>
        <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
          Configure provider, retrieval defaults, and retry/timeout controls for each environment profile.
        </p>
      </SurfaceCard>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SurfaceCard className="p-5">
          <h4 className="inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white">
            <OverviewIcon />
            Providers
          </h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Select embedding model, retrieval model, and vector database provider. Save is blocked until health checks pass.
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-5">
          <h4 className="inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white">
            <InfoIcon />
            Retrieval Defaults
          </h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Set default top-k, chunk size/overlap, and query timeout for stable retrieval behavior.
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-5">
          <h4 className="inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white">
            <SettingsIcon />
            Reliability
          </h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Configure retry limits and dead-letter policy for indexing operations routed through Queue Ops.
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-5">
          <h4 className="inline-flex items-center gap-2 font-semibold text-ink-900 dark:text-white">
            <SettingsIcon />
            Access Controls
          </h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Sensitive reindex/delete actions should be protected by policy and approval gates before execution.
          </p>
        </SurfaceCard>
      </div>

      {!canUpdate?.can ? (
        <SurfaceCard className="p-5">
          <p className="text-sm text-rose-500">Missing permission: rag:update</p>
        </SurfaceCard>
      ) : null}

      <SurfaceCard className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h4 className="font-semibold text-ink-900 dark:text-white">Runtime Configuration</h4>
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
            disabled={settingsLoading}
          >
            {settingsLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {settingsError ? (
          <p className="mt-3 text-sm text-rose-500" data-testid="rag-settings-error">
            {settingsError}
          </p>
        ) : null}
        {settingsWarnings.map((warning) => (
          <p
            key={warning}
            className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-800"
            data-testid="rag-settings-warning"
          >
            {warning}
          </p>
        ))}

        {settings ? (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="text-xs">
              <span className="mb-1 block text-ink-600 dark:text-slate-300">Vector DB Provider</span>
              <input
                data-testid="rag-settings-vector-db"
                className="w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                value={settings.vectorDbProvider}
                onChange={(event) =>
                  setSettings((previous) =>
                    previous ? { ...previous, vectorDbProvider: event.target.value } : previous,
                  )
                }
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block text-ink-600 dark:text-slate-300">Embedding Mode</span>
              <select
                data-testid="rag-settings-embedding-mode"
                className="w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                value={settings.embeddingMode}
                onChange={(event) =>
                  setSettings((previous) =>
                    previous
                      ? {
                          ...previous,
                          embeddingMode: event.target.value === "internal" ? "internal" : "external",
                        }
                      : previous,
                  )
                }
              >
                <option value="external">external</option>
                <option value="internal">internal</option>
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block text-ink-600 dark:text-slate-300">Embedding Provider</span>
              <input
                data-testid="rag-settings-embedding-provider"
                className="w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                value={settings.embeddingProvider}
                onChange={(event) =>
                  setSettings((previous) =>
                    previous ? { ...previous, embeddingProvider: event.target.value } : previous,
                  )
                }
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block text-ink-600 dark:text-slate-300">Embedding Model</span>
              <input
                data-testid="rag-settings-embedding-model"
                className="w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                value={settings.embeddingModel}
                onChange={(event) =>
                  setSettings((previous) =>
                    previous ? { ...previous, embeddingModel: event.target.value } : previous,
                  )
                }
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block text-ink-600 dark:text-slate-300">Retrieval Model</span>
              <input
                data-testid="rag-settings-retrieval-model"
                className="w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                value={settings.retrievalModel}
                onChange={(event) =>
                  setSettings((previous) =>
                    previous ? { ...previous, retrievalModel: event.target.value } : previous,
                  )
                }
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block text-ink-600 dark:text-slate-300">Top K</span>
              <input
                data-testid="rag-settings-top-k"
                type="number"
                className="w-full rounded border border-surface-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                value={settings.topK}
                onChange={(event) =>
                  setSettings((previous) =>
                    previous ? { ...previous, topK: Number(event.target.value) } : previous,
                  )
                }
              />
            </label>
            <div className="rounded border border-surface-200 bg-surface-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900 md:col-span-2">
              <p className="font-semibold text-ink-800 dark:text-slate-100">TopK Guidance</p>
              <p className="mt-1">
                recommended={settingsRuntime?.topKGuidance?.recommendedRange ?? "3-8"} low-latency=
                {settingsRuntime?.topKGuidance?.lowLatencyRange ?? "1-3"} high-recall=
                {settingsRuntime?.topKGuidance?.highRecallRange ?? "8-20"}
              </p>
              {(settingsRuntime?.topKGuidance?.notes ?? []).slice(0, 3).map((note) => (
                <p key={note} className="mt-1 text-ink-600 dark:text-slate-300">
                  - {note}
                </p>
              ))}
            </div>
            <div className="rounded border border-surface-200 bg-surface-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900 md:col-span-2">
              <p className="font-semibold text-ink-800 dark:text-slate-100">Bootstrap Defaults (RAG_*)</p>
              <p className="mt-1" data-testid="rag-settings-bootstrap-defaults">
                vectorDb={settingsRuntime?.bootstrapDefaults?.vectorDbProvider ?? "-"} embeddingMode=
                {settingsRuntime?.bootstrapDefaults?.embeddingMode ?? "-"} provider=
                {settingsRuntime?.bootstrapDefaults?.embeddingProvider ?? "-"} model=
                {settingsRuntime?.bootstrapDefaults?.embeddingModel ?? "-"} topK=
                {String(settingsRuntime?.bootstrapDefaults?.topK ?? "-")}
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-4">
          <button
            type="button"
            data-testid="rag-settings-save"
            onClick={() => void saveSettings()}
            disabled={settingsSaving || !settings || !canUpdate?.can}
            className="rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 dark:border-slate-700"
          >
            {settingsSaving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </SurfaceCard>
    </div>
  );

  const renderInfo = () => (
    <div className="space-y-4">
      <SurfaceCard className="p-6">
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">About RAG Knowledge</h3>
        <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
          RAG Knowledge provides retrieval and indexing through a provider-agnostic contract so enterprise data sources can
          be ingested and inspected without vendor lock-in.
        </p>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h4 className="font-semibold text-ink-900 dark:text-white">Supported Integration Pattern</h4>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-600 dark:text-slate-300">
          <li>Integration Hub connector emits create/update/delete sync events.</li>
          <li>RAG queues index/reindex jobs through Queue Ops controls.</li>
          <li>Failures emit notification events for operator triage.</li>
          <li>Sensitive operations can be gated by Policy + Approval workflows.</li>
        </ul>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h4 className="font-semibold text-ink-900 dark:text-white">Permission Keys</h4>
        <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
          This plugin uses `rag:list`, `rag:query`, `rag:index`, and `rag:update` for route/API control.
        </p>
        <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
          Current session capability: list={String(canList?.can)} query={String(canQuery?.can)} index={String(canIndex?.can)}
          update={String(canUpdate?.can)}
        </p>
      </SurfaceCard>
    </div>
  );

  return (
    <div className="space-y-8">
      <SectionHeader
        title="RAG Knowledge"
        subtitle="Retrieval, indexing, and health visibility for enterprise knowledge operations."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">RAG Menu</h3>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              data-testid="rag-nav-overview"
              onClick={() => goToSection("overview")}
              className={sectionClass(activeSection === "overview")}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <OverviewIcon />
                Overview
              </span>
              <span className="mt-1 block text-xs opacity-80">Collections, records, chunks, jobs, and query playground</span>
            </button>
            <button
              type="button"
              data-testid="rag-nav-settings"
              onClick={() => goToSection("settings")}
              className={sectionClass(activeSection === "settings")}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <SettingsIcon />
                Settings
              </span>
              <span className="mt-1 block text-xs opacity-80">Provider/model setup and runtime controls</span>
            </button>
            <button
              type="button"
              data-testid="rag-nav-info"
              onClick={() => goToSection("info")}
              className={sectionClass(activeSection === "info")}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <InfoIcon />
                App Info
              </span>
              <span className="mt-1 block text-xs opacity-80">Purpose, integrations, and usage examples</span>
            </button>
          </div>
        </SurfaceCard>

        <div className="space-y-4">
          {activeSection === "overview" ? renderOverview() : null}
          {activeSection === "settings" ? renderSettings() : null}
          {activeSection === "info" ? renderInfo() : null}
        </div>
      </div>
    </div>
  );
};
