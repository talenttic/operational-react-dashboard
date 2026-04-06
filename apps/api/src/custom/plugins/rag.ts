import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type RagHealthSummary = {
  providerReady: boolean;
  providerStatus: "ready" | "degraded";
  vectorStoreReady: boolean;
  vectorStoreStatus: "ready" | "disabled" | "unconfigured" | "degraded";
  queueReady: boolean;
  failedJobs: number;
  pendingJobs: number;
  lastSuccessfulIndexAt: string | null;
};

type RagVectorProbeResult = {
  ready: boolean;
  status: "ready" | "disabled" | "unconfigured" | "degraded";
  reason: string;
  probeUrl: string | null;
  probeStatusCode: number | null;
  probeLatencyMs: number | null;
};

type RagIndexJobState = "pending" | "running" | "succeeded" | "failed" | "dead_letter";

type RagIndexJobRecord = {
  id: string;
  collectionId: string | null;
  queueJobId: string | null;
  status: RagIndexJobState;
  attempts: number;
  maxAttempts: number;
  errorCode: string | null;
  errorDetail: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  idempotencyKey: string | null;
  correlationId: string | null;
};

type RagCitation = {
  chunkId: string;
  recordId: string;
  collectionId: string;
  sourceRef: string;
  score: number;
  excerpt: string;
};

type RagQueryResult = {
  query: string;
  topK: number;
  answer: string;
  citations: RagCitation[];
  trace: {
    retrievalStrategy: "keyword_like";
    filters: {
      collectionId: string | null;
    };
    totalCandidates: number;
  };
  latencyMs: number;
  logId: string;
  correlationId: string;
};

type RagPagination = {
  page: number;
  limit: number;
  total: number;
  pages: number;
};

type RagCollectionSummary = {
  id: string;
  name: string;
  description: string | null;
  owner: string | null;
  recordCount: number;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
  lastIndexedAt: string | null;
};

type RagRecordSummary = {
  id: string;
  collectionId: string;
  collectionName: string;
  sourceRef: string;
  sourceType: string;
  status: "pending" | "indexed" | "partial" | "failed";
  metadata: Record<string, unknown>;
  provenance: {
    sourceRef: string;
    sourceType: string;
    versionHash: string | null;
    sourceUpdatedAt: string | null;
  };
  extractedPreview: string;
  chunkCount: number;
  errorCode: string | null;
  errorDetail: string | null;
  createdAt: string;
  updatedAt: string;
};

type RagRecordDetail = RagRecordSummary & {
  chunks: {
    total: number;
    firstChunkIndex: number | null;
    lastChunkIndex: number | null;
  };
};

type RagChunkSummary = {
  id: string;
  recordId: string;
  collectionId: string;
  collectionName: string;
  sourceRef: string;
  chunkIndex: number;
  startOffset: number | null;
  endOffset: number | null;
  contentPreview: string;
  metadata: Record<string, unknown>;
  provenance: {
    sourceRef: string;
    sourceType: string;
    versionHash: string | null;
  };
  createdAt: string;
};

type RagChunkDetail = RagChunkSummary & {
  content: string;
  embeddings: {
    count: number;
    providers: string[];
    models: string[];
  };
};

type RagAssetClass = "text" | "pdf" | "image" | "video" | "layout_package" | "audio" | "unknown";

type ConnectorProvider = "trello" | "rag" | "indesign" | "canto";
type ConnectorSyncEventType = "create" | "update" | "delete";

type RagConnectorSummary = {
  id: string;
  name: string;
  provider: ConnectorProvider;
  status: "connected" | "degraded" | "disconnected";
  category: "cloud_drive" | "dam";
  capabilities: {
    listAssets: true;
    fetchMetadata: true;
    fetchContent: true;
    emitSyncEvents: true;
  };
};

type RagPolicyOutcome = "allow" | "warn" | "deny" | "require_approval";

type RagRuntimeSettings = {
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
  updatedAt: string;
  updatedBy: string;
};

type ConnectorAsset = {
  assetId: string;
  name: string;
  updatedAt: string;
  eventType: ConnectorSyncEventType;
};

type ConnectorMetadata = {
  assetId: string;
  sourceRef: string;
  versionHash: string;
  sourceUpdatedAt: string;
  mimeType: string;
  title: string;
};

type ConnectorContent = {
  text: string;
};

type ConnectorSyncEvent = {
  id: string;
  connectorId: string;
  provider: ConnectorProvider;
  eventType: ConnectorSyncEventType;
  assetId: string;
  recordId: string | null;
  versionHash: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
};

type RagConnectorAdapter = {
  category: "cloud_drive" | "dam";
  listAssets: (input: {
    updatedSince: string | null;
    limit: number;
    query: string | null;
    eventType: ConnectorSyncEventType;
    assetId: string | null;
  }) => ConnectorAsset[];
  fetchMetadata: (asset: ConnectorAsset) => ConnectorMetadata;
  fetchContent: (asset: ConnectorAsset) => ConnectorContent;
  emitSyncEvents: (assets: ConnectorAsset[]) => Array<{ asset: ConnectorAsset; eventType: ConnectorSyncEventType }>;
};

type RagProviderErrorCode =
  | "provider_unconfigured"
  | "vector_store_disabled"
  | "vector_store_unconfigured"
  | "embedding_provider_unconfigured"
  | "embedding_failed"
  | "vector_upsert_failed"
  | "vector_search_failed"
  | "vector_delete_failed"
  | "provider_health_failed";

type RagProviderChunk = {
  chunkId: string;
  recordId: string;
  collectionId: string;
  sourceRef: string;
  content: string;
  metadata: Record<string, unknown>;
};

type RagProviderSearchHit = {
  chunkId: string;
  recordId: string;
  collectionId: string;
  sourceRef: string;
  content: string;
  score: number;
};

type RagProviderAdapter = {
  embed: (content: string, metadata: Record<string, unknown>) => { vectorRef: string; dimensions: number };
  upsert: (chunks: RagProviderChunk[]) => { upserted: number };
  search: (query: string, topK: number, filters: { collectionId: string | null }) => RagProviderSearchHit[];
  delete: (scope: { recordId?: string; collectionId?: string }) => { deleted: number };
  health: () => { ready: boolean; status: "ready" | "disabled" | "unconfigured" | "degraded"; reason: string };
};

type RagEmbeddingTestInput = {
  id: string;
  sourceRef: string;
  sourceType: string;
  mimeType: string;
  assetClass: RagAssetClass | null;
  title: string | null;
  contentHint: string | null;
};

class RagProviderError extends Error {
  readonly code: RagProviderErrorCode;

  readonly status: number;

  constructor(code: RagProviderErrorCode, message: string, status = 503) {
    super(message);
    this.name = "RagProviderError";
    this.code = code;
    this.status = status;
  }
}

const isoNow = () => new Date().toISOString();

const envText = (name: string): string | null => {
  const value = process.env[name];
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

const envInt = (name: string, fallback: number, min: number, max: number): number => {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(Math.max(Math.floor(raw), min), max);
};

const getRagEnvBootstrapDefaults = () => {
  const embeddingModeRaw = (envText("RAG_EMBEDDING_MODE") ?? "external").toLowerCase();
  return {
    vectorDbProvider: envText("RAG_VECTOR_DB_PROVIDER") ?? "sqlite_local",
    embeddingMode: embeddingModeRaw === "internal" ? "internal" : "external",
    embeddingProvider: envText("RAG_EMBEDDING_PROVIDER") ?? "openai",
    embeddingModel: envText("RAG_EMBEDDING_MODEL") ?? "mock-embedding-v1",
    retrievalModel: envText("RAG_RETRIEVAL_MODEL") ?? "mock-retrieval-v1",
    topK: envInt("RAG_TOP_K", 5, 1, 50),
    chunkSize: envInt("RAG_CHUNK_SIZE", 800, 100, 8000),
    chunkOverlap: envInt("RAG_CHUNK_OVERLAP", 120, 0, 2000),
    timeoutMs: envInt("RAG_TIMEOUT_MS", 15000, 1000, 120000),
    retryLimit: envInt("RAG_RETRY_LIMIT", 3, 0, 10),
  };
};

const normalizeEventType = (value: unknown): ConnectorSyncEventType => {
  const raw = String(value ?? "").toLowerCase().trim();
  if (raw === "create" || raw === "delete") {
    return raw;
  }
  return "update";
};

const parseAssetClass = (value: unknown): RagAssetClass | null => {
  const assetClassRaw = typeof value === "string" ? value.trim().toLowerCase() : "";
  return assetClassRaw === "text" ||
    assetClassRaw === "pdf" ||
    assetClassRaw === "image" ||
    assetClassRaw === "video" ||
    assetClassRaw === "layout_package" ||
    assetClassRaw === "audio" ||
    assetClassRaw === "unknown"
    ? assetClassRaw
    : null;
};

const hashFrom = (...parts: string[]): string => {
  const value = parts.join("|");
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return `v_${(hash >>> 0).toString(16)}`;
};

const deriveAssetClass = (input: { mimeType: string; sourceRef: string }): RagAssetClass => {
  const mime = input.mimeType.toLowerCase();
  const sourceRef = input.sourceRef.toLowerCase();
  if (mime.startsWith("text/")) {
    return "text";
  }
  if (mime === "application/pdf") {
    return "pdf";
  }
  if (mime.startsWith("image/")) {
    return "image";
  }
  if (mime.startsWith("video/")) {
    return "video";
  }
  if (mime.startsWith("audio/")) {
    return "audio";
  }
  if (
    mime.includes("indesign") ||
    mime.includes("idml") ||
    sourceRef.endsWith(".indd") ||
    sourceRef.endsWith(".idml") ||
    sourceRef.endsWith(".zip")
  ) {
    return "layout_package";
  }
  return "unknown";
};

const buildMultimodalArtifacts = (input: {
  assetClass: RagAssetClass;
  title: string;
  sourceRef: string;
  contentHint: string;
}): {
  extractedText: string;
  artifacts: Record<string, unknown>;
} => {
  const baseText = input.contentHint || `${input.title} (${input.sourceRef})`;
  if (input.assetClass === "image") {
    return {
      extractedText: `OCR: ${baseText}. Caption: Marketing image artifact for retrieval.`,
      artifacts: {
        ocrText: `OCR text for ${input.sourceRef}`,
        caption: `Caption for ${input.title}`,
      },
    };
  }
  if (input.assetClass === "video") {
    return {
      extractedText: `Transcript summary: ${baseText}.`,
      artifacts: {
        transcript: `Transcript for ${input.sourceRef}`,
        frameCaptions: [
          { frame: 1, caption: "Opening frame caption" },
          { frame: 2, caption: "Product frame caption" },
        ],
        timeRanges: [
          { startMs: 0, endMs: 3000, label: "intro" },
          { startMs: 3000, endMs: 9000, label: "content" },
        ],
      },
    };
  }
  if (input.assetClass === "layout_package") {
    return {
      extractedText: `Layout package extraction: ${baseText}.`,
      artifacts: {
        textFrames: [
          { id: "frame_1", text: "Hero headline" },
          { id: "frame_2", text: "Body copy and CTA" },
        ],
        parseDiagnostics: {
          parser: "layout_package_parser_v1",
          warnings: ["linked_asset_missing"],
        },
        unsupportedComponents: ["interactive_embed"],
      },
    };
  }
  return {
    extractedText: baseText,
    artifacts: {},
  };
};

const connectorAdapters: Record<"canto" | "indesign", RagConnectorAdapter> = {
  canto: {
    category: "cloud_drive",
    listAssets: (input) => {
      const now = isoNow();
      const assets: ConnectorAsset[] = [
        {
          assetId: input.assetId?.trim() || "canto_asset_brand_guidelines",
          name: "Brand Guidelines",
          updatedAt: now,
          eventType: input.eventType,
        },
      ];
      const filtered = input.query
        ? assets.filter((asset) => asset.name.toLowerCase().includes(input.query!.toLowerCase()))
        : assets;
      return filtered.slice(0, input.limit);
    },
    fetchMetadata: (asset) => ({
      assetId: asset.assetId,
      sourceRef: `canto:${asset.assetId}`,
      versionHash: hashFrom("canto", asset.assetId, asset.updatedAt),
      sourceUpdatedAt: asset.updatedAt,
      mimeType: "application/pdf",
      title: asset.name,
    }),
    fetchContent: (asset) => ({
      text: `Canto asset ${asset.name} (${asset.assetId}) synced for retrieval.`,
    }),
    emitSyncEvents: (assets) => assets.map((asset) => ({ asset, eventType: asset.eventType })),
  },
  indesign: {
    category: "dam",
    listAssets: (input) => {
      const now = isoNow();
      const assets: ConnectorAsset[] = [
        {
          assetId: input.assetId?.trim() || "indesign_asset_campaign_layout",
          name: "Campaign Layout",
          updatedAt: now,
          eventType: input.eventType,
        },
      ];
      const filtered = input.query
        ? assets.filter((asset) => asset.name.toLowerCase().includes(input.query!.toLowerCase()))
        : assets;
      return filtered.slice(0, input.limit);
    },
    fetchMetadata: (asset) => ({
      assetId: asset.assetId,
      sourceRef: `indesign:${asset.assetId}`,
      versionHash: hashFrom("indesign", asset.assetId, asset.updatedAt),
      sourceUpdatedAt: asset.updatedAt,
      mimeType: "application/vnd.adobe.indesign-idml-package",
      title: asset.name,
    }),
    fetchContent: (asset) => ({
      text: `InDesign package ${asset.name} (${asset.assetId}) extracted and normalized.`,
    }),
    emitSyncEvents: (assets) => assets.map((asset) => ({ asset, eventType: asset.eventType })),
  },
};

class RagStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rag_collections (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        owner TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rag_records (
        id TEXT PRIMARY KEY,
        collection_id TEXT NOT NULL,
        source_ref TEXT NOT NULL,
        source_type TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'indexed', 'partial', 'failed')),
        metadata_json TEXT NOT NULL,
        error_code TEXT,
        error_detail TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (collection_id) REFERENCES rag_collections(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS rag_chunks (
        id TEXT PRIMARY KEY,
        record_id TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        content TEXT NOT NULL,
        metadata_json TEXT NOT NULL,
        start_offset INTEGER,
        end_offset INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (record_id) REFERENCES rag_records(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS rag_embeddings (
        id TEXT PRIMARY KEY,
        chunk_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        vector_ref TEXT,
        dimensions INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (chunk_id) REFERENCES rag_chunks(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS rag_index_jobs (
        id TEXT PRIMARY KEY,
        collection_id TEXT,
        status TEXT NOT NULL CHECK(status IN ('pending', 'running', 'succeeded', 'failed', 'dead_letter')),
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        error_code TEXT,
        error_detail TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        FOREIGN KEY (collection_id) REFERENCES rag_collections(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS rag_query_logs (
        id TEXT PRIMARY KEY,
        query_text TEXT NOT NULL,
        top_k INTEGER NOT NULL,
        latency_ms INTEGER,
        cost_usd REAL,
        retrieved_refs_json TEXT NOT NULL,
        trace_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        correlation_id TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_rag_records_collection ON rag_records(collection_id, status);
      CREATE INDEX IF NOT EXISTS idx_rag_chunks_record ON rag_chunks(record_id, chunk_index);
      CREATE INDEX IF NOT EXISTS idx_rag_embeddings_chunk ON rag_embeddings(chunk_id);
      CREATE INDEX IF NOT EXISTS idx_rag_index_jobs_status ON rag_index_jobs(status, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_rag_query_logs_created ON rag_query_logs(created_at DESC);
    `);

    // Keep schema backward-compatible when the table already exists from previous runs.
    const columns = this.db
      .prepare("PRAGMA table_info(rag_index_jobs)")
      .all() as Array<{ name: string }>;
    const columnSet = new Set(columns.map((column) => column.name));
    if (!columnSet.has("idempotency_key")) {
      this.db.exec(`ALTER TABLE rag_index_jobs ADD COLUMN idempotency_key TEXT;`);
    }
    if (!columnSet.has("queue_job_id")) {
      this.db.exec(`ALTER TABLE rag_index_jobs ADD COLUMN queue_job_id TEXT;`);
    }
    if (!columnSet.has("correlation_id")) {
      this.db.exec(`ALTER TABLE rag_index_jobs ADD COLUMN correlation_id TEXT;`);
    }
    const queryLogColumns = this.db
      .prepare("PRAGMA table_info(rag_query_logs)")
      .all() as Array<{ name: string }>;
    const queryLogSet = new Set(queryLogColumns.map((column) => column.name));
    if (!queryLogSet.has("correlation_id")) {
      this.db.exec(`ALTER TABLE rag_query_logs ADD COLUMN correlation_id TEXT;`);
    }
    this.db.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_rag_index_jobs_idempotency ON rag_index_jobs(idempotency_key) WHERE idempotency_key IS NOT NULL;",
    );

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_queue_jobs (
        id TEXT PRIMARY KEY,
        queue_name TEXT NOT NULL,
        workflow_id TEXT NOT NULL,
        step_name TEXT NOT NULL,
        state TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        error TEXT,
        payload TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        next_run_at TEXT
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notification_deliveries (
        id TEXT PRIMARY KEY,
        rule_id TEXT,
        channel_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL,
        detail TEXT,
        created_at TEXT NOT NULL
      );
    `);
    const notificationColumns = this.db
      .prepare("PRAGMA table_info(notification_deliveries)")
      .all() as Array<{ name: string }>;
    const notificationSet = new Set(notificationColumns.map((column) => column.name));
    if (!notificationSet.has("correlation_id")) {
      this.db.exec(`ALTER TABLE notification_deliveries ADD COLUMN correlation_id TEXT;`);
    }

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS integration_connectors (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT NOT NULL,
        status TEXT NOT NULL,
        base_url TEXT,
        config_json TEXT NOT NULL,
        last_tested_at TEXT,
        test_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS integration_sync_events (
        id TEXT PRIMARY KEY,
        connector_id TEXT NOT NULL,
        connector_provider TEXT NOT NULL,
        event_type TEXT NOT NULL,
        asset_id TEXT NOT NULL,
        record_id TEXT,
        version_hash TEXT,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_integration_sync_events_connector
      ON integration_sync_events(connector_id, created_at DESC);
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rag_settings (
        id TEXT PRIMARY KEY,
        vector_db_provider TEXT NOT NULL,
        embedding_mode TEXT NOT NULL DEFAULT 'external',
        embedding_provider TEXT NOT NULL DEFAULT 'openai',
        embedding_model TEXT NOT NULL,
        retrieval_model TEXT NOT NULL,
        top_k INTEGER NOT NULL,
        chunk_size INTEGER NOT NULL,
        chunk_overlap INTEGER NOT NULL,
        timeout_ms INTEGER NOT NULL,
        retry_limit INTEGER NOT NULL,
        agentic_mode_enabled INTEGER NOT NULL DEFAULT 0,
        deterministic_fallback_enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL
      );
    `);
    const ragSettingsColumns = this.db
      .prepare("PRAGMA table_info(rag_settings)")
      .all() as Array<{ name: string }>;
    if (!ragSettingsColumns.some((column) => column.name === "embedding_mode")) {
      this.db.exec(`ALTER TABLE rag_settings ADD COLUMN embedding_mode TEXT NOT NULL DEFAULT 'external';`);
    }
    if (!ragSettingsColumns.some((column) => column.name === "embedding_provider")) {
      this.db.exec(`ALTER TABLE rag_settings ADD COLUMN embedding_provider TEXT NOT NULL DEFAULT 'openai';`);
    }
    const settingsRow = this.db
      .prepare(`SELECT id FROM rag_settings WHERE id = 'default'`)
      .get() as { id: string } | undefined;
    if (!settingsRow) {
      const now = isoNow();
      const bootstrap = getRagEnvBootstrapDefaults();
      this.db
        .prepare(
          `
            INSERT INTO rag_settings (
              id, vector_db_provider, embedding_mode, embedding_provider, embedding_model, retrieval_model, top_k, chunk_size, chunk_overlap,
              timeout_ms, retry_limit, agentic_mode_enabled, deterministic_fallback_enabled, updated_at, updated_by
            ) VALUES (
              'default', ?, ?, ?, ?, ?, ?, ?, ?,
              ?, ?, 0, 1, ?, 'system'
            )
          `,
        )
        .run(
          bootstrap.vectorDbProvider,
          bootstrap.embeddingMode,
          bootstrap.embeddingProvider,
          bootstrap.embeddingModel,
          bootstrap.retrievalModel,
          bootstrap.topK,
          bootstrap.chunkSize,
          bootstrap.chunkOverlap,
          bootstrap.timeoutMs,
          bootstrap.retryLimit,
          now,
        );
    }
  }

  private parseMetadata(metadata: string): Record<string, unknown> {
    if (!metadata) {
      return {};
    }
    try {
      const value = JSON.parse(metadata) as unknown;
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
      }
      return {};
    } catch {
      return {};
    }
  }

  private buildPagination(input: { page: number; limit: number; total: number }): RagPagination {
    const pages = input.total > 0 ? Math.ceil(input.total / input.limit) : 0;
    return {
      page: input.page,
      limit: input.limit,
      total: input.total,
      pages,
    };
  }

  private providerHasApiKey(settings: RagRuntimeSettings): boolean {
    const provider = settings.embeddingProvider.trim().toLowerCase();
    if (provider === "openai") {
      return Boolean(envText("OPENAI_API_KEY") ?? envText("RAG_EMBEDDING_API_KEY"));
    }
    return Boolean(envText("RAG_EMBEDDING_API_KEY"));
  }

  private resolveProviderAdapter(settings: RagRuntimeSettings): RagProviderAdapter {
    const vectorProvider = settings.vectorDbProvider.trim().toLowerCase();
    if (vectorProvider.length === 0) {
      throw new RagProviderError("provider_unconfigured", "RAG vector provider is not configured");
    }
    if (vectorProvider === "none" || vectorProvider === "disabled") {
      throw new RagProviderError("vector_store_disabled", "RAG vector store is disabled");
    }
    if (vectorProvider !== "sqlite_local") {
      throw new RagProviderError(
        "vector_store_unconfigured",
        "External vector provider requires provider-specific adapter wiring",
      );
    }

    const embeddingProvider = settings.embeddingProvider.trim().toLowerCase();
    const canUseMockEmbedding =
      settings.embeddingMode === "internal" ||
      embeddingProvider === "openai" ||
      settings.embeddingModel.trim().toLowerCase().startsWith("mock-") ||
      this.providerHasApiKey(settings);

    const embedChunk = (content: string, metadata: Record<string, unknown>) => {
      if (!canUseMockEmbedding) {
        throw new RagProviderError(
          "embedding_provider_unconfigured",
          `Embedding provider "${embeddingProvider}" is missing credentials`,
        );
      }
      try {
        const vectorRef = hashFrom(
          embeddingProvider || "provider",
          settings.embeddingModel,
          content.slice(0, 160),
          JSON.stringify(metadata),
        );
        return { vectorRef, dimensions: 16 };
      } catch {
        throw new RagProviderError("embedding_failed", "Failed to generate embedding vector reference");
      }
    };

    const scoreSearch = (query: string, topK: number, collectionId: string | null): RagProviderSearchHit[] => {
      const terms = query
        .toLowerCase()
        .split(/\s+/)
        .map((term) => term.trim())
        .filter((term) => term.length >= 2);
      const rows = this.db
        .prepare(
          `
            SELECT
              c.id AS chunkId,
              c.record_id AS recordId,
              r.collection_id AS collectionId,
              r.source_ref AS sourceRef,
              c.content AS content
            FROM rag_chunks c
            INNER JOIN rag_records r
              ON r.id = c.record_id
            WHERE (? IS NULL OR r.collection_id = ?)
            ORDER BY c.created_at DESC
            LIMIT 1000
          `,
        )
        .all(collectionId, collectionId) as Array<{
        chunkId: string;
        recordId: string;
        collectionId: string;
        sourceRef: string;
        content: string;
      }>;
      return rows
        .map((row) => {
          const normalized = row.content.toLowerCase();
          const scoreFromTerms = terms.reduce((sum, term) => sum + (normalized.includes(term) ? 1 : 0), 0);
          const fallbackScore = terms.length === 0 && normalized.includes(query.toLowerCase()) ? 1 : 0;
          return { ...row, score: scoreFromTerms + fallbackScore };
        })
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score || a.chunkId.localeCompare(b.chunkId))
        .slice(0, topK);
    };

    return {
      embed: (content, metadata) => embedChunk(content, metadata),
      upsert: (chunks) => {
        try {
          let upserted = 0;
          for (const chunk of chunks) {
            const embedded = embedChunk(chunk.content, chunk.metadata);
            this.db
              .prepare(
                `
                  DELETE FROM rag_embeddings
                  WHERE chunk_id = ? AND provider = ? AND model = ?
                `,
              )
              .run(chunk.chunkId, embeddingProvider, settings.embeddingModel);
            this.db
              .prepare(
                `
                  INSERT INTO rag_embeddings (
                    id, chunk_id, provider, model, vector_ref, dimensions, created_at
                  ) VALUES (?, ?, ?, ?, ?, ?, ?)
                `,
              )
              .run(
                `rag_embedding_${randomUUID()}`,
                chunk.chunkId,
                embeddingProvider,
                settings.embeddingModel,
                embedded.vectorRef,
                embedded.dimensions,
                isoNow(),
              );
            upserted += 1;
          }
          return { upserted };
        } catch (error) {
          if (error instanceof RagProviderError) {
            throw error;
          }
          throw new RagProviderError("vector_upsert_failed", "Failed to upsert chunk embeddings");
        }
      },
      search: (query, topK, filters) => {
        try {
          return scoreSearch(query, topK, filters.collectionId);
        } catch {
          throw new RagProviderError("vector_search_failed", "Failed to search vector store");
        }
      },
      delete: (scope) => {
        try {
          if (!scope.recordId && !scope.collectionId) {
            return { deleted: 0 };
          }
          let rows: Array<{ id: string }> = [];
          if (scope.recordId) {
            rows = this.db
              .prepare(`SELECT id FROM rag_chunks WHERE record_id = ?`)
              .all(scope.recordId) as Array<{ id: string }>;
          } else if (scope.collectionId) {
            rows = this.db
              .prepare(
                `
                  SELECT c.id AS id
                  FROM rag_chunks c
                  INNER JOIN rag_records r ON r.id = c.record_id
                  WHERE r.collection_id = ?
                `,
              )
              .all(scope.collectionId) as Array<{ id: string }>;
          }
          if (rows.length === 0) {
            return { deleted: 0 };
          }
          const ids = rows.map((row) => row.id);
          const placeholders = ids.map(() => "?").join(", ");
          const result = this.db.prepare(`DELETE FROM rag_embeddings WHERE chunk_id IN (${placeholders})`).run(...ids);
          return { deleted: Number(result.changes ?? 0) };
        } catch {
          throw new RagProviderError("vector_delete_failed", "Failed to delete vector embeddings");
        }
      },
      health: () => {
        if (settings.embeddingMode === "external" && !canUseMockEmbedding) {
          return {
            ready: false,
            status: "degraded" as const,
            reason: "embedding_provider_unconfigured",
          };
        }
        return {
          ready: true,
          status: "ready" as const,
          reason: "sqlite_local_ready",
        };
      },
    };
  }

  private upsertEmbeddingsForRecord(recordId: string): void {
    const settings = this.getSettings();
    const provider = this.resolveProviderAdapter(settings);
    const rows = this.db
      .prepare(
        `
          SELECT
            c.id AS chunkId,
            c.record_id AS recordId,
            r.collection_id AS collectionId,
            r.source_ref AS sourceRef,
            c.content AS content,
            c.metadata_json AS metadataJson
          FROM rag_chunks c
          INNER JOIN rag_records r ON r.id = c.record_id
          WHERE c.record_id = ?
          ORDER BY c.chunk_index ASC
        `,
      )
      .all(recordId) as Array<{
      chunkId: string;
      recordId: string;
      collectionId: string;
      sourceRef: string;
      content: string;
      metadataJson: string;
    }>;
    const chunks: RagProviderChunk[] = rows.map((row) => ({
      chunkId: row.chunkId,
      recordId: row.recordId,
      collectionId: row.collectionId,
      sourceRef: row.sourceRef,
      content: row.content,
      metadata: this.parseMetadata(row.metadataJson),
    }));
    provider.upsert(chunks);
  }

  listCollections(input: {
    page: number;
    limit: number;
    query: string | null;
    owner: string | null;
    sortBy: "name" | "updatedAt" | "createdAt";
    sortDir: "asc" | "desc";
  }): { items: RagCollectionSummary[]; pagination: RagPagination } {
    const filters: string[] = [];
    const params: Array<string | number> = [];
    if (input.query) {
      filters.push("(c.name LIKE ? OR COALESCE(c.description, '') LIKE ?)");
      params.push(`%${input.query}%`, `%${input.query}%`);
    }
    if (input.owner) {
      filters.push("c.owner = ?");
      params.push(input.owner);
    }

    const sortColumn =
      input.sortBy === "name" ? "c.name" : input.sortBy === "createdAt" ? "c.created_at" : "c.updated_at";
    const sortDirection = input.sortDir === "asc" ? "ASC" : "DESC";
    const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
    const offset = (input.page - 1) * input.limit;

    const rows = this.db
      .prepare(
        `
          SELECT
            c.id AS id,
            c.name AS name,
            c.description AS description,
            c.owner AS owner,
            c.created_at AS createdAt,
            c.updated_at AS updatedAt,
            COUNT(DISTINCT r.id) AS recordCount,
            COUNT(ch.id) AS chunkCount,
            MAX(CASE WHEN r.status = 'indexed' THEN r.updated_at ELSE NULL END) AS lastIndexedAt
          FROM rag_collections c
          LEFT JOIN rag_records r ON r.collection_id = c.id
          LEFT JOIN rag_chunks ch ON ch.record_id = r.id
          ${whereClause}
          GROUP BY c.id
          ORDER BY ${sortColumn} ${sortDirection}
          LIMIT ? OFFSET ?
        `,
      )
      .all(...params, input.limit, offset) as Array<{
      id: string;
      name: string;
      description: string | null;
      owner: string | null;
      createdAt: string;
      updatedAt: string;
      recordCount: number;
      chunkCount: number;
      lastIndexedAt: string | null;
    }>;

    const countRow = this.db
      .prepare(
        `
          SELECT COUNT(1) AS total
          FROM rag_collections c
          ${whereClause}
        `,
      )
      .get(...params) as { total: number } | undefined;
    const total = Number(countRow?.total ?? 0);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        owner: row.owner,
        recordCount: Number(row.recordCount),
        chunkCount: Number(row.chunkCount),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        lastIndexedAt: row.lastIndexedAt,
      })),
      pagination: this.buildPagination({ page: input.page, limit: input.limit, total }),
    };
  }

  listRecords(input: {
    page: number;
    limit: number;
    collectionId: string | null;
    status: "pending" | "indexed" | "partial" | "failed" | null;
    sourceType: string | null;
    query: string | null;
    sortBy: "updatedAt" | "createdAt" | "status";
    sortDir: "asc" | "desc";
  }): { items: RagRecordSummary[]; pagination: RagPagination } {
    const filters: string[] = [];
    const params: Array<string | number> = [];
    if (input.collectionId) {
      filters.push("r.collection_id = ?");
      params.push(input.collectionId);
    }
    if (input.status) {
      filters.push("r.status = ?");
      params.push(input.status);
    }
    if (input.sourceType) {
      filters.push("r.source_type = ?");
      params.push(input.sourceType);
    }
    if (input.query) {
      filters.push("(r.source_ref LIKE ? OR c.name LIKE ?)");
      params.push(`%${input.query}%`, `%${input.query}%`);
    }

    const sortColumn =
      input.sortBy === "createdAt" ? "r.created_at" : input.sortBy === "status" ? "r.status" : "r.updated_at";
    const sortDirection = input.sortDir === "asc" ? "ASC" : "DESC";
    const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
    const offset = (input.page - 1) * input.limit;

    const rows = this.db
      .prepare(
        `
          SELECT
            r.id AS id,
            r.collection_id AS collectionId,
            c.name AS collectionName,
            r.source_ref AS sourceRef,
            r.source_type AS sourceType,
            r.status AS status,
            r.metadata_json AS metadataJson,
            r.error_code AS errorCode,
            r.error_detail AS errorDetail,
            r.created_at AS createdAt,
            r.updated_at AS updatedAt,
            COALESCE((SELECT COUNT(1) FROM rag_chunks ch WHERE ch.record_id = r.id), 0) AS chunkCount,
            COALESCE(
              (
                SELECT SUBSTR(ch2.content, 1, 280)
                FROM rag_chunks ch2
                WHERE ch2.record_id = r.id
                ORDER BY ch2.chunk_index ASC
                LIMIT 1
              ),
              ''
            ) AS extractedPreview
          FROM rag_records r
          INNER JOIN rag_collections c ON c.id = r.collection_id
          ${whereClause}
          ORDER BY ${sortColumn} ${sortDirection}
          LIMIT ? OFFSET ?
        `,
      )
      .all(...params, input.limit, offset) as Array<{
      id: string;
      collectionId: string;
      collectionName: string;
      sourceRef: string;
      sourceType: string;
      status: "pending" | "indexed" | "partial" | "failed";
      metadataJson: string;
      errorCode: string | null;
      errorDetail: string | null;
      createdAt: string;
      updatedAt: string;
      chunkCount: number;
      extractedPreview: string;
    }>;

    const countRow = this.db
      .prepare(
        `
          SELECT COUNT(1) AS total
          FROM rag_records r
          INNER JOIN rag_collections c ON c.id = r.collection_id
          ${whereClause}
        `,
      )
      .get(...params) as { total: number } | undefined;
    const total = Number(countRow?.total ?? 0);

    return {
      items: rows.map((row) => {
        const metadata = this.parseMetadata(row.metadataJson);
        return {
          id: row.id,
          collectionId: row.collectionId,
          collectionName: row.collectionName,
          sourceRef: row.sourceRef,
          sourceType: row.sourceType,
          status: row.status,
          metadata,
          provenance: {
            sourceRef: row.sourceRef,
            sourceType: row.sourceType,
            versionHash: typeof metadata.versionHash === "string" ? metadata.versionHash : null,
            sourceUpdatedAt: typeof metadata.sourceUpdatedAt === "string" ? metadata.sourceUpdatedAt : null,
          },
          extractedPreview: row.extractedPreview,
          chunkCount: Number(row.chunkCount),
          errorCode: row.errorCode,
          errorDetail: row.errorDetail,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
      }),
      pagination: this.buildPagination({ page: input.page, limit: input.limit, total }),
    };
  }

  getRecord(id: string): RagRecordDetail | null {
    const row = this.db
      .prepare(
        `
          SELECT
            r.id AS id,
            r.collection_id AS collectionId,
            c.name AS collectionName,
            r.source_ref AS sourceRef,
            r.source_type AS sourceType,
            r.status AS status,
            r.metadata_json AS metadataJson,
            r.error_code AS errorCode,
            r.error_detail AS errorDetail,
            r.created_at AS createdAt,
            r.updated_at AS updatedAt,
            COALESCE((SELECT COUNT(1) FROM rag_chunks ch WHERE ch.record_id = r.id), 0) AS chunkCount,
            (
              SELECT MIN(ch2.chunk_index)
              FROM rag_chunks ch2
              WHERE ch2.record_id = r.id
            ) AS firstChunkIndex,
            (
              SELECT MAX(ch3.chunk_index)
              FROM rag_chunks ch3
              WHERE ch3.record_id = r.id
            ) AS lastChunkIndex,
            COALESCE(
              (
                SELECT SUBSTR(ch4.content, 1, 280)
                FROM rag_chunks ch4
                WHERE ch4.record_id = r.id
                ORDER BY ch4.chunk_index ASC
                LIMIT 1
              ),
              ''
            ) AS extractedPreview
          FROM rag_records r
          INNER JOIN rag_collections c ON c.id = r.collection_id
          WHERE r.id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          collectionId: string;
          collectionName: string;
          sourceRef: string;
          sourceType: string;
          status: "pending" | "indexed" | "partial" | "failed";
          metadataJson: string;
          errorCode: string | null;
          errorDetail: string | null;
          createdAt: string;
          updatedAt: string;
          chunkCount: number;
          firstChunkIndex: number | null;
          lastChunkIndex: number | null;
          extractedPreview: string;
        }
      | undefined;
    if (!row) {
      return null;
    }

    const metadata = this.parseMetadata(row.metadataJson);
    return {
      id: row.id,
      collectionId: row.collectionId,
      collectionName: row.collectionName,
      sourceRef: row.sourceRef,
      sourceType: row.sourceType,
      status: row.status,
      metadata,
      provenance: {
        sourceRef: row.sourceRef,
        sourceType: row.sourceType,
        versionHash: typeof metadata.versionHash === "string" ? metadata.versionHash : null,
        sourceUpdatedAt: typeof metadata.sourceUpdatedAt === "string" ? metadata.sourceUpdatedAt : null,
      },
      extractedPreview: row.extractedPreview,
      chunkCount: Number(row.chunkCount),
      errorCode: row.errorCode,
      errorDetail: row.errorDetail,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      chunks: {
        total: Number(row.chunkCount),
        firstChunkIndex: row.firstChunkIndex === null ? null : Number(row.firstChunkIndex),
        lastChunkIndex: row.lastChunkIndex === null ? null : Number(row.lastChunkIndex),
      },
    };
  }

  listChunks(input: {
    page: number;
    limit: number;
    recordId: string | null;
    collectionId: string | null;
    query: string | null;
    sortBy: "chunkIndex" | "createdAt";
    sortDir: "asc" | "desc";
  }): { items: RagChunkSummary[]; pagination: RagPagination } {
    const filters: string[] = [];
    const params: Array<string | number> = [];
    if (input.recordId) {
      filters.push("ch.record_id = ?");
      params.push(input.recordId);
    }
    if (input.collectionId) {
      filters.push("r.collection_id = ?");
      params.push(input.collectionId);
    }
    if (input.query) {
      filters.push("ch.content LIKE ?");
      params.push(`%${input.query}%`);
    }

    const sortColumn = input.sortBy === "createdAt" ? "ch.created_at" : "ch.chunk_index";
    const sortDirection = input.sortDir === "asc" ? "ASC" : "DESC";
    const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
    const offset = (input.page - 1) * input.limit;

    const rows = this.db
      .prepare(
        `
          SELECT
            ch.id AS id,
            ch.record_id AS recordId,
            r.collection_id AS collectionId,
            c.name AS collectionName,
            r.source_ref AS sourceRef,
            r.source_type AS sourceType,
            r.metadata_json AS recordMetadataJson,
            ch.chunk_index AS chunkIndex,
            ch.start_offset AS startOffset,
            ch.end_offset AS endOffset,
            SUBSTR(ch.content, 1, 280) AS contentPreview,
            ch.metadata_json AS chunkMetadataJson,
            ch.created_at AS createdAt
          FROM rag_chunks ch
          INNER JOIN rag_records r ON r.id = ch.record_id
          INNER JOIN rag_collections c ON c.id = r.collection_id
          ${whereClause}
          ORDER BY ${sortColumn} ${sortDirection}, ch.id ASC
          LIMIT ? OFFSET ?
        `,
      )
      .all(...params, input.limit, offset) as Array<{
      id: string;
      recordId: string;
      collectionId: string;
      collectionName: string;
      sourceRef: string;
      sourceType: string;
      recordMetadataJson: string;
      chunkIndex: number;
      startOffset: number | null;
      endOffset: number | null;
      contentPreview: string;
      chunkMetadataJson: string;
      createdAt: string;
    }>;

    const countRow = this.db
      .prepare(
        `
          SELECT COUNT(1) AS total
          FROM rag_chunks ch
          INNER JOIN rag_records r ON r.id = ch.record_id
          ${whereClause}
        `,
      )
      .get(...params) as { total: number } | undefined;
    const total = Number(countRow?.total ?? 0);

    return {
      items: rows.map((row) => {
        const recordMetadata = this.parseMetadata(row.recordMetadataJson);
        return {
          id: row.id,
          recordId: row.recordId,
          collectionId: row.collectionId,
          collectionName: row.collectionName,
          sourceRef: row.sourceRef,
          chunkIndex: Number(row.chunkIndex),
          startOffset: row.startOffset === null ? null : Number(row.startOffset),
          endOffset: row.endOffset === null ? null : Number(row.endOffset),
          contentPreview: row.contentPreview,
          metadata: this.parseMetadata(row.chunkMetadataJson),
          provenance: {
            sourceRef: row.sourceRef,
            sourceType: row.sourceType,
            versionHash: typeof recordMetadata.versionHash === "string" ? recordMetadata.versionHash : null,
          },
          createdAt: row.createdAt,
        };
      }),
      pagination: this.buildPagination({ page: input.page, limit: input.limit, total }),
    };
  }

  getChunk(id: string): RagChunkDetail | null {
    const row = this.db
      .prepare(
        `
          SELECT
            ch.id AS id,
            ch.record_id AS recordId,
            r.collection_id AS collectionId,
            c.name AS collectionName,
            r.source_ref AS sourceRef,
            r.source_type AS sourceType,
            r.metadata_json AS recordMetadataJson,
            ch.chunk_index AS chunkIndex,
            ch.start_offset AS startOffset,
            ch.end_offset AS endOffset,
            ch.content AS content,
            SUBSTR(ch.content, 1, 280) AS contentPreview,
            ch.metadata_json AS chunkMetadataJson,
            ch.created_at AS createdAt
          FROM rag_chunks ch
          INNER JOIN rag_records r ON r.id = ch.record_id
          INNER JOIN rag_collections c ON c.id = r.collection_id
          WHERE ch.id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          recordId: string;
          collectionId: string;
          collectionName: string;
          sourceRef: string;
          sourceType: string;
          recordMetadataJson: string;
          chunkIndex: number;
          startOffset: number | null;
          endOffset: number | null;
          content: string;
          contentPreview: string;
          chunkMetadataJson: string;
          createdAt: string;
        }
      | undefined;
    if (!row) {
      return null;
    }

    const embeddingRows = this.db
      .prepare(
        `
          SELECT provider, model
          FROM rag_embeddings
          WHERE chunk_id = ?
        `,
      )
      .all(id) as Array<{ provider: string; model: string }>;
    const recordMetadata = this.parseMetadata(row.recordMetadataJson);
    const providers = Array.from(new Set(embeddingRows.map((entry) => entry.provider))).sort();
    const models = Array.from(new Set(embeddingRows.map((entry) => entry.model))).sort();

    return {
      id: row.id,
      recordId: row.recordId,
      collectionId: row.collectionId,
      collectionName: row.collectionName,
      sourceRef: row.sourceRef,
      chunkIndex: Number(row.chunkIndex),
      startOffset: row.startOffset === null ? null : Number(row.startOffset),
      endOffset: row.endOffset === null ? null : Number(row.endOffset),
      contentPreview: row.contentPreview,
      content: row.content,
      metadata: this.parseMetadata(row.chunkMetadataJson),
      provenance: {
        sourceRef: row.sourceRef,
        sourceType: row.sourceType,
        versionHash: typeof recordMetadata.versionHash === "string" ? recordMetadata.versionHash : null,
      },
      embeddings: {
        count: embeddingRows.length,
        providers,
        models,
      },
      createdAt: row.createdAt,
    };
  }

  listConnectorContracts(): RagConnectorSummary[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            status
          FROM integration_connectors
          WHERE provider IN ('canto', 'indesign')
          ORDER BY provider, name
        `,
      )
      .all() as Array<{
      id: string;
      name: string;
      provider: "canto" | "indesign";
      status: "connected" | "degraded" | "disconnected";
    }>;

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      provider: row.provider,
      status: row.status,
      category: connectorAdapters[row.provider].category,
      capabilities: {
        listAssets: true,
        fetchMetadata: true,
        fetchContent: true,
        emitSyncEvents: true,
      },
    }));
  }

  listConnectorSyncEvents(input: {
    connectorId: string;
    limit: number;
  }): ConnectorSyncEvent[] {
    const safeLimit = Number.isFinite(input.limit)
      ? Math.min(Math.max(Math.floor(input.limit), 1), 200)
      : 50;
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            connector_id AS connectorId,
            connector_provider AS provider,
            event_type AS eventType,
            asset_id AS assetId,
            record_id AS recordId,
            version_hash AS versionHash,
            payload_json AS payloadJson,
            created_at AS createdAt
          FROM integration_sync_events
          WHERE connector_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(input.connectorId, safeLimit) as Array<{
      id: string;
      connectorId: string;
      provider: ConnectorProvider;
      eventType: ConnectorSyncEventType;
      assetId: string;
      recordId: string | null;
      versionHash: string | null;
      payloadJson: string;
      createdAt: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      connectorId: row.connectorId,
      provider: row.provider,
      eventType: row.eventType,
      assetId: row.assetId,
      recordId: row.recordId,
      versionHash: row.versionHash,
      payload: this.parseMetadata(row.payloadJson),
      createdAt: row.createdAt,
    }));
  }

  private resolveConnector(input: { connectorId: string }): {
    ok: true;
    connector: {
      id: string;
      name: string;
      provider: "canto" | "indesign";
      status: "connected" | "degraded" | "disconnected";
      configJson: string;
    };
    adapter: RagConnectorAdapter;
  } | {
    ok: false;
    code: "connector_not_found" | "connector_provider_unsupported" | "connector_not_connected";
    message: string;
  } {
    const connector = this.db
      .prepare(
        `
          SELECT id, name, provider, status, config_json AS configJson
          FROM integration_connectors
          WHERE id = ?
        `,
      )
      .get(input.connectorId) as
      | {
          id: string;
          name: string;
          provider: ConnectorProvider;
          status: "connected" | "degraded" | "disconnected";
          configJson: string;
        }
      | undefined;
    if (!connector) {
      return { ok: false, code: "connector_not_found", message: "Connector not found" };
    }
    const provider = connector.provider;
    if (provider !== "canto" && provider !== "indesign") {
      return {
        ok: false,
        code: "connector_provider_unsupported",
        message: "Connector provider does not implement RAG contract",
      };
    }
    if (connector.status !== "connected") {
      return {
        ok: false,
        code: "connector_not_connected",
        message: "Connector must be connected before RAG ingestion",
      };
    }
    return {
      ok: true,
      connector: {
        ...connector,
        provider,
      },
      adapter: connectorAdapters[provider],
    };
  }

  private ensureConnectorCollection(provider: "canto" | "indesign"): string {
    const existing = this.db
      .prepare(
        `
          SELECT id
          FROM rag_collections
          WHERE name = ?
          LIMIT 1
        `,
      )
      .get(`Connector ${provider.toUpperCase()}`) as { id: string } | undefined;
    if (existing?.id) {
      return existing.id;
    }
    const now = isoNow();
    const id = `rag_collection_connector_${provider}`;
    this.db
      .prepare(
        `
          INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        `Connector ${provider.toUpperCase()}`,
        `Auto-managed collection for ${provider} connector ingestion`,
        "system",
        now,
        now,
      );
    return id;
  }

  private ensureMultimodalCollection(): string {
    const existing = this.db
      .prepare(
        `
          SELECT id
          FROM rag_collections
          WHERE name = 'Multimodal Assets'
          LIMIT 1
        `,
      )
      .get() as { id: string } | undefined;
    if (existing?.id) {
      return existing.id;
    }
    const now = isoNow();
    const id = "rag_collection_multimodal";
    this.db
      .prepare(
        `
          INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at)
          VALUES (?, 'Multimodal Assets', ?, 'system', ?, ?)
        `,
      )
      .run(
        id,
        "Auto-managed collection for multimodal fixture and connector ingestion.",
        now,
        now,
      );
    return id;
  }

  private upsertConnectorRecord(input: {
    collectionId: string;
    metadata: ConnectorMetadata;
    content: ConnectorContent;
  }): string {
    const now = isoNow();
    const existing = this.db
      .prepare(
        `
          SELECT id
          FROM rag_records
          WHERE collection_id = ? AND source_ref = ?
          LIMIT 1
        `,
      )
      .get(input.collectionId, input.metadata.sourceRef) as { id: string } | undefined;
    const metadataJson = JSON.stringify({
      connectorSource: true,
      versionHash: input.metadata.versionHash,
      sourceUpdatedAt: input.metadata.sourceUpdatedAt,
      mimeType: input.metadata.mimeType,
      title: input.metadata.title,
    });

    if (existing?.id) {
      this.db
        .prepare(
          `
            UPDATE rag_records
            SET status = 'indexed', metadata_json = ?, error_code = NULL, error_detail = NULL, updated_at = ?
            WHERE id = ?
          `,
        )
        .run(metadataJson, now, existing.id);
      this.db.prepare(`DELETE FROM rag_chunks WHERE record_id = ?`).run(existing.id);
      this.db
        .prepare(
          `
            INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
            VALUES (?, ?, 0, ?, ?, 0, ?, ?)
          `,
        )
        .run(
          `rag_chunk_${randomUUID()}`,
          existing.id,
          input.content.text,
          JSON.stringify({ parser: "connector", providerText: true }),
          input.content.text.length,
          now,
        );
      this.upsertEmbeddingsForRecord(existing.id);
      return existing.id;
    }

    const recordId = `rag_record_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO rag_records (
            id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'indexed', ?, NULL, NULL, ?, ?)
        `,
      )
      .run(recordId, input.collectionId, input.metadata.sourceRef, "connector_asset", metadataJson, now, now);
    this.db
      .prepare(
        `
          INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
          VALUES (?, ?, 0, ?, ?, 0, ?, ?)
        `,
      )
      .run(
        `rag_chunk_${randomUUID()}`,
        recordId,
        input.content.text,
        JSON.stringify({ parser: "connector", providerText: true }),
        input.content.text.length,
        now,
      );
    this.upsertEmbeddingsForRecord(recordId);
    return recordId;
  }

  private deleteConnectorRecord(collectionId: string, sourceRef: string): string | null {
    const existing = this.db
      .prepare(
        `
          SELECT id
          FROM rag_records
          WHERE collection_id = ? AND source_ref = ?
          LIMIT 1
        `,
      )
      .get(collectionId, sourceRef) as { id: string } | undefined;
    if (!existing?.id) {
      return null;
    }
    const settings = this.getSettings();
    const provider = this.resolveProviderAdapter(settings);
    provider.delete({ recordId: existing.id });
    this.db.prepare(`DELETE FROM rag_records WHERE id = ?`).run(existing.id);
    return existing.id;
  }

  ingestMultimodalFixture(input: {
    collectionId: string | null;
    sourceRef: string;
    sourceType: string;
    mimeType: string;
    assetClass: RagAssetClass | null;
    title: string | null;
    contentHint: string | null;
    idempotencyKey: string | null;
    correlationId: string;
  }): {
    recordId: string;
    chunkId: string;
    collectionId: string;
    assetClass: RagAssetClass;
    mimeType: string;
    artifacts: Record<string, unknown>;
    idempotentReplay: boolean;
    job: RagIndexJobRecord;
  } {
    const now = isoNow();
    const settings = this.getSettings();
    const collectionId = input.collectionId ?? this.ensureMultimodalCollection();
    const resolvedAssetClass = input.assetClass ?? deriveAssetClass({ mimeType: input.mimeType, sourceRef: input.sourceRef });
    const title = input.title?.trim() || input.sourceRef;
    const multimodal = buildMultimodalArtifacts({
      assetClass: resolvedAssetClass,
      title,
      sourceRef: input.sourceRef,
      contentHint: input.contentHint?.trim() || "",
    });
    const versionHash = hashFrom(input.sourceRef, input.mimeType, resolvedAssetClass, multimodal.extractedText);
    const metadataJson = JSON.stringify({
      versionHash,
      sourceUpdatedAt: now,
      mimeType: input.mimeType,
      title,
      assetClass: resolvedAssetClass,
      artifacts: multimodal.artifacts,
    });

    const existing = this.db
      .prepare(
        `
          SELECT id
          FROM rag_records
          WHERE collection_id = ? AND source_ref = ?
          LIMIT 1
        `,
      )
      .get(collectionId, input.sourceRef) as { id: string } | undefined;
    const recordId = existing?.id ?? `rag_record_${randomUUID()}`;
    if (existing?.id) {
      this.db
        .prepare(
          `
            UPDATE rag_records
            SET source_type = ?, status = 'indexed', metadata_json = ?, error_code = NULL, error_detail = NULL, updated_at = ?
            WHERE id = ?
          `,
        )
        .run(input.sourceType, metadataJson, now, recordId);
      this.db.prepare(`DELETE FROM rag_chunks WHERE record_id = ?`).run(recordId);
    } else {
      this.db
        .prepare(
          `
            INSERT INTO rag_records (
              id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'indexed', ?, NULL, NULL, ?, ?)
          `,
        )
        .run(recordId, collectionId, input.sourceRef, input.sourceType, metadataJson, now, now);
    }

    const chunkId = `rag_chunk_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
          VALUES (?, ?, 0, ?, ?, 0, ?, ?)
        `,
      )
      .run(
        chunkId,
        recordId,
        multimodal.extractedText,
        JSON.stringify({
          assetClass: resolvedAssetClass,
          mimeType: input.mimeType,
          artifacts: multimodal.artifacts,
        }),
        multimodal.extractedText.length,
        now,
      );
    this.upsertEmbeddingsForRecord(recordId);

    const indexResult = this.createIndexJob({
      collectionId,
      idempotencyKey:
        input.idempotencyKey ?? `multimodal:${input.sourceRef}:${versionHash}`,
      sourceType: input.sourceType,
      sourceRef: input.sourceRef,
      correlationId: input.correlationId,
      maxAttempts: settings.retryLimit,
      forceFailureCode: null,
      forceFailurePhase: null,
      forceFailureAttempts: null,
    });

    return {
      recordId,
      chunkId,
      collectionId,
      assetClass: resolvedAssetClass,
      mimeType: input.mimeType,
      artifacts: multimodal.artifacts,
      idempotentReplay: indexResult.idempotentReplay,
      job: indexResult.job,
    };
  }

  private deleteRecordById(recordId: string): void {
    const row = this.db
      .prepare(`SELECT id FROM rag_records WHERE id = ? LIMIT 1`)
      .get(recordId) as { id: string } | undefined;
    if (!row) {
      return;
    }
    const settings = this.getSettings();
    const provider = this.resolveProviderAdapter(settings);
    provider.delete({ recordId });
    this.db.prepare(`DELETE FROM rag_records WHERE id = ?`).run(recordId);
  }

  private getDefaultEmbeddingTestInputs(correlationId: string): RagEmbeddingTestInput[] {
    const seed = correlationId.slice(0, 12);
    return [
      {
        id: "text",
        sourceRef: `embedding-test:text:${seed}.txt`,
        sourceType: "manual:text",
        mimeType: "text/plain",
        assetClass: null,
        title: "Text Fixture",
        contentHint: "Text fixture for embedding test.",
      },
      {
        id: "pdf",
        sourceRef: `embedding-test:pdf:${seed}.pdf`,
        sourceType: "manual:pdf",
        mimeType: "application/pdf",
        assetClass: null,
        title: "PDF Fixture",
        contentHint: "PDF fixture for embedding test.",
      },
      {
        id: "image_canva",
        sourceRef: `canva:embedding-test-${seed}.png`,
        sourceType: "connector:canva",
        mimeType: "image/png",
        assetClass: null,
        title: "Canva Image Fixture",
        contentHint: "Canva image fixture for OCR and caption embedding.",
      },
      {
        id: "video",
        sourceRef: `embedding-test:video:${seed}.mp4`,
        sourceType: "manual:video",
        mimeType: "video/mp4",
        assetClass: null,
        title: "Video Fixture",
        contentHint: "Video fixture for transcript and frame captions.",
      },
      {
        id: "layout_indesign",
        sourceRef: `indesign:embedding-test-${seed}.idml`,
        sourceType: "connector:indesign",
        mimeType: "application/vnd.adobe.indesign-idml-package",
        assetClass: null,
        title: "InDesign Layout Fixture",
        contentHint: "InDesign layout fixture for text frame extraction.",
      },
      {
        id: "audio",
        sourceRef: `embedding-test:audio:${seed}.wav`,
        sourceType: "manual:audio",
        mimeType: "audio/wav",
        assetClass: null,
        title: "Audio Fixture",
        contentHint: "Audio fixture for transcript-style embedding coverage.",
      },
      {
        id: "unknown",
        sourceRef: `embedding-test:unknown:${seed}.bin`,
        sourceType: "manual:unknown",
        mimeType: "application/octet-stream",
        assetClass: null,
        title: "Unknown Fixture",
        contentHint: "Unknown fixture to validate fallback path.",
      },
    ];
  }

  testEmbeddings(input: {
    correlationId: string;
    collectionId: string | null;
    cleanupAfter: boolean;
    fixtures: RagEmbeddingTestInput[];
  }): {
    provider: {
      vectorDbProvider: string;
      embeddingMode: "external" | "internal";
      embeddingProvider: string;
      embeddingModel: string;
    };
    results: Array<{
      id: string;
      sourceRef: string;
      sourceType: string;
      mimeType: string;
      requestedAssetClass: RagAssetClass | null;
      derivedAssetClass: RagAssetClass;
      recordId: string | null;
      chunkId: string | null;
      embeddingCount: number;
      embeddingProviders: string[];
      embeddingModels: string[];
      status: "ok" | "error";
      errorCode: string | null;
      errorMessage: string | null;
    }>;
  } {
    const settings = this.getSettings();
    const provider = this.resolveProviderAdapter(settings);
    const health = provider.health();
    if (!health.ready) {
      throw new RagProviderError("provider_health_failed", `RAG provider is not ready: ${health.reason}`);
    }

    const fixtures = input.fixtures.length > 0 ? input.fixtures : this.getDefaultEmbeddingTestInputs(input.correlationId);
    const results: Array<{
      id: string;
      sourceRef: string;
      sourceType: string;
      mimeType: string;
      requestedAssetClass: RagAssetClass | null;
      derivedAssetClass: RagAssetClass;
      recordId: string | null;
      chunkId: string | null;
      embeddingCount: number;
      embeddingProviders: string[];
      embeddingModels: string[];
      status: "ok" | "error";
      errorCode: string | null;
      errorMessage: string | null;
    }> = [];

    for (const fixture of fixtures) {
      const requestedAssetClass = fixture.assetClass;
      const derivedAssetClass = fixture.assetClass ?? deriveAssetClass({ mimeType: fixture.mimeType, sourceRef: fixture.sourceRef });
      try {
        const ingested = this.ingestMultimodalFixture({
          collectionId: input.collectionId,
          sourceRef: fixture.sourceRef,
          sourceType: fixture.sourceType,
          mimeType: fixture.mimeType,
          assetClass: fixture.assetClass,
          title: fixture.title,
          contentHint: fixture.contentHint,
          idempotencyKey: `embedding-test:${input.correlationId}:${fixture.id}`,
          correlationId: input.correlationId,
        });
        const chunk = this.getChunk(ingested.chunkId);
        results.push({
          id: fixture.id,
          sourceRef: fixture.sourceRef,
          sourceType: fixture.sourceType,
          mimeType: fixture.mimeType,
          requestedAssetClass,
          derivedAssetClass,
          recordId: ingested.recordId,
          chunkId: ingested.chunkId,
          embeddingCount: chunk?.embeddings.count ?? 0,
          embeddingProviders: chunk?.embeddings.providers ?? [],
          embeddingModels: chunk?.embeddings.models ?? [],
          status: "ok",
          errorCode: null,
          errorMessage: null,
        });
        if (input.cleanupAfter) {
          this.deleteRecordById(ingested.recordId);
        }
      } catch (error) {
        if (error instanceof RagProviderError) {
          results.push({
            id: fixture.id,
            sourceRef: fixture.sourceRef,
            sourceType: fixture.sourceType,
            mimeType: fixture.mimeType,
            requestedAssetClass,
            derivedAssetClass,
            recordId: null,
            chunkId: null,
            embeddingCount: 0,
            embeddingProviders: [],
            embeddingModels: [],
            status: "error",
            errorCode: error.code,
            errorMessage: error.message,
          });
          continue;
        }
        throw error;
      }
    }

    return {
      provider: {
        vectorDbProvider: settings.vectorDbProvider,
        embeddingMode: settings.embeddingMode,
        embeddingProvider: settings.embeddingProvider,
        embeddingModel: settings.embeddingModel,
      },
      results,
    };
  }

  syncConnectorAssets(input: {
    connectorId: string;
    updatedSince: string | null;
    query: string | null;
    limit: number;
    eventType: ConnectorSyncEventType;
    assetId: string | null;
    correlationId: string;
  }):
    | { ok: true; data: { connector: RagConnectorSummary; assetsProcessed: number; events: ConnectorSyncEvent[]; jobsTriggered: number } }
    | { ok: false; code: "connector_not_found" | "connector_provider_unsupported" | "connector_not_connected"; message: string } {
    const resolved = this.resolveConnector({ connectorId: input.connectorId });
    if (!resolved.ok) {
      return resolved;
    }
    const { connector, adapter } = resolved;
    const collectionId = this.ensureConnectorCollection(connector.provider);
    const assets = adapter.listAssets({
      updatedSince: input.updatedSince,
      limit: input.limit,
      query: input.query,
      eventType: input.eventType,
      assetId: input.assetId,
    });
    const emitted = adapter.emitSyncEvents(assets);
    const settings = this.getSettings();
    const events: ConnectorSyncEvent[] = [];
    let jobsTriggered = 0;

    for (const item of emitted) {
      const now = isoNow();
      const metadata = adapter.fetchMetadata(item.asset);
      const sourceRef = metadata.sourceRef;
      let recordId: string | null = null;
      if (item.eventType === "delete") {
        recordId = this.deleteConnectorRecord(collectionId, sourceRef);
      } else {
        const content = adapter.fetchContent(item.asset);
        recordId = this.upsertConnectorRecord({
          collectionId,
          metadata,
          content,
        });
      }

      const syncEvent: ConnectorSyncEvent = {
        id: `sync_evt_${randomUUID()}`,
        connectorId: connector.id,
        provider: connector.provider,
        eventType: item.eventType,
        assetId: item.asset.assetId,
        recordId,
        versionHash: metadata.versionHash,
        payload: {
          sourceRef,
          title: metadata.title,
          updatedAt: metadata.sourceUpdatedAt,
        },
        createdAt: now,
      };
      this.db
        .prepare(
          `
            INSERT INTO integration_sync_events (
              id, connector_id, connector_provider, event_type, asset_id, record_id, version_hash, payload_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
        )
        .run(
          syncEvent.id,
          syncEvent.connectorId,
          syncEvent.provider,
          syncEvent.eventType,
          syncEvent.assetId,
          syncEvent.recordId,
          syncEvent.versionHash,
          JSON.stringify(syncEvent.payload),
          syncEvent.createdAt,
        );
      events.push(syncEvent);

      const indexResult = this.createIndexJob({
        collectionId,
        idempotencyKey: `connector-sync:${connector.id}:${item.asset.assetId}:${item.eventType}:${metadata.versionHash}`,
        sourceType: `connector:${connector.provider}`,
        sourceRef,
        correlationId: input.correlationId,
        maxAttempts: settings.retryLimit,
        forceFailureCode: null,
        forceFailurePhase: null,
        forceFailureAttempts: null,
      });
      if (!indexResult.idempotentReplay) {
        jobsTriggered += 1;
      }
    }

    return {
      ok: true,
      data: {
        connector: {
          id: connector.id,
          name: connector.name,
          provider: connector.provider,
          status: connector.status,
          category: adapter.category,
          capabilities: {
            listAssets: true,
            fetchMetadata: true,
            fetchContent: true,
            emitSyncEvents: true,
          },
        },
        assetsProcessed: assets.length,
        events,
        jobsTriggered,
      },
    };
  }

  private mapIndexJob(row: {
    id: string;
    collectionId: string | null;
    queueJobId: string | null;
    status: RagIndexJobState;
    attempts: number;
    maxAttempts: number;
    errorCode: string | null;
    errorDetail: string | null;
    createdAt: string;
    updatedAt: string;
    completedAt: string | null;
    idempotencyKey: string | null;
    correlationId: string | null;
  }): RagIndexJobRecord {
    return {
      id: row.id,
      collectionId: row.collectionId,
      queueJobId: row.queueJobId,
      status: row.status,
      attempts: Number(row.attempts),
      maxAttempts: Number(row.maxAttempts),
      errorCode: row.errorCode,
      errorDetail: row.errorDetail,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      completedAt: row.completedAt,
      idempotencyKey: row.idempotencyKey,
      correlationId: row.correlationId,
    };
  }

  getIndexJob(id: string): RagIndexJobRecord | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            collection_id AS collectionId,
            queue_job_id AS queueJobId,
            status,
            attempts,
            max_attempts AS maxAttempts,
            error_code AS errorCode,
            error_detail AS errorDetail,
            created_at AS createdAt,
            updated_at AS updatedAt,
            completed_at AS completedAt,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId
          FROM rag_index_jobs
          WHERE id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          collectionId: string | null;
          queueJobId: string | null;
          status: RagIndexJobState;
          attempts: number;
          maxAttempts: number;
          errorCode: string | null;
          errorDetail: string | null;
          createdAt: string;
          updatedAt: string;
          completedAt: string | null;
          idempotencyKey: string | null;
          correlationId: string | null;
        }
      | undefined;
    return row ? this.mapIndexJob(row) : null;
  }

  private getIndexJobByIdempotencyKey(idempotencyKey: string): RagIndexJobRecord | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            collection_id AS collectionId,
            queue_job_id AS queueJobId,
            status,
            attempts,
            max_attempts AS maxAttempts,
            error_code AS errorCode,
            error_detail AS errorDetail,
            created_at AS createdAt,
            updated_at AS updatedAt,
            completed_at AS completedAt,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId
          FROM rag_index_jobs
          WHERE idempotency_key = ?
        `,
      )
      .get(idempotencyKey) as
      | {
          id: string;
          collectionId: string | null;
          queueJobId: string | null;
          status: RagIndexJobState;
          attempts: number;
          maxAttempts: number;
          errorCode: string | null;
          errorDetail: string | null;
          createdAt: string;
          updatedAt: string;
          completedAt: string | null;
          idempotencyKey: string | null;
          correlationId: string | null;
        }
      | undefined;
    return row ? this.mapIndexJob(row) : null;
  }

  private recordFailureNotification(input: {
    eventType: "rag.embedding.failed" | "rag.index.failed";
    errorCode: string;
    detail: string;
    jobId: string;
    collectionId: string | null;
    correlationId: string | null;
  }): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO notification_deliveries (
            id, rule_id, channel_id, event_type, severity, status, detail, created_at, correlation_id
          ) VALUES (?, NULL, 'channel_default', ?, 'error', 'failed', ?, ?, ?)
        `,
      )
      .run(
        `delivery_${randomUUID()}`,
        input.eventType,
        JSON.stringify({
          jobId: input.jobId,
          collectionId: input.collectionId,
          errorCode: input.errorCode,
          detail: input.detail,
        }),
        now,
        input.correlationId,
      );
  }

  createIndexJob(input: {
    collectionId: string | null;
    idempotencyKey: string | null;
    sourceType: string;
    sourceRef: string;
    correlationId: string;
    maxAttempts?: number;
    forceFailureCode: string | null;
    forceFailurePhase: "index" | "embedding" | null;
    forceFailureAttempts: number | null;
  }): { job: RagIndexJobRecord; idempotentReplay: boolean } {
    if (input.idempotencyKey) {
      const existing = this.getIndexJobByIdempotencyKey(input.idempotencyKey);
      if (existing) {
        return { job: existing, idempotentReplay: true };
      }
    }

    const now = new Date().toISOString();
    const jobId = `rag_job_${randomUUID()}`;
    const queueJobId = `job_${randomUUID()}`;
    const maxAttempts = Math.min(Math.max(Math.floor(input.maxAttempts ?? 3), 1), 10);

    this.db
      .prepare(
        `
          INSERT INTO rag_index_jobs (
            id, collection_id, queue_job_id, status, attempts, max_attempts, error_code, error_detail, created_at, updated_at, completed_at, idempotency_key, correlation_id
          ) VALUES (?, ?, ?, 'pending', 0, ?, NULL, NULL, ?, ?, NULL, ?, ?)
        `,
      )
      .run(jobId, input.collectionId, queueJobId, maxAttempts, now, now, input.idempotencyKey, input.correlationId);

    this.db
      .prepare(
        `
          INSERT INTO workflow_queue_jobs (
            id, queue_name, workflow_id, step_name, state, attempts, max_attempts, error, payload, created_at, updated_at, next_run_at
          ) VALUES (?, 'rag_enrichment', ?, 'index', 'queued', 0, ?, NULL, ?, ?, ?, ?)
        `,
      )
      .run(
        queueJobId,
        jobId,
        maxAttempts,
        JSON.stringify({
          ragJobId: jobId,
          sourceType: input.sourceType,
          sourceRef: input.sourceRef,
          collectionId: input.collectionId,
        }),
        now,
        now,
        now,
      );

    if (input.forceFailureCode && input.forceFailurePhase) {
      const failureAttempts = Math.min(Math.max(input.forceFailureAttempts ?? 1, 1), maxAttempts);
      const eventType =
        input.forceFailurePhase === "embedding" ? "rag.embedding.failed" : "rag.index.failed";
      const detail = `Simulated ${input.forceFailurePhase} failure for integration testing.`;
      const deadLetter = failureAttempts >= 3;
      const status: RagIndexJobState = deadLetter ? "dead_letter" : "failed";
      this.db
        .prepare(
          `
            UPDATE rag_index_jobs
            SET status = ?, attempts = ?, error_code = ?, error_detail = ?, completed_at = ?, updated_at = ?
            WHERE id = ?
          `,
        )
        .run(status, failureAttempts, input.forceFailureCode, detail, now, now, jobId);

      this.db
        .prepare(
          `
            UPDATE workflow_queue_jobs
            SET state = 'failed', attempts = ?, error = ?, updated_at = ?, next_run_at = NULL
            WHERE id = ?
          `,
        )
        .run(failureAttempts, detail, now, queueJobId);

      this.recordFailureNotification({
        eventType,
        errorCode: input.forceFailureCode,
        detail,
        jobId,
        collectionId: input.collectionId,
        correlationId: input.correlationId,
      });
    }

    const created = this.getIndexJob(jobId);
    if (!created) {
      throw new Error("rag_index_job_not_found_after_insert");
    }
    return { job: created, idempotentReplay: false };
  }

  getHealthSummary(): RagHealthSummary {
    const settings = this.getSettings();
    const failedJobs = (this.db
      .prepare(`SELECT COUNT(*) AS count FROM rag_index_jobs WHERE status IN ('failed', 'dead_letter')`)
      .get() as { count: number }).count;

    const pendingJobs = (this.db
      .prepare(`SELECT COUNT(*) AS count FROM rag_index_jobs WHERE status IN ('pending', 'running')`)
      .get() as { count: number }).count;

    const lastSuccess = this.db
      .prepare(
        `
          SELECT completed_at AS completedAt
          FROM rag_index_jobs
          WHERE status = 'succeeded' AND completed_at IS NOT NULL
          ORDER BY completed_at DESC
          LIMIT 1
        `,
      )
      .get() as { completedAt: string | null } | undefined;

    const providerReady = settings.embeddingModel.trim().length > 0 && settings.retrievalModel.trim().length > 0;
    const normalizedVectorDbProvider = settings.vectorDbProvider.trim().toLowerCase();
    const vectorStoreReady =
      normalizedVectorDbProvider.length > 0 &&
      normalizedVectorDbProvider !== "disabled" &&
      normalizedVectorDbProvider !== "none";
    return {
      providerReady,
      providerStatus: providerReady ? "ready" : "degraded",
      vectorStoreReady,
      vectorStoreStatus:
        normalizedVectorDbProvider === "disabled" || normalizedVectorDbProvider === "none"
          ? "disabled"
          : vectorStoreReady
            ? "ready"
            : "unconfigured",
      queueReady: true,
      failedJobs: Number(failedJobs),
      pendingJobs: Number(pendingJobs),
      lastSuccessfulIndexAt: lastSuccess?.completedAt ?? null,
    };
  }

  private evaluateEmbeddingRuntime(settings: RagRuntimeSettings): {
    ready: boolean;
    status: "ready" | "degraded";
    reason: string;
  } {
    if (settings.embeddingModel.trim().length === 0) {
      return { ready: false, status: "degraded", reason: "embedding_model_missing" };
    }
    if (settings.embeddingMode === "internal") {
      return { ready: true, status: "ready", reason: "internal_embedding_mode" };
    }
    if (settings.embeddingProvider.toLowerCase() === "openai") {
      const hasOpenAiKey = Boolean(envText("OPENAI_API_KEY") ?? envText("RAG_EMBEDDING_API_KEY"));
      return hasOpenAiKey
        ? { ready: true, status: "ready", reason: "external_provider_configured" }
        : { ready: false, status: "degraded", reason: "embedding_api_key_missing" };
    }
    const hasGenericKey = Boolean(envText("RAG_EMBEDDING_API_KEY"));
    return hasGenericKey
      ? { ready: true, status: "ready", reason: "external_provider_configured" }
      : { ready: false, status: "degraded", reason: "embedding_api_key_missing" };
  }

  private async probeVectorStore(settings: RagRuntimeSettings): Promise<RagVectorProbeResult> {
    const provider = settings.vectorDbProvider.trim().toLowerCase();
    if (provider.length === 0) {
      return {
        ready: false,
        status: "unconfigured",
        reason: "vector_db_provider_missing",
        probeUrl: null,
        probeStatusCode: null,
        probeLatencyMs: null,
      };
    }
    if (provider === "disabled" || provider === "none") {
      return {
        ready: false,
        status: "disabled",
        reason: "vector_db_disabled",
        probeUrl: null,
        probeStatusCode: null,
        probeLatencyMs: null,
      };
    }
    if (provider === "sqlite_local") {
      try {
        const row = this.db.prepare("SELECT 1 AS ok").get() as { ok: number } | undefined;
        return row?.ok === 1
          ? {
              ready: true,
              status: "ready",
              reason: "sqlite_probe_ok",
              probeUrl: null,
              probeStatusCode: null,
              probeLatencyMs: null,
            }
          : {
              ready: false,
              status: "degraded",
              reason: "sqlite_probe_failed",
              probeUrl: null,
              probeStatusCode: null,
              probeLatencyMs: null,
            };
      } catch {
        return {
          ready: false,
          status: "degraded",
          reason: "sqlite_probe_failed",
          probeUrl: null,
          probeStatusCode: null,
          probeLatencyMs: null,
        };
      }
    }

    const externalHealthUrl = envText("RAG_VECTOR_DB_HEALTHCHECK_URL");
    if (!externalHealthUrl) {
      return {
        ready: false,
        status: "unconfigured",
        reason: "external_vector_provider_missing_healthcheck_url",
        probeUrl: null,
        probeStatusCode: null,
        probeLatencyMs: null,
      };
    }

    const timeoutMs = envInt("RAG_VECTOR_DB_HEALTHCHECK_TIMEOUT_MS", 3000, 500, 20000);
    const startedAt = Date.now();
    try {
      const response = await fetch(externalHealthUrl, {
        method: "GET",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      return response.ok
        ? {
            ready: true,
            status: "ready",
            reason: "external_vector_probe_ok",
            probeUrl: externalHealthUrl,
            probeStatusCode: response.status,
            probeLatencyMs: latencyMs,
          }
        : {
            ready: false,
            status: "degraded",
            reason: `external_vector_probe_http_${response.status}`,
            probeUrl: externalHealthUrl,
            probeStatusCode: response.status,
            probeLatencyMs: latencyMs,
          };
    } catch {
      const latencyMs = Math.max(1, Date.now() - startedAt);
      return {
        ready: false,
        status: "degraded",
        reason: "external_vector_probe_failed",
        probeUrl: externalHealthUrl,
        probeStatusCode: null,
        probeLatencyMs: latencyMs,
      };
    }
  }

  async getDeepHealthSummary(): Promise<{
    provider: {
      embedding: { ready: boolean; status: "ready" | "degraded"; reason: string };
      retrieval: { ready: boolean; status: "ready" | "degraded"; reason: string };
    };
    vectorStore: {
      ready: boolean;
      status: "ready" | "disabled" | "unconfigured" | "degraded";
      reason: string;
      provider: string;
      probeUrl: string | null;
      probeStatusCode: number | null;
      probeLatencyMs: number | null;
    };
    queue: { ready: boolean; pendingJobs: number; failedJobs: number };
    checkedAt: string;
    lastSuccessfulIndexAt: string | null;
  }> {
    const summary = this.getHealthSummary();
    const settings = this.getSettings();
    const embedding = this.evaluateEmbeddingRuntime(settings);
    const vectorStore = await this.probeVectorStore(settings);
    return {
      provider: {
        embedding,
        retrieval: {
          ready: settings.retrievalModel.trim().length > 0,
          status: settings.retrievalModel.trim().length > 0 ? "ready" : "degraded",
          reason: settings.retrievalModel.trim().length > 0 ? "retrieval_model_configured" : "retrieval_model_missing",
        },
      },
      vectorStore: {
        ready: vectorStore.ready,
        status: vectorStore.status,
        reason: vectorStore.reason,
        provider: settings.vectorDbProvider,
        probeUrl: vectorStore.probeUrl,
        probeStatusCode: vectorStore.probeStatusCode,
        probeLatencyMs: vectorStore.probeLatencyMs,
      },
      queue: {
        ready: summary.queueReady,
        pendingJobs: summary.pendingJobs,
        failedJobs: summary.failedJobs,
      },
      checkedAt: new Date().toISOString(),
      lastSuccessfulIndexAt: summary.lastSuccessfulIndexAt,
    };
  }

  getSettings(): RagRuntimeSettings {
    const row = this.db
      .prepare(
        `
          SELECT
            vector_db_provider AS vectorDbProvider,
            embedding_mode AS embeddingMode,
            embedding_provider AS embeddingProvider,
            embedding_model AS embeddingModel,
            retrieval_model AS retrievalModel,
            top_k AS topK,
            chunk_size AS chunkSize,
            chunk_overlap AS chunkOverlap,
            timeout_ms AS timeoutMs,
            retry_limit AS retryLimit,
            agentic_mode_enabled AS agenticModeEnabled,
            deterministic_fallback_enabled AS deterministicFallbackEnabled,
            updated_at AS updatedAt,
            updated_by AS updatedBy
          FROM rag_settings
          WHERE id = 'default'
          LIMIT 1
        `,
      )
      .get() as
      | {
          vectorDbProvider: string;
          embeddingMode: "external" | "internal" | string;
          embeddingProvider: string;
          embeddingModel: string;
          retrievalModel: string;
          topK: number;
          chunkSize: number;
          chunkOverlap: number;
          timeoutMs: number;
          retryLimit: number;
          agenticModeEnabled: number;
          deterministicFallbackEnabled: number;
          updatedAt: string;
          updatedBy: string;
        }
      | undefined;
    if (!row) {
      throw new Error("rag_settings_missing");
    }
    return {
      vectorDbProvider: row.vectorDbProvider,
      embeddingMode: row.embeddingMode === "internal" ? "internal" : "external",
      embeddingProvider: row.embeddingProvider,
      embeddingModel: row.embeddingModel,
      retrievalModel: row.retrievalModel,
      topK: Number(row.topK),
      chunkSize: Number(row.chunkSize),
      chunkOverlap: Number(row.chunkOverlap),
      timeoutMs: Number(row.timeoutMs),
      retryLimit: Number(row.retryLimit),
      agenticModeEnabled: Number(row.agenticModeEnabled) === 1,
      deterministicFallbackEnabled: Number(row.deterministicFallbackEnabled) === 1,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  validateSettings(input: Partial<RagRuntimeSettings>): { ok: true } | { ok: false; errors: string[] } {
    const errors: string[] = [];
    if (input.vectorDbProvider !== undefined && input.vectorDbProvider.trim().length < 2) {
      errors.push("vectorDbProvider must be at least 2 characters");
    }
    if (
      input.embeddingMode !== undefined &&
      input.embeddingMode !== "external" &&
      input.embeddingMode !== "internal"
    ) {
      errors.push("embeddingMode must be either external or internal");
    }
    if (input.embeddingProvider !== undefined && input.embeddingProvider.trim().length < 2) {
      errors.push("embeddingProvider must be at least 2 characters");
    }
    if (input.embeddingModel !== undefined && input.embeddingModel.trim().length < 2) {
      errors.push("embeddingModel must be at least 2 characters");
    }
    if (input.retrievalModel !== undefined && input.retrievalModel.trim().length < 2) {
      errors.push("retrievalModel must be at least 2 characters");
    }
    if (input.topK !== undefined && (input.topK < 1 || input.topK > 50)) {
      errors.push("topK must be between 1 and 50");
    }
    if (input.chunkSize !== undefined && (input.chunkSize < 100 || input.chunkSize > 8000)) {
      errors.push("chunkSize must be between 100 and 8000");
    }
    if (input.chunkOverlap !== undefined && (input.chunkOverlap < 0 || input.chunkOverlap > 2000)) {
      errors.push("chunkOverlap must be between 0 and 2000");
    }
    if (input.timeoutMs !== undefined && (input.timeoutMs < 1000 || input.timeoutMs > 120000)) {
      errors.push("timeoutMs must be between 1000 and 120000");
    }
    if (input.retryLimit !== undefined && (input.retryLimit < 0 || input.retryLimit > 10)) {
      errors.push("retryLimit must be between 0 and 10");
    }
    if (errors.length > 0) {
      return { ok: false, errors };
    }
    return { ok: true };
  }

  updateSettings(input: {
    patch: Partial<RagRuntimeSettings>;
    actor: string;
    envAgenticEnabled: boolean;
  }): { settings: RagRuntimeSettings; warnings: string[] } {
    const current = this.getSettings();
    const next: RagRuntimeSettings = {
      ...current,
      ...input.patch,
      updatedAt: isoNow(),
      updatedBy: input.actor,
    };
    const warnings: string[] = [];
    if (next.agenticModeEnabled && !input.envAgenticEnabled) {
      next.agenticModeEnabled = false;
      warnings.push("agentic_mode_blocked_by_kill_switch");
    }
    if (!next.agenticModeEnabled && !next.deterministicFallbackEnabled) {
      next.deterministicFallbackEnabled = true;
      warnings.push("deterministic_fallback_forced");
    }

    this.db
      .prepare(
        `
          UPDATE rag_settings
          SET
            vector_db_provider = ?,
            embedding_mode = ?,
            embedding_provider = ?,
            embedding_model = ?,
            retrieval_model = ?,
            top_k = ?,
            chunk_size = ?,
            chunk_overlap = ?,
            timeout_ms = ?,
            retry_limit = ?,
            agentic_mode_enabled = ?,
            deterministic_fallback_enabled = ?,
            updated_at = ?,
            updated_by = ?
          WHERE id = 'default'
        `,
      )
      .run(
        next.vectorDbProvider,
        next.embeddingMode,
        next.embeddingProvider,
        next.embeddingModel,
        next.retrievalModel,
        next.topK,
        next.chunkSize,
        next.chunkOverlap,
        next.timeoutMs,
        next.retryLimit,
        next.agenticModeEnabled ? 1 : 0,
        next.deterministicFallbackEnabled ? 1 : 0,
        next.updatedAt,
        next.updatedBy,
      );

    return { settings: next, warnings };
  }

  evaluatePolicy(input: {
    action: string;
    sensitive: boolean;
    forcedOutcome: RagPolicyOutcome | null;
  }): { outcome: RagPolicyOutcome; reason: string } {
    if (input.forcedOutcome) {
      return { outcome: input.forcedOutcome, reason: "forced_for_test" };
    }
    if (!input.sensitive) {
      return { outcome: "allow", reason: "non_sensitive_action" };
    }
    if (input.action.includes("delete") || input.action.includes("sync")) {
      return { outcome: "require_approval", reason: "sensitive_sync_or_delete" };
    }
    return { outcome: "warn", reason: "sensitive_action_warn_only" };
  }

  createApprovalRequest(input: {
    action: string;
    resourceType: string;
    resourceId: string;
    requesterId: string;
    metadata: Record<string, unknown>;
  }): string {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS approval_requests (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        action TEXT NOT NULL,
        requester_id TEXT NOT NULL,
        status TEXT NOT NULL,
        metadata TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        approved_at TEXT,
        rejected_at TEXT
      );
    `);
    const now = isoNow();
    const requestId = `approval_req_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO approval_requests (
            id, workflow_id, resource_type, resource_id, action, requester_id, status, metadata, created_at, updated_at, approved_at, rejected_at
          ) VALUES (?, 'workflow_rag_sensitive_ops', ?, ?, ?, ?, 'pending', ?, ?, ?, NULL, NULL)
        `,
      )
      .run(
        requestId,
        input.resourceType,
        input.resourceId,
        input.action,
        input.requesterId,
        JSON.stringify(input.metadata),
        now,
        now,
      );
    return requestId;
  }

  listIndexJobs(limit: number): RagIndexJobRecord[] {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.floor(limit), 1), 200) : 50;
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            collection_id AS collectionId,
            queue_job_id AS queueJobId,
            status,
            attempts,
            max_attempts AS maxAttempts,
            error_code AS errorCode,
            error_detail AS errorDetail,
            created_at AS createdAt,
            updated_at AS updatedAt,
            completed_at AS completedAt,
            idempotency_key AS idempotencyKey,
            correlation_id AS correlationId
          FROM rag_index_jobs
          ORDER BY updated_at DESC
          LIMIT ?
        `,
      )
      .all(safeLimit) as Array<{
      id: string;
      collectionId: string | null;
      queueJobId: string | null;
      status: RagIndexJobState;
      attempts: number;
      maxAttempts: number;
      errorCode: string | null;
      errorDetail: string | null;
      createdAt: string;
      updatedAt: string;
      completedAt: string | null;
      idempotencyKey: string | null;
      correlationId: string | null;
    }>;
    return rows.map((row) => this.mapIndexJob(row));
  }

  retryIndexJob(id: string): { ok: true; job: RagIndexJobRecord } | { ok: false; code: string; message: string } {
    const job = this.getIndexJob(id);
    if (!job) {
      return { ok: false, code: "job_not_found", message: "RAG job not found" };
    }
    if (job.status === "dead_letter") {
      return { ok: false, code: "job_dead_letter", message: "RAG job is in dead-letter state" };
    }
    if (!job.queueJobId) {
      return { ok: false, code: "queue_job_missing", message: "Queue job linkage missing" };
    }

    const queueJob = this.db
      .prepare(
        `
          SELECT id, state, attempts, max_attempts AS maxAttempts
          FROM workflow_queue_jobs
          WHERE id = ?
        `,
      )
      .get(job.queueJobId) as
      | { id: string; state: string; attempts: number; maxAttempts: number }
      | undefined;

    if (!queueJob) {
      return { ok: false, code: "queue_job_not_found", message: "Queue job not found for RAG job" };
    }
    if (queueJob.state !== "failed") {
      return { ok: false, code: "queue_job_not_failed", message: "Queue job is not in failed state" };
    }

    const now = new Date().toISOString();
    const nextAttempts = Math.min(Number(queueJob.attempts) + 1, Number(queueJob.maxAttempts));
    if (nextAttempts >= Number(queueJob.maxAttempts)) {
      const deadLetterDetail = "Retry limit reached; moved to dead-letter.";
      this.db
        .prepare(
          `
            UPDATE rag_index_jobs
            SET status = 'dead_letter', attempts = ?, error_code = 'RAG_INDEX_DEAD_LETTER', error_detail = ?, completed_at = ?, updated_at = ?
            WHERE id = ?
          `,
        )
        .run(nextAttempts, deadLetterDetail, now, now, id);
      this.recordFailureNotification({
        eventType: "rag.index.failed",
        errorCode: "RAG_INDEX_DEAD_LETTER",
        detail: deadLetterDetail,
        jobId: id,
        collectionId: job.collectionId,
        correlationId: job.correlationId,
      });
      const deadLetterJob = this.getIndexJob(id);
      if (!deadLetterJob) {
        return { ok: false, code: "job_not_found", message: "RAG job not found after dead-letter update" };
      }
      return { ok: true, job: deadLetterJob };
    }

    this.db
      .prepare(
        `
          UPDATE workflow_queue_jobs
          SET state = 'queued', attempts = ?, error = NULL, next_run_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(nextAttempts, now, now, queueJob.id);

    this.db
      .prepare(
        `
          UPDATE rag_index_jobs
          SET status = 'pending', attempts = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(nextAttempts, now, id);

    const next = this.getIndexJob(id);
    if (!next) {
      return { ok: false, code: "job_not_found", message: "RAG job not found after retry update" };
    }
    return { ok: true, job: next };
  }

  queryKnowledge(input: {
    query: string;
    topK: number;
    collectionId: string | null;
    correlationId: string;
  }): RagQueryResult {
    const startedAt = Date.now();
    const settings = this.getSettings();
    const provider = this.resolveProviderAdapter(settings);
    const providerHealth = provider.health();
    if (!providerHealth.ready) {
      throw new RagProviderError("provider_health_failed", `RAG provider is not ready: ${providerHealth.reason}`);
    }
    const hits = provider.search(input.query, input.topK, { collectionId: input.collectionId });

    const citations: RagCitation[] = hits.map((hit) => ({
      chunkId: hit.chunkId,
      recordId: hit.recordId,
      collectionId: hit.collectionId,
      sourceRef: hit.sourceRef,
      score: hit.score,
      excerpt: hit.content.slice(0, 280),
    }));

    const answer =
      citations.length > 0
        ? `Retrieved ${citations.length} relevant chunk${citations.length === 1 ? "" : "s"} for "${input.query}".`
        : `No relevant indexed content found for "${input.query}".`;

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const logId = `rag_query_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO rag_query_logs (
            id, query_text, top_k, latency_ms, cost_usd, retrieved_refs_json, trace_json, created_at, correlation_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        logId,
        input.query,
        input.topK,
        latencyMs,
        0,
        JSON.stringify(citations.map((citation) => citation.chunkId)),
        JSON.stringify({
          retrievalStrategy: "keyword_like",
          filters: { collectionId: input.collectionId },
          totalCandidates: hits.length,
        }),
        new Date().toISOString(),
        input.correlationId,
      );

    return {
      query: input.query,
      topK: input.topK,
      answer,
      citations,
      trace: {
        retrievalStrategy: "keyword_like",
        filters: {
          collectionId: input.collectionId,
        },
        totalCandidates: hits.length,
      },
      latencyMs,
      logId,
      correlationId: input.correlationId,
    };
  }

  exportQueryTrace(logId: string): {
    id: string;
    query: string;
    topK: number;
    latencyMs: number | null;
    retrievedRefs: string[];
    trace: Record<string, unknown>;
    correlationId: string | null;
    createdAt: string;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            query_text AS query,
            top_k AS topK,
            latency_ms AS latencyMs,
            retrieved_refs_json AS retrievedRefsJson,
            trace_json AS traceJson,
            correlation_id AS correlationId,
            created_at AS createdAt
          FROM rag_query_logs
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(logId) as
      | {
          id: string;
          query: string;
          topK: number;
          latencyMs: number | null;
          retrievedRefsJson: string;
          traceJson: string;
          correlationId: string | null;
          createdAt: string;
        }
      | undefined;
    if (!row) {
      return null;
    }
    let retrievedRefs: string[] = [];
    let trace: Record<string, unknown> = {};
    try {
      const parsedRefs = JSON.parse(row.retrievedRefsJson) as unknown;
      if (Array.isArray(parsedRefs)) {
        retrievedRefs = parsedRefs.filter((item): item is string => typeof item === "string");
      }
    } catch {
      retrievedRefs = [];
    }
    try {
      const parsedTrace = JSON.parse(row.traceJson) as unknown;
      if (parsedTrace && typeof parsedTrace === "object" && !Array.isArray(parsedTrace)) {
        trace = parsedTrace as Record<string, unknown>;
      }
    } catch {
      trace = {};
    }
    return {
      id: row.id,
      query: row.query,
      topK: Number(row.topK),
      latencyMs: row.latencyMs === null ? null : Number(row.latencyMs),
      retrievedRefs,
      trace,
      correlationId: row.correlationId,
      createdAt: row.createdAt,
    };
  }
}

const parsePositiveInt = (value: unknown, fallback: number, max: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(Math.max(Math.floor(parsed), 1), max);
};

const parseSortDirection = (value: unknown): "asc" | "desc" => {
  return String(value ?? "").toLowerCase() === "asc" ? "asc" : "desc";
};

const parsePolicyOutcome = (value: unknown): RagPolicyOutcome | null => {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "allow" || raw === "warn" || raw === "deny" || raw === "require_approval") {
    return raw;
  }
  return null;
};

const resolveCorrelationId = (value: unknown): string => {
  const raw = typeof value === "string" ? value.trim() : "";
  return raw.length > 0 ? raw.slice(0, 120) : `corr_${randomUUID()}`;
};

const asBoolean = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "yes") {
      return true;
    }
    if (normalized === "false" || normalized === "0" || normalized === "no") {
      return false;
    }
  }
  return fallback;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = new RagStore(context.sqlitePath);

  router.get("/health", context.guards.permission("rag:list"), (_req, res) => {
    const summary = store.getHealthSummary();
    res.json({
      ok: true,
      data: {
        provider: {
          embedding: { ready: summary.providerReady, status: summary.providerStatus },
          retrieval: { ready: summary.providerReady, status: summary.providerStatus },
        },
        vectorStore: {
          ready: summary.vectorStoreReady,
          status: summary.vectorStoreStatus,
        },
        queue: {
          ready: summary.queueReady,
          pendingJobs: summary.pendingJobs,
          failedJobs: summary.failedJobs,
        },
        lastSuccessfulIndexAt: summary.lastSuccessfulIndexAt,
        checkedAt: new Date().toISOString(),
      },
    });
  });

  router.get("/health/deep", context.guards.permission("rag:list"), async (_req, res) => {
    try {
      const summary = await store.getDeepHealthSummary();
      res.json({ ok: true, data: summary });
    } catch {
      res.status(500).json({
        ok: false,
        error: "deep_health_probe_failed",
        message: "Failed to evaluate deep RAG health probe",
      });
    }
  });

  router.get("/health/vector-store", context.guards.permission("rag:list"), async (_req, res) => {
    try {
      const summary = await store.getDeepHealthSummary();
      res.json({
        ok: true,
        data: {
          vectorStore: summary.vectorStore,
          checkedAt: summary.checkedAt,
        },
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: "vector_store_probe_failed",
        message: "Failed to evaluate vector store readiness",
      });
    }
  });

  router.post("/index", context.guards.permission("rag:index"), (req, res) => {
    const correlationId = resolveCorrelationId(req.header("x-correlation-id"));
    const settings = store.getSettings();
    const collectionId =
      typeof req.body?.collectionId === "string" && req.body.collectionId.trim().length > 0
        ? req.body.collectionId.trim()
        : null;
    const sourceType =
      typeof req.body?.sourceType === "string" && req.body.sourceType.trim().length > 0
        ? req.body.sourceType.trim()
        : "document";
    const sourceRef =
      typeof req.body?.sourceRef === "string" && req.body.sourceRef.trim().length > 0
        ? req.body.sourceRef.trim()
        : "manual";
    const idempotencyKey =
      typeof req.body?.idempotencyKey === "string" && req.body.idempotencyKey.trim().length > 0
        ? req.body.idempotencyKey.trim()
        : null;
    const forceFailureCode =
      typeof req.body?.forceFailureCode === "string" && req.body.forceFailureCode.trim().length > 0
        ? req.body.forceFailureCode.trim()
        : null;
    const forceFailurePhaseRaw =
      typeof req.body?.forceFailurePhase === "string" ? req.body.forceFailurePhase.trim() : null;
    const forceFailurePhase =
      forceFailurePhaseRaw === "index" || forceFailurePhaseRaw === "embedding"
        ? forceFailurePhaseRaw
        : null;
    const forceFailureAttemptsRaw = Number(req.body?.forceFailureAttempts);
    const forceFailureAttempts = Number.isFinite(forceFailureAttemptsRaw)
      ? Math.min(Math.max(Math.floor(forceFailureAttemptsRaw), 1), 10)
      : null;
    const sensitive = asBoolean(req.body?.sensitive, false);
    const forcedPolicyOutcome = parsePolicyOutcome(req.body?.policyOutcome);
    const approvalRequestId =
      typeof req.body?.approvalRequestId === "string" && req.body.approvalRequestId.trim().length > 0
        ? req.body.approvalRequestId.trim()
        : null;
    const actorId = String((req as { authUser?: { id?: string } }).authUser?.id ?? "system");
    const policy = store.evaluatePolicy({
      action: "rag.index",
      sensitive,
      forcedOutcome: forcedPolicyOutcome,
    });

    if (idempotencyKey && idempotencyKey.length < 8) {
      res.status(400).json({
        ok: false,
        error: "idempotency_key_invalid",
        message: "idempotencyKey must be at least 8 characters when provided",
      });
      return;
    }
    if ((forceFailureCode && !forceFailurePhase) || (!forceFailureCode && forceFailurePhase)) {
      res.status(400).json({
        ok: false,
        error: "forced_failure_invalid",
        message: "forceFailureCode and forceFailurePhase must be provided together",
      });
      return;
    }
    if (forceFailureAttempts !== null && !forceFailureCode) {
      res.status(400).json({
        ok: false,
        error: "forced_failure_attempts_invalid",
        message: "forceFailureAttempts is only valid when forced failure fields are set",
      });
      return;
    }
    if (policy.outcome === "deny") {
      res.status(403).json({
        ok: false,
        error: "policy_denied",
        message: "Policy denied this RAG index operation",
        correlationId,
        policy,
      });
      return;
    }
    if (policy.outcome === "require_approval" && !approvalRequestId) {
      const createdApprovalId = store.createApprovalRequest({
        action: "rag.index",
        resourceType: "rag_collection",
        resourceId: collectionId ?? "default",
        requesterId: actorId,
        metadata: {
          sourceType,
          sourceRef,
          correlationId,
          policy,
        },
      });
      res.status(202).json({
        ok: false,
        approvalRequired: true,
        correlationId,
        policy,
        approvalRequestId: createdApprovalId,
      });
      return;
    }

    const created = store.createIndexJob({
      collectionId,
      idempotencyKey,
      sourceType,
      sourceRef,
      correlationId,
      maxAttempts: settings.retryLimit,
      forceFailureCode,
      forceFailurePhase,
      forceFailureAttempts,
    });
    res.status(created.idempotentReplay ? 200 : 202).json({
      ok: true,
      data: {
        ...created.job,
        idempotentReplay: created.idempotentReplay,
        correlationId,
        policy,
      },
    });
  });

  router.post("/ingest", context.guards.permission("rag:index"), (req, res) => {
    const correlationId = resolveCorrelationId(req.header("x-correlation-id"));
    const sourceRef =
      typeof req.body?.sourceRef === "string" && req.body.sourceRef.trim().length > 0
        ? req.body.sourceRef.trim()
        : "";
    const sourceType =
      typeof req.body?.sourceType === "string" && req.body.sourceType.trim().length > 0
        ? req.body.sourceType.trim()
        : "multimodal_fixture";
    const mimeType =
      typeof req.body?.mimeType === "string" && req.body.mimeType.trim().length > 0
        ? req.body.mimeType.trim()
        : "application/octet-stream";
    const collectionId =
      typeof req.body?.collectionId === "string" && req.body.collectionId.trim().length > 0
        ? req.body.collectionId.trim()
        : null;
    const assetClass = parseAssetClass(req.body?.assetClass);
    const title =
      typeof req.body?.title === "string" && req.body.title.trim().length > 0 ? req.body.title.trim() : null;
    const contentHint =
      typeof req.body?.contentHint === "string" && req.body.contentHint.trim().length > 0
        ? req.body.contentHint.trim()
        : null;
    const idempotencyKey =
      typeof req.body?.idempotencyKey === "string" && req.body.idempotencyKey.trim().length > 0
        ? req.body.idempotencyKey.trim()
        : null;
    const sensitive = asBoolean(req.body?.sensitive, false);
    const forcedPolicyOutcome = parsePolicyOutcome(req.body?.policyOutcome);
    const approvalRequestId =
      typeof req.body?.approvalRequestId === "string" && req.body.approvalRequestId.trim().length > 0
        ? req.body.approvalRequestId.trim()
        : null;
    const actorId = String((req as { authUser?: { id?: string } }).authUser?.id ?? "system");
    const policy = store.evaluatePolicy({
      action: "rag.ingest",
      sensitive,
      forcedOutcome: forcedPolicyOutcome,
    });

    if (!sourceRef) {
      res.status(400).json({ ok: false, error: "source_ref_required", message: "sourceRef is required" });
      return;
    }
    if (policy.outcome === "deny") {
      res.status(403).json({
        ok: false,
        error: "policy_denied",
        message: "Policy denied this multimodal ingest operation",
        correlationId,
        policy,
      });
      return;
    }
    if (policy.outcome === "require_approval" && !approvalRequestId) {
      const createdApprovalId = store.createApprovalRequest({
        action: "rag.ingest",
        resourceType: "rag_asset",
        resourceId: sourceRef,
        requesterId: actorId,
        metadata: {
          sourceRef,
          sourceType,
          mimeType,
          correlationId,
          policy,
        },
      });
      res.status(202).json({
        ok: false,
        approvalRequired: true,
        correlationId,
        policy,
        approvalRequestId: createdApprovalId,
      });
      return;
    }

    try {
      const data = store.ingestMultimodalFixture({
        collectionId,
        sourceRef,
        sourceType,
        mimeType,
        assetClass,
        title,
        contentHint,
        idempotencyKey,
        correlationId,
      });
      res.status(data.idempotentReplay ? 200 : 202).json({ ok: true, data: { ...data, correlationId, policy } });
    } catch (error) {
      if (error instanceof RagProviderError) {
        res.status(error.status).json({
          ok: false,
          error: error.code,
          message: error.message,
          correlationId,
        });
        return;
      }
      throw error;
    }
  });

  router.post("/embedding/test", context.guards.permission("rag:index"), (req, res) => {
    const correlationId = resolveCorrelationId(req.header("x-correlation-id"));
    const collectionId =
      typeof req.body?.collectionId === "string" && req.body.collectionId.trim().length > 0
        ? req.body.collectionId.trim()
        : null;
    const cleanupAfter = asBoolean(req.body?.cleanupAfter, false);
    const rawFixtures: unknown[] = Array.isArray(req.body?.fixtures) ? req.body.fixtures : [];
    const fixtures: RagEmbeddingTestInput[] = rawFixtures
      .map((item: unknown, index: number) => {
        const fixture = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
        const idRaw =
          typeof fixture.id === "string" && fixture.id.trim().length > 0 ? fixture.id.trim() : `fixture_${index + 1}`;
        const sourceRefRaw =
          typeof fixture.sourceRef === "string" && fixture.sourceRef.trim().length > 0
            ? fixture.sourceRef.trim()
            : `embedding-test:fixture-${index + 1}-${correlationId}.txt`;
        const sourceTypeRaw =
          typeof fixture.sourceType === "string" && fixture.sourceType.trim().length > 0
            ? fixture.sourceType.trim()
            : "manual:fixture";
        const mimeTypeRaw =
          typeof fixture.mimeType === "string" && fixture.mimeType.trim().length > 0
            ? fixture.mimeType.trim()
            : "application/octet-stream";
        const titleRaw =
          typeof fixture.title === "string" && fixture.title.trim().length > 0 ? fixture.title.trim() : null;
        const contentHintRaw =
          typeof fixture.contentHint === "string" && fixture.contentHint.trim().length > 0
            ? fixture.contentHint.trim()
            : null;
        return {
          id: idRaw,
          sourceRef: sourceRefRaw,
          sourceType: sourceTypeRaw,
          mimeType: mimeTypeRaw,
          assetClass: parseAssetClass(fixture.assetClass),
          title: titleRaw,
          contentHint: contentHintRaw,
        };
      })
      .slice(0, 32);

    try {
      const data = store.testEmbeddings({
        correlationId,
        collectionId,
        cleanupAfter,
        fixtures,
      });
      res.json({
        ok: true,
        data: {
          ...data,
          correlationId,
          cleanupAfter,
          usedDefaultFixtures: fixtures.length === 0,
        },
      });
    } catch (error) {
      if (error instanceof RagProviderError) {
        res.status(error.status).json({
          ok: false,
          error: error.code,
          message: error.message,
          correlationId,
        });
        return;
      }
      throw error;
    }
  });

  router.get("/connectors", context.guards.permission("rag:list"), (_req, res) => {
    const connectors = store.listConnectorContracts();
    res.json({ ok: true, data: connectors });
  });

  router.get("/connectors/:id/events", context.guards.permission("rag:list"), (req, res) => {
    const connectorId = String(req.params.id ?? "").trim();
    if (!connectorId) {
      res.status(400).json({ ok: false, error: "connector_id_required", message: "Connector id is required" });
      return;
    }
    const limit = parsePositiveInt(req.query.limit, 50, 200);
    const events = store.listConnectorSyncEvents({ connectorId, limit });
    res.json({ ok: true, data: events });
  });

  router.get("/settings", context.guards.permission("rag:list"), (_req, res) => {
    const settings = store.getSettings();
    const envAgenticEnabled = asBoolean(process.env.RAG_AGENTIC_MODE_ENABLED, false);
    const effectiveAgenticEnabled = settings.agenticModeEnabled && envAgenticEnabled;
    const bootstrap = getRagEnvBootstrapDefaults();
    const warnings: string[] = [];
    if (settings.agenticModeEnabled && !envAgenticEnabled) {
      warnings.push("agentic_mode_blocked_by_kill_switch");
    }
    res.json({
      ok: true,
      data: {
        settings,
        runtime: {
          envAgenticEnabled,
          effectiveAgenticEnabled,
          deterministicFallbackEnabled: settings.deterministicFallbackEnabled,
          bootstrapDefaults: bootstrap,
          topKGuidance: {
            recommendedRange: "3-8",
            lowLatencyRange: "1-3",
            highRecallRange: "8-20",
            notes: [
              "Lower topK usually reduces latency and cost.",
              "Higher topK can improve recall but may add noise and increase token usage.",
              "Tune per collection quality and reranker strategy.",
            ],
          },
        },
        warnings,
      },
    });
  });

  router.put("/settings", context.guards.permission("rag:update"), (req, res) => {
    const patch: Partial<RagRuntimeSettings> = {};
    if (typeof req.body?.vectorDbProvider === "string") {
      patch.vectorDbProvider = req.body.vectorDbProvider.trim();
    }
    if (typeof req.body?.embeddingMode === "string") {
      const embeddingMode = req.body.embeddingMode.trim().toLowerCase();
      if (embeddingMode === "external" || embeddingMode === "internal") {
        patch.embeddingMode = embeddingMode;
      } else {
        patch.embeddingMode = req.body.embeddingMode.trim() as RagRuntimeSettings["embeddingMode"];
      }
    }
    if (typeof req.body?.embeddingProvider === "string") {
      patch.embeddingProvider = req.body.embeddingProvider.trim();
    }
    if (typeof req.body?.embeddingModel === "string") {
      patch.embeddingModel = req.body.embeddingModel.trim();
    }
    if (typeof req.body?.retrievalModel === "string") {
      patch.retrievalModel = req.body.retrievalModel.trim();
    }
    if (Number.isFinite(Number(req.body?.topK))) {
      patch.topK = Math.floor(Number(req.body.topK));
    }
    if (Number.isFinite(Number(req.body?.chunkSize))) {
      patch.chunkSize = Math.floor(Number(req.body.chunkSize));
    }
    if (Number.isFinite(Number(req.body?.chunkOverlap))) {
      patch.chunkOverlap = Math.floor(Number(req.body.chunkOverlap));
    }
    if (Number.isFinite(Number(req.body?.timeoutMs))) {
      patch.timeoutMs = Math.floor(Number(req.body.timeoutMs));
    }
    if (Number.isFinite(Number(req.body?.retryLimit))) {
      patch.retryLimit = Math.floor(Number(req.body.retryLimit));
    }
    if (req.body?.agenticModeEnabled !== undefined) {
      patch.agenticModeEnabled = asBoolean(req.body.agenticModeEnabled, false);
    }
    if (req.body?.deterministicFallbackEnabled !== undefined) {
      patch.deterministicFallbackEnabled = asBoolean(req.body.deterministicFallbackEnabled, true);
    }

    const validation = store.validateSettings(patch);
    if (!validation.ok) {
      res.status(400).json({
        ok: false,
        error: "settings_validation_failed",
        errors: validation.errors,
      });
      return;
    }

    const actorId = String((req as { authUser?: { id?: string } }).authUser?.id ?? "system");
    const updated = store.updateSettings({
      patch,
      actor: actorId,
      envAgenticEnabled: asBoolean(process.env.RAG_AGENTIC_MODE_ENABLED, false),
    });
    const bootstrap = getRagEnvBootstrapDefaults();
    const envAgenticEnabled = asBoolean(process.env.RAG_AGENTIC_MODE_ENABLED, false);
    const effectiveAgenticEnabled = updated.settings.agenticModeEnabled && envAgenticEnabled;
    res.json({
      ok: true,
      data: {
        settings: updated.settings,
        warnings: updated.warnings,
        runtime: {
          envAgenticEnabled,
          effectiveAgenticEnabled,
          deterministicFallbackEnabled: updated.settings.deterministicFallbackEnabled,
          bootstrapDefaults: bootstrap,
          topKGuidance: {
            recommendedRange: "3-8",
            lowLatencyRange: "1-3",
            highRecallRange: "8-20",
            notes: [
              "Lower topK usually reduces latency and cost.",
              "Higher topK can improve recall but may add noise and increase token usage.",
              "Tune per collection quality and reranker strategy.",
            ],
          },
        },
      },
    });
  });

  router.post("/connectors/:id/sync", context.guards.permission("rag:index"), (req, res) => {
    const correlationId = resolveCorrelationId(req.header("x-correlation-id"));
    const connectorId = String(req.params.id ?? "").trim();
    if (!connectorId) {
      res.status(400).json({ ok: false, error: "connector_id_required", message: "Connector id is required" });
      return;
    }
    const updatedSince =
      typeof req.body?.updatedSince === "string" && req.body.updatedSince.trim().length > 0
        ? req.body.updatedSince.trim()
        : null;
    const query = typeof req.body?.query === "string" && req.body.query.trim().length > 0 ? req.body.query.trim() : null;
    const assetId =
      typeof req.body?.assetId === "string" && req.body.assetId.trim().length > 0 ? req.body.assetId.trim() : null;
    const limit = parsePositiveInt(req.body?.limit, 10, 100);
    const eventType = normalizeEventType(req.body?.eventType);
    const sensitive = asBoolean(req.body?.sensitive, true);
    const forcedPolicyOutcome = parsePolicyOutcome(req.body?.policyOutcome);
    const approvalRequestId =
      typeof req.body?.approvalRequestId === "string" && req.body.approvalRequestId.trim().length > 0
        ? req.body.approvalRequestId.trim()
        : null;
    const actorId = String((req as { authUser?: { id?: string } }).authUser?.id ?? "system");
    const policy = store.evaluatePolicy({
      action: "rag.connector.sync",
      sensitive,
      forcedOutcome: forcedPolicyOutcome,
    });
    if (policy.outcome === "deny") {
      res.status(403).json({
        ok: false,
        error: "policy_denied",
        message: "Policy denied connector sync",
        correlationId,
        policy,
      });
      return;
    }
    if (policy.outcome === "require_approval" && !approvalRequestId) {
      const createdApprovalId = store.createApprovalRequest({
        action: "rag.connector.sync",
        resourceType: "rag_connector",
        resourceId: connectorId,
        requesterId: actorId,
        metadata: { eventType, limit, assetId, correlationId, policy },
      });
      res.status(202).json({
        ok: false,
        approvalRequired: true,
        correlationId,
        policy,
        approvalRequestId: createdApprovalId,
      });
      return;
    }
    let result:
      | { ok: true; data: { connector: RagConnectorSummary; assetsProcessed: number; events: ConnectorSyncEvent[]; jobsTriggered: number } }
      | { ok: false; code: "connector_not_found" | "connector_provider_unsupported" | "connector_not_connected"; message: string };
    try {
      result = store.syncConnectorAssets({
        connectorId,
        updatedSince,
        query,
        limit,
        eventType,
        assetId,
        correlationId,
      });
    } catch (error) {
      if (error instanceof RagProviderError) {
        res.status(error.status).json({
          ok: false,
          error: error.code,
          message: error.message,
          correlationId,
        });
        return;
      }
      throw error;
    }
    if (!result.ok) {
      if (result.code === "connector_not_found") {
        res.status(404).json({ ok: false, error: result.code, message: result.message });
        return;
      }
      if (result.code === "connector_not_connected") {
        res.status(409).json({ ok: false, error: result.code, message: result.message });
        return;
      }
      res.status(400).json({ ok: false, error: result.code, message: result.message });
      return;
    }
    res.status(202).json({ ok: true, data: { ...result.data, correlationId, policy } });
  });

  router.get("/collections", context.guards.permission("rag:list"), (req, res) => {
    const page = parsePositiveInt(req.query.page, 1, 10000);
    const limit = parsePositiveInt(req.query.limit, 20, 200);
    const query = typeof req.query.query === "string" && req.query.query.trim().length > 0 ? req.query.query.trim() : null;
    const owner = typeof req.query.owner === "string" && req.query.owner.trim().length > 0 ? req.query.owner.trim() : null;
    const sortByRaw = String(req.query.sortBy ?? "updatedAt").trim();
    const sortBy = sortByRaw === "name" || sortByRaw === "createdAt" ? sortByRaw : "updatedAt";
    const sortDir = parseSortDirection(req.query.sortDir);

    const data = store.listCollections({
      page,
      limit,
      query,
      owner,
      sortBy,
      sortDir,
    });
    res.json({ ok: true, data });
  });

  router.get("/records", context.guards.permission("rag:list"), (req, res) => {
    const page = parsePositiveInt(req.query.page, 1, 10000);
    const limit = parsePositiveInt(req.query.limit, 20, 200);
    const collectionId =
      typeof req.query.collectionId === "string" && req.query.collectionId.trim().length > 0
        ? req.query.collectionId.trim()
        : null;
    const statusRaw = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const status =
      statusRaw === "pending" || statusRaw === "indexed" || statusRaw === "partial" || statusRaw === "failed"
        ? statusRaw
        : null;
    const sourceType =
      typeof req.query.sourceType === "string" && req.query.sourceType.trim().length > 0
        ? req.query.sourceType.trim()
        : null;
    const query = typeof req.query.query === "string" && req.query.query.trim().length > 0 ? req.query.query.trim() : null;
    const sortByRaw = String(req.query.sortBy ?? "updatedAt").trim();
    const sortBy = sortByRaw === "createdAt" || sortByRaw === "status" ? sortByRaw : "updatedAt";
    const sortDir = parseSortDirection(req.query.sortDir);

    const data = store.listRecords({
      page,
      limit,
      collectionId,
      status,
      sourceType,
      query,
      sortBy,
      sortDir,
    });
    res.json({ ok: true, data });
  });

  router.get("/records/:id", context.guards.permission("rag:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "record_id_required", message: "Record id is required" });
      return;
    }
    const record = store.getRecord(id);
    if (!record) {
      res.status(404).json({ ok: false, error: "record_not_found", message: "RAG record not found" });
      return;
    }
    res.json({ ok: true, data: record });
  });

  router.get("/chunks", context.guards.permission("rag:list"), (req, res) => {
    const page = parsePositiveInt(req.query.page, 1, 10000);
    const limit = parsePositiveInt(req.query.limit, 20, 200);
    const recordId =
      typeof req.query.recordId === "string" && req.query.recordId.trim().length > 0 ? req.query.recordId.trim() : null;
    const collectionId =
      typeof req.query.collectionId === "string" && req.query.collectionId.trim().length > 0
        ? req.query.collectionId.trim()
        : null;
    const query = typeof req.query.query === "string" && req.query.query.trim().length > 0 ? req.query.query.trim() : null;
    const sortByRaw = String(req.query.sortBy ?? "chunkIndex").trim();
    const sortBy = sortByRaw === "createdAt" ? "createdAt" : "chunkIndex";
    const sortDir = parseSortDirection(req.query.sortDir);

    const data = store.listChunks({
      page,
      limit,
      recordId,
      collectionId,
      query,
      sortBy,
      sortDir,
    });
    res.json({ ok: true, data });
  });

  router.get("/chunks/:id", context.guards.permission("rag:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "chunk_id_required", message: "Chunk id is required" });
      return;
    }
    const chunk = store.getChunk(id);
    if (!chunk) {
      res.status(404).json({ ok: false, error: "chunk_not_found", message: "RAG chunk not found" });
      return;
    }
    res.json({ ok: true, data: chunk });
  });

  router.post("/query", context.guards.permission("rag:query"), (req, res) => {
    const correlationId = resolveCorrelationId(req.header("x-correlation-id"));
    const settings = store.getSettings();
    const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
    const collectionId =
      typeof req.body?.collectionId === "string" && req.body.collectionId.trim().length > 0
        ? req.body.collectionId.trim()
        : null;
    const topKRaw = Number(req.body?.topK);
    const topK = Number.isFinite(topKRaw)
      ? Math.min(Math.max(Math.floor(topKRaw), 1), 20)
      : Math.min(Math.max(settings.topK, 1), 20);
    const sensitive = asBoolean(req.body?.sensitive, false);
    const forcedPolicyOutcome = parsePolicyOutcome(req.body?.policyOutcome);
    const approvalRequestId =
      typeof req.body?.approvalRequestId === "string" && req.body.approvalRequestId.trim().length > 0
        ? req.body.approvalRequestId.trim()
        : null;
    const actorId = String((req as { authUser?: { id?: string } }).authUser?.id ?? "system");
    const policy = store.evaluatePolicy({
      action: "rag.query",
      sensitive,
      forcedOutcome: forcedPolicyOutcome,
    });

    if (!query) {
      res.status(400).json({
        ok: false,
        error: "query_required",
        message: "query is required",
      });
      return;
    }
    if (policy.outcome === "deny") {
      res.status(403).json({
        ok: false,
        error: "policy_denied",
        message: "Policy denied this RAG query",
        correlationId,
        policy,
      });
      return;
    }
    if (policy.outcome === "require_approval" && !approvalRequestId) {
      const createdApprovalId = store.createApprovalRequest({
        action: "rag.query",
        resourceType: "rag_query",
        resourceId: query.slice(0, 80),
        requesterId: actorId,
        metadata: {
          query,
          topK,
          correlationId,
          policy,
        },
      });
      res.status(202).json({
        ok: false,
        approvalRequired: true,
        correlationId,
        policy,
        approvalRequestId: createdApprovalId,
      });
      return;
    }

    try {
      const result = store.queryKnowledge({ query, topK, collectionId, correlationId });
      res.json({ ok: true, data: { ...result, policy } });
    } catch (error) {
      if (error instanceof RagProviderError) {
        res.status(error.status).json({
          ok: false,
          error: error.code,
          message: error.message,
          correlationId,
          policy,
        });
        return;
      }
      throw error;
    }
  });

  router.get("/query-logs/:id/export", context.guards.permission("rag:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "query_log_id_required", message: "Query log id is required" });
      return;
    }
    const trace = store.exportQueryTrace(id);
    if (!trace) {
      res.status(404).json({ ok: false, error: "query_log_not_found", message: "RAG query log not found" });
      return;
    }
    res.json({ ok: true, data: trace });
  });

  router.get("/jobs/:id", context.guards.permission("rag:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "job_id_required", message: "Job id is required" });
      return;
    }

    const job = store.getIndexJob(id);
    if (!job) {
      res.status(404).json({ ok: false, error: "job_not_found", message: "RAG job not found" });
      return;
    }

    res.json({ ok: true, data: job });
  });

  router.get("/jobs", context.guards.permission("rag:list"), (req, res) => {
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 200) : 50;
    const jobs = store.listIndexJobs(limit);
    res.json({ ok: true, data: jobs });
  });

  router.post("/jobs/:id/retry", context.guards.permission("rag:update"), (req, res) => {
    const correlationId = resolveCorrelationId(req.header("x-correlation-id"));
    const sensitive = asBoolean(req.body?.sensitive, true);
    const forcedPolicyOutcome = parsePolicyOutcome(req.body?.policyOutcome);
    const approvalRequestId =
      typeof req.body?.approvalRequestId === "string" && req.body.approvalRequestId.trim().length > 0
        ? req.body.approvalRequestId.trim()
        : null;
    const actorId = String((req as { authUser?: { id?: string } }).authUser?.id ?? "system");
    const policy = store.evaluatePolicy({
      action: "rag.retry",
      sensitive,
      forcedOutcome: forcedPolicyOutcome,
    });
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "job_id_required", message: "Job id is required" });
      return;
    }
    if (policy.outcome === "deny") {
      res.status(403).json({
        ok: false,
        error: "policy_denied",
        message: "Policy denied retry operation",
        correlationId,
        policy,
      });
      return;
    }
    if (policy.outcome === "require_approval" && !approvalRequestId) {
      const createdApprovalId = store.createApprovalRequest({
        action: "rag.retry",
        resourceType: "rag_index_job",
        resourceId: id,
        requesterId: actorId,
        metadata: { correlationId, policy },
      });
      res.status(202).json({
        ok: false,
        approvalRequired: true,
        correlationId,
        policy,
        approvalRequestId: createdApprovalId,
      });
      return;
    }
    const retried = store.retryIndexJob(id);
    if (!retried.ok) {
      if (retried.code === "job_not_found") {
        res.status(404).json({ ok: false, error: retried.code, message: retried.message });
        return;
      }
      if (retried.code === "job_dead_letter") {
        res.status(409).json({ ok: false, error: retried.code, message: retried.message });
        return;
      }
      res.status(400).json({ ok: false, error: retried.code, message: retried.message });
      return;
    }
    res.json({ ok: true, data: { ...retried.job, correlationId, policy } });
  });

  return router;
};

export const ragApiPlugin: ApiPluginDefinition = {
  id: "rag-knowledge",
  mountPath: "/plugin/rag",
  register: (app, context) => {
    app.use("/plugin/rag", buildRouter(context));
  },
};
