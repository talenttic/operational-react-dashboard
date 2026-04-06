import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import { getWorkflowRunTerminalEventType } from "@shared";
import type { WorkflowRunEventType, WorkflowRunStatus as SharedWorkflowRunStatus } from "@shared";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import {
  createSqliteWorkflowRunEventStore,
  type WorkflowRunEventRecord,
  type WorkflowRunEventStore,
} from "../services/workflowRunEventStore";
import { createWorkflowStepExecutor } from "../services/workflowStepExecutor";

type WorkflowRunStatus = SharedWorkflowRunStatus | "queued" | "requires_review";
type WorkflowStepStatus = "queued" | "running" | "completed" | "failed" | "skipped";
type WorkflowDispatchStatus = "queued" | "success" | "failed" | "dead_letter";

type WorkflowRun = {
  id: string;
  triggerType: string;
  workflowKey: string;
  status: WorkflowRunStatus;
  correlationId: string;
  idempotencyKey: string | null;
  inputJson: string;
  decisionJson: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

type WorkflowStep = {
  id: string;
  runId: string;
  stepName: string;
  status: WorkflowStepStatus;
  sequenceNo: number;
  detailJson: string | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
};

type WorkflowDecision = {
  id: string;
  runId: string;
  decisionType: string;
  result: string;
  confidence: number | null;
  outputJson: string;
  createdAt: string;
};

type WorkflowDispatch = {
  id: string;
  runId: string;
  targetSystem: string;
  endpoint: string | null;
  status: WorkflowDispatchStatus;
  payloadJson: string;
  responseJson: string | null;
  error: string | null;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  lastAttemptAt: string | null;
  createdAt: string;
  updatedAt: string;
  dispatchedAt: string | null;
};

type WorkflowSource = {
  id: string;
  runId: string;
  sourceType: string;
  sourceRef: string;
  payloadJson: string;
  createdAt: string;
};

type WorkflowDecisionPayload = {
  action: string;
  destination: string;
  confidence: number;
  rationale: string;
  requiresHumanApproval: boolean;
};

type DispatchPolicyOutcome = "allow" | "warn" | "deny" | "require_approval";
type AgenticMode = "disabled" | "bounded";
type AiAnalysisMode = "deterministic" | "llm_assisted";
type AiLlmProvider = "none" | "openai" | "azure_openai" | "anthropic" | "custom";

type DispatchGuardrailContext = {
  decisionSource: "deterministic" | "agent";
  effectiveDecisionSource: "deterministic" | "agent";
  fallbackApplied: boolean;
  fallbackReason: string | null;
  agenticMode: AgenticMode;
  minimumAgentConfidence: number;
  highRiskDetected: boolean;
  requiresApproval: boolean;
  approvalRequestId: string | null;
};

type AiWorkflowSettings = {
  enabled: boolean;
  analysisMode: AiAnalysisMode;
  llmProvider: AiLlmProvider;
  llmModel: string;
  llmBaseUrl: string | null;
  llmApiKeyRef: string | null;
  temperature: number;
  topP: number;
  maxTokens: number;
  briefValidationPrompt: string;
  updatedAt: string;
};

type BriefAnalysisResult = {
  summary: string;
  completenessScore: number;
  missingFields: string[];
  warnings: string[];
  recommendedMode: "automated" | "manual";
  nextStage: "stage_a_rework" | "stage_b_ready";
  parsed: {
    campaignName: string | null;
    campaignObjective: string | null;
    dates: string | null;
    targetAudience: string | null;
    locations: string[];
    keyMessaging: string | null;
    ctas: string[];
    assetTier: string | null;
    requiredFormats: string[];
    deadlines: string | null;
    mainSponsor: string | null;
  };
  llm: {
    mode: AiAnalysisMode;
    enabled: boolean;
    provider: AiLlmProvider;
    model: string;
    fallbackReason: string | null;
  };
};

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const asAiAnalysisMode = (value: unknown): AiAnalysisMode =>
  String(value ?? "")
    .trim()
    .toLowerCase() === "llm_assisted"
    ? "llm_assisted"
    : "deterministic";

const asAiLlmProvider = (value: unknown): AiLlmProvider => {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  if (normalized === "openai") {
    return "openai";
  }
  if (normalized === "azure_openai" || normalized === "azure-openai") {
    return "azure_openai";
  }
  if (normalized === "anthropic") {
    return "anthropic";
  }
  if (normalized === "custom") {
    return "custom";
  }
  return "none";
};

const defaultBriefValidationPrompt =
  "Validate campaign brief completeness and identify missing mandatory fields before concept generation.";

const readSettingsFromEnv = (): AiWorkflowSettings => {
  const now = new Date().toISOString();
  const model = asString(process.env.AI_WORKFLOWS_LLM_MODEL) ?? "gpt-4.1-mini";
  const maxTokens = asNumber(process.env.AI_WORKFLOWS_LLM_MAX_TOKENS) ?? 1200;
  const temperature = asNumber(process.env.AI_WORKFLOWS_LLM_TEMPERATURE) ?? 0.1;
  const topP = asNumber(process.env.AI_WORKFLOWS_LLM_TOP_P) ?? 1;

  return {
    enabled: asBoolean(process.env.AI_WORKFLOWS_LLM_ENABLED, false),
    analysisMode: asAiAnalysisMode(process.env.AI_WORKFLOWS_ANALYSIS_MODE),
    llmProvider: asAiLlmProvider(process.env.AI_WORKFLOWS_LLM_PROVIDER),
    llmModel: model,
    llmBaseUrl: asString(process.env.AI_WORKFLOWS_LLM_BASE_URL),
    llmApiKeyRef: asString(process.env.AI_WORKFLOWS_LLM_API_KEY_REF),
    temperature: clamp(temperature, 0, 2),
    topP: clamp(topP, 0, 1),
    maxTokens: clamp(Math.floor(maxTokens), 128, 8192),
    briefValidationPrompt: asString(process.env.AI_WORKFLOWS_BRIEF_PROMPT) ?? defaultBriefValidationPrompt,
    updatedAt: now,
  };
};

const mergeSettings = (base: AiWorkflowSettings, candidate: unknown): AiWorkflowSettings => {
  if (!isRecord(candidate)) {
    return base;
  }

  const hasOwn = (key: string): boolean => Object.prototype.hasOwnProperty.call(candidate, key);
  const temperature = asNumber(candidate.temperature);
  const topP = asNumber(candidate.topP);
  const maxTokens = asNumber(candidate.maxTokens);

  return {
    enabled: typeof candidate.enabled === "boolean" ? candidate.enabled : base.enabled,
    analysisMode: candidate.analysisMode ? asAiAnalysisMode(candidate.analysisMode) : base.analysisMode,
    llmProvider: candidate.llmProvider ? asAiLlmProvider(candidate.llmProvider) : base.llmProvider,
    llmModel: asString(candidate.llmModel) ?? base.llmModel,
    llmBaseUrl: hasOwn("llmBaseUrl") ? asString(candidate.llmBaseUrl) : base.llmBaseUrl,
    llmApiKeyRef: hasOwn("llmApiKeyRef") ? asString(candidate.llmApiKeyRef) : base.llmApiKeyRef,
    temperature: temperature === null ? base.temperature : clamp(temperature, 0, 2),
    topP: topP === null ? base.topP : clamp(topP, 0, 1),
    maxTokens: maxTokens === null ? base.maxTokens : clamp(Math.floor(maxTokens), 128, 8192),
    briefValidationPrompt: asString(candidate.briefValidationPrompt) ?? base.briefValidationPrompt,
    updatedAt: new Date().toISOString(),
  };
};

const stringValueFromAliases = (source: Record<string, unknown>, aliases: string[]): string | null => {
  for (const key of aliases) {
    const raw = source[key];
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed.length > 0) {
        return trimmed;
      }
    }
  }
  return null;
};

const arrayValueFromAliases = (source: Record<string, unknown>, aliases: string[]): string[] => {
  for (const key of aliases) {
    const raw = source[key];
    if (Array.isArray(raw)) {
      const normalized = raw
        .map((value) => (typeof value === "string" ? value.trim() : ""))
        .filter((value) => value.length > 0);
      if (normalized.length > 0) {
        return normalized;
      }
    }
    if (typeof raw === "string" && raw.trim().length > 0) {
      const normalized = raw
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value.length > 0);
      if (normalized.length > 0) {
        return normalized;
      }
    }
  }
  return [];
};

const analyzeBrief = (inputBrief: unknown, settings: AiWorkflowSettings): BriefAnalysisResult => {
  const root = isRecord(inputBrief)
    ? isRecord(inputBrief.brief)
      ? (inputBrief.brief as Record<string, unknown>)
      : inputBrief
    : {};

  const parsed = {
    campaignName: stringValueFromAliases(root, ["campaignName", "campaign_name", "name", "title"]),
    campaignObjective: stringValueFromAliases(root, ["campaignObjective", "campaign_objective", "objective"]),
    dates: stringValueFromAliases(root, ["dates", "dateRange", "campaignDates"]),
    targetAudience: stringValueFromAliases(root, ["targetAudience", "target_audience", "audience"]),
    locations: arrayValueFromAliases(root, ["locations", "location"]),
    keyMessaging: stringValueFromAliases(root, ["keyMessaging", "key_messages", "messaging"]),
    ctas: arrayValueFromAliases(root, ["ctas", "cta", "callsToAction"]),
    assetTier: stringValueFromAliases(root, ["assetTier", "asset_tier", "tier"]),
    requiredFormats: arrayValueFromAliases(root, ["requiredFormats", "formats", "assetFormats"]),
    deadlines: stringValueFromAliases(root, ["deadlines", "deadline"]),
    mainSponsor: stringValueFromAliases(root, ["mainSponsor", "sponsor"]),
  };

  const missingFields: string[] = [];
  if (!parsed.campaignName) missingFields.push("campaignName");
  if (!parsed.campaignObjective) missingFields.push("campaignObjective");
  if (!parsed.dates) missingFields.push("dates");
  if (!parsed.targetAudience) missingFields.push("targetAudience");
  if (parsed.locations.length < 1) missingFields.push("locations");
  if (!parsed.keyMessaging) missingFields.push("keyMessaging");
  if (parsed.ctas.length < 1) missingFields.push("ctas");
  if (!parsed.assetTier) missingFields.push("assetTier");
  if (parsed.requiredFormats.length < 1) missingFields.push("requiredFormats");
  if (!parsed.deadlines) missingFields.push("deadlines");

  const warnings: string[] = [];
  if (!parsed.mainSponsor) {
    warnings.push("mainSponsor not provided (optional).");
  }
  const tier = String(parsed.assetTier ?? "").trim().toLowerCase();
  if (tier && !["bronze", "silver", "gold", "platinum", "diamond"].includes(tier)) {
    warnings.push(`assetTier '${parsed.assetTier}' is not a known tier.`);
  }
  if (tier === "gold" || tier === "platinum" || tier === "diamond") {
    warnings.push("High tier campaign detected: designer concept path is recommended.");
  }

  const requiredCount = 10;
  const presentCount = requiredCount - missingFields.length;
  const completenessScore = Math.round((presentCount / requiredCount) * 100);
  const recommendedMode = tier === "bronze" || tier === "silver" ? "automated" : "manual";
  const nextStage = missingFields.length > 0 ? "stage_a_rework" : "stage_b_ready";

  const llmEnabled = settings.enabled && settings.analysisMode === "llm_assisted" && settings.llmProvider !== "none";
  const llmFallbackReason = llmEnabled ? "llm_runtime_not_configured_using_deterministic_fallback" : null;

  return {
    summary:
      missingFields.length > 0
        ? `Brief incomplete: ${missingFields.length} mandatory field(s) missing.`
        : "Brief complete and ready for Stage B.",
    completenessScore,
    missingFields,
    warnings,
    recommendedMode,
    nextStage,
    parsed,
    llm: {
      mode: settings.analysisMode,
      enabled: llmEnabled,
      provider: settings.llmProvider,
      model: settings.llmModel,
      fallbackReason: llmFallbackReason,
    },
  };
};

const asAgenticMode = (value: string | undefined): AgenticMode => {
  if (value?.trim().toLowerCase() === "bounded") {
    return "bounded";
  }
  return "disabled";
};

const readGuardrailSettings = () => {
  const rawThreshold = Number(process.env.AI_WORKFLOWS_AGENT_MIN_CONFIDENCE ?? "0.8");
  return {
    agenticMode: asAgenticMode(process.env.AI_WORKFLOWS_AGENTIC_MODE),
    minimumAgentConfidence:
      Number.isFinite(rawThreshold) && rawThreshold >= 0 && rawThreshold <= 1 ? rawThreshold : 0.8,
    requireApprovalForHighRisk: asBoolean(process.env.AI_WORKFLOWS_REQUIRE_APPROVAL_FOR_HIGH_RISK, true),
  };
};

const isHighRiskDispatch = (input: {
  targetSystem: string;
  endpoint: string | null;
  payload: unknown;
  decision: WorkflowDecisionPayload;
}): boolean => {
  const target = input.targetSystem.toLowerCase();
  const endpoint = (input.endpoint ?? "").toLowerCase();
  const payload = isRecord(input.payload) ? input.payload : {};

  const booleanFlag = (key: string): boolean => payload[key] === true;
  const endpointLooksDangerous =
    endpoint.includes("prod") ||
    endpoint.includes("production") ||
    endpoint.includes("deploy") ||
    endpoint.includes("config") ||
    endpoint.includes("delete") ||
    endpoint.includes("destroy");

  return (
    input.decision.requiresHumanApproval ||
    target.includes("prod") ||
    target.includes("production") ||
    target.includes("live") ||
    endpointLooksDangerous ||
    booleanFlag("destructive") ||
    booleanFlag("production") ||
    booleanFlag("configWrite")
  );
};

const asRunStatus = (value: unknown): WorkflowRunStatus | null => {
  if (
    value === "queued" ||
    value === "running" ||
    value === "completed" ||
    value === "failed" ||
    value === "requires_review"
  ) {
    return value;
  }
  return null;
};

const parseDecisionPayload = (
  candidate: unknown,
): { ok: true; value: WorkflowDecisionPayload } | { ok: false; error: string } => {
  const parsed = (() => {
    if (typeof candidate === "string") {
      try {
        return JSON.parse(candidate) as unknown;
      } catch {
        return null;
      }
    }
    return candidate;
  })();

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Decision output must be a JSON object" };
  }

  const decision = parsed as Partial<WorkflowDecisionPayload>;
  if (typeof decision.action !== "string" || decision.action.trim().length < 1) {
    return { ok: false, error: "Decision action must be a non-empty string" };
  }
  if (typeof decision.destination !== "string" || decision.destination.trim().length < 1) {
    return { ok: false, error: "Decision destination must be a non-empty string" };
  }
  if (
    typeof decision.confidence !== "number" ||
    Number.isNaN(decision.confidence) ||
    decision.confidence < 0 ||
    decision.confidence > 1
  ) {
    return { ok: false, error: "Decision confidence must be a number between 0 and 1" };
  }
  if (typeof decision.rationale !== "string" || decision.rationale.trim().length < 1) {
    return { ok: false, error: "Decision rationale must be a non-empty string" };
  }
  if (typeof decision.requiresHumanApproval !== "boolean") {
    return { ok: false, error: "Decision requiresHumanApproval must be a boolean" };
  }

  return {
    ok: true,
    value: {
      action: decision.action.trim(),
      destination: decision.destination.trim(),
      confidence: decision.confidence,
      rationale: decision.rationale.trim(),
      requiresHumanApproval: decision.requiresHumanApproval,
    },
  };
};

class SqliteAiWorkflowsStore {
  private readonly db: DatabaseSync;
  private readonly runEventStore: WorkflowRunEventStore;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_runs (
        id TEXT PRIMARY KEY,
        trigger_type TEXT NOT NULL,
        workflow_key TEXT NOT NULL,
        status TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        idempotency_key TEXT,
        input_json TEXT NOT NULL,
        decision_json TEXT,
        error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_workflow_runs_created_at ON workflow_runs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_workflow_runs_status ON workflow_runs(status);
      CREATE INDEX IF NOT EXISTS idx_workflow_runs_idempotency ON workflow_runs(idempotency_key);

      CREATE TABLE IF NOT EXISTS workflow_steps (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        step_name TEXT NOT NULL,
        status TEXT NOT NULL,
        sequence_no INTEGER NOT NULL,
        detail_json TEXT,
        error TEXT,
        started_at TEXT,
        finished_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_workflow_steps_run_id_sequence ON workflow_steps(run_id, sequence_no);

      CREATE TABLE IF NOT EXISTS workflow_decisions (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        decision_type TEXT NOT NULL,
        result TEXT NOT NULL,
        confidence REAL,
        output_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_workflow_decisions_run_id ON workflow_decisions(run_id);

      CREATE TABLE IF NOT EXISTS workflow_dispatches (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        target_system TEXT NOT NULL,
        endpoint TEXT,
        status TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        response_json TEXT,
        error TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        next_retry_at TEXT,
        last_attempt_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        dispatched_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_workflow_dispatches_run_id ON workflow_dispatches(run_id);

      CREATE TABLE IF NOT EXISTS workflow_sources (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        source_type TEXT NOT NULL,
        source_ref TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_workflow_sources_run_id ON workflow_sources(run_id);

      CREATE TABLE IF NOT EXISTS ai_workflow_settings (
        id TEXT PRIMARY KEY,
        settings_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_workflow_run_events (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        step_id TEXT,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES workflow_runs(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_ai_workflow_run_events_run_id
        ON ai_workflow_run_events(run_id, created_at DESC);
    `);
    this.runEventStore = createSqliteWorkflowRunEventStore({
      db: this.db,
      tableName: "ai_workflow_run_events",
      idPrefix: "wf_event",
    });
    this.ensureDispatchColumns();
  }

  private ensureDispatchColumns() {
    const rows = this.db
      .prepare("PRAGMA table_info(workflow_dispatches)")
      .all() as Array<{ name: string }>;
    const existing = new Set(rows.map((row) => String(row.name)));

    if (!existing.has("attempts")) {
      this.db.exec("ALTER TABLE workflow_dispatches ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");
    }
    if (!existing.has("max_attempts")) {
      this.db.exec("ALTER TABLE workflow_dispatches ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 3");
    }
    if (!existing.has("next_retry_at")) {
      this.db.exec("ALTER TABLE workflow_dispatches ADD COLUMN next_retry_at TEXT");
    }
    if (!existing.has("last_attempt_at")) {
      this.db.exec("ALTER TABLE workflow_dispatches ADD COLUMN last_attempt_at TEXT");
    }
  }

  private recordWorkflowEvent(input: {
    runId: string;
    correlationId: string;
    message: "workflow.triggered" | "workflow.assessed" | "workflow.dispatched" | "workflow.failed";
    statusCode: number;
    payload: Record<string, unknown>;
    level?: "info" | "warn" | "error";
  }) {
    const now = new Date().toISOString();
    try {
      this.db
        .prepare(
          `
            INSERT INTO app_logs (
              id, timestamp, level, direction, source, path, method, status_code,
              correlation_id, trace_id, actor_user_id, actor_email, message, payload
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
        )
        .run(
          `log_${randomUUID()}`,
          now,
          input.level ?? "info",
          "internal",
          "plugin.ai-workflows",
          `/plugin/ai-workflows/runs/${input.runId}`,
          "INTERNAL",
          input.statusCode,
          input.correlationId,
          `trace_${randomUUID()}`,
          null,
          null,
          input.message,
          JSON.stringify({
            runId: input.runId,
            ...input.payload,
            recordedAt: now,
          }),
        );
    } catch {
      // Logging is non-critical to workflow execution.
    }
  }

  recordRunEvent(input: {
    runId: string;
    correlationId: string;
    eventType: WorkflowRunEventType;
    stepId?: string | null;
    payload: Record<string, unknown>;
  }) {
    this.runEventStore.record({
      runId: input.runId,
      correlationId: input.correlationId,
      eventType: input.eventType,
      stepId: input.stepId,
      payload: input.payload,
    });
  }

  listRunEvents(runId: string, limit: number): WorkflowRunEventRecord[] {
    return this.runEventStore.list(runId, limit);
  }

  recordDispatchGuardrailStep(runId: string, context: DispatchGuardrailContext) {
    const now = new Date().toISOString();
    const sequenceRow = this.db
      .prepare("SELECT COALESCE(MAX(sequence_no), 0) AS maxSeq FROM workflow_steps WHERE run_id = ?")
      .get(runId) as { maxSeq?: number } | undefined;
    const sequenceNo = Number(sequenceRow?.maxSeq ?? 0) + 1;

    this.db
      .prepare(
        `
          INSERT INTO workflow_steps (
            id, run_id, step_name, status, sequence_no, detail_json, error, started_at, finished_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
        `,
      )
      .run(
        `step_${randomUUID()}`,
        runId,
        "dispatch_guardrails",
        "completed",
        sequenceNo,
        JSON.stringify(context),
        now,
        now,
        now,
      );
  }

  hasApprovedDispatchRequest(input: {
    approvalRequestId: string;
    runId: string;
    targetSystem: string;
  }): boolean {
    try {
      const row = this.db
        .prepare(
          `
            SELECT id, metadata
            FROM approval_requests
            WHERE id = ?
              AND status = 'approved'
              AND resource_type = 'ai_workflow_dispatch'
              AND resource_id = ?
              AND action = 'dispatch'
            LIMIT 1
          `,
        )
        .get(input.approvalRequestId, input.runId) as { id: string; metadata: string } | undefined;
      if (!row) {
        return false;
      }
      try {
        const metadata = JSON.parse(row.metadata) as unknown;
        if (isRecord(metadata) && typeof metadata.targetSystem === "string") {
          return metadata.targetSystem.trim().toLowerCase() === input.targetSystem.toLowerCase();
        }
      } catch {
        // Fallback: treat missing/invalid metadata as compatible once request-level checks pass.
      }
      return true;
    } catch {
      return false;
    }
  }

  evaluateDispatchPolicy(run: WorkflowRun, targetSystem: string): {
    outcome: DispatchPolicyOutcome;
    matchedRuleIds: string[];
    matchedRuleNames: string[];
  } {
    try {
      const rows = this.db
        .prepare(
          `
            SELECT id, name, conditions, actions, priority
            FROM policy_rules
            WHERE status = 'active'
            ORDER BY priority DESC, created_at DESC
          `,
        )
        .all() as Array<{
          id: string;
          name: string;
          conditions: string;
          actions: string;
          priority: number;
        }>;

      let outcome: DispatchPolicyOutcome = "allow";
      const matchedRuleIds: string[] = [];
      const matchedRuleNames: string[] = [];

      for (const row of rows) {
        const conditionsRaw = JSON.parse(row.conditions) as Record<string, unknown>;
        const actionsRaw = JSON.parse(row.actions) as unknown;
        const actions = Array.isArray(actionsRaw)
          ? actionsRaw.filter((value): value is string => typeof value === "string")
          : [];

        const conditionResourceType = typeof conditionsRaw.resourceType === "string" ? conditionsRaw.resourceType : "";
        const conditionWorkflowKey = typeof conditionsRaw.workflowKey === "string" ? conditionsRaw.workflowKey : "";
        const conditionAction = typeof conditionsRaw.action === "string" ? conditionsRaw.action : "";
        const conditionTargetSystem = typeof conditionsRaw.targetSystem === "string" ? conditionsRaw.targetSystem : "";

        const matches =
          (!conditionResourceType || conditionResourceType === "ai_workflow_dispatch") &&
          (!conditionWorkflowKey || conditionWorkflowKey === run.workflowKey) &&
          (!conditionAction || conditionAction === "dispatch") &&
          (!conditionTargetSystem || conditionTargetSystem === targetSystem);

        if (!matches) {
          continue;
        }

        matchedRuleIds.push(row.id);
        matchedRuleNames.push(row.name);

        if (actions.includes("deny")) {
          outcome = "deny";
          break;
        }
        if (actions.includes("require_approval")) {
          outcome = "require_approval";
          continue;
        }
        if (actions.includes("warn") || actions.includes("audit")) {
          if (outcome === "allow") {
            outcome = "warn";
          }
        }
      }

      return { outcome, matchedRuleIds, matchedRuleNames };
    } catch {
      return { outcome: "allow", matchedRuleIds: [], matchedRuleNames: [] };
    }
  }

  recordPolicyBlock(
    run: WorkflowRun,
    targetSystem: string,
    policyDecision: { outcome: DispatchPolicyOutcome; matchedRuleIds: string[]; matchedRuleNames: string[] },
  ) {
    this.recordWorkflowEvent({
      runId: run.id,
      correlationId: run.correlationId,
      message: "workflow.failed",
      statusCode: policyDecision.outcome === "deny" ? 403 : 202,
      level: policyDecision.outcome === "deny" ? "error" : "warn",
      payload: {
        reason: "policy_gate",
        targetSystem,
        policy: policyDecision,
      },
    });
  }

  listRuns(input: { status?: WorkflowRunStatus; limit: number }): WorkflowRun[] {
    let query = `
      SELECT
        id,
        trigger_type AS triggerType,
        workflow_key AS workflowKey,
        status,
        correlation_id AS correlationId,
        idempotency_key AS idempotencyKey,
        input_json AS inputJson,
        decision_json AS decisionJson,
        error,
        created_at AS createdAt,
        updated_at AS updatedAt,
        started_at AS startedAt,
        finished_at AS finishedAt
      FROM workflow_runs
      WHERE 1=1
    `;

    const params: string[] = [];
    if (input.status) {
      query += " AND status = ?";
      params.push(input.status);
    }

    query += " ORDER BY created_at DESC LIMIT ?";
    params.push(String(input.limit));

    return this.db.prepare(query).all(...params) as WorkflowRun[];
  }

  getRun(id: string): WorkflowRun | null {
    return (this.db
      .prepare(
        `
          SELECT
            id,
            trigger_type AS triggerType,
            workflow_key AS workflowKey,
            status,
            correlation_id AS correlationId,
            idempotency_key AS idempotencyKey,
            input_json AS inputJson,
            decision_json AS decisionJson,
            error,
            created_at AS createdAt,
            updated_at AS updatedAt,
            started_at AS startedAt,
            finished_at AS finishedAt
          FROM workflow_runs
          WHERE id = ?
        `,
      )
      .get(id) as WorkflowRun | undefined) ?? null;
  }

  private listRunSteps(runId: string): WorkflowStep[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            run_id AS runId,
            step_name AS stepName,
            status,
            sequence_no AS sequenceNo,
            detail_json AS detailJson,
            error,
            started_at AS startedAt,
            finished_at AS finishedAt,
            created_at AS createdAt
          FROM workflow_steps
          WHERE run_id = ?
          ORDER BY sequence_no ASC
        `,
      )
      .all(runId) as WorkflowStep[];
  }

  private listRunDecisions(runId: string): WorkflowDecision[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            run_id AS runId,
            decision_type AS decisionType,
            result,
            confidence,
            output_json AS outputJson,
            created_at AS createdAt
          FROM workflow_decisions
          WHERE run_id = ?
          ORDER BY created_at ASC
        `,
      )
      .all(runId) as WorkflowDecision[];
  }

  private listRunDispatches(runId: string): WorkflowDispatch[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            run_id AS runId,
            target_system AS targetSystem,
            endpoint,
            status,
            payload_json AS payloadJson,
            response_json AS responseJson,
            error,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_attempt_at AS lastAttemptAt,
            created_at AS createdAt,
            updated_at AS updatedAt,
            dispatched_at AS dispatchedAt
          FROM workflow_dispatches
          WHERE run_id = ?
          ORDER BY created_at DESC
        `,
      )
      .all(runId) as WorkflowDispatch[];
  }

  private getDispatch(id: string): WorkflowDispatch | null {
    return (this.db
      .prepare(
        `
          SELECT
            id,
            run_id AS runId,
            target_system AS targetSystem,
            endpoint,
            status,
            payload_json AS payloadJson,
            response_json AS responseJson,
            error,
            attempts,
            max_attempts AS maxAttempts,
            next_retry_at AS nextRetryAt,
            last_attempt_at AS lastAttemptAt,
            created_at AS createdAt,
            updated_at AS updatedAt,
            dispatched_at AS dispatchedAt
          FROM workflow_dispatches
          WHERE id = ?
        `,
      )
      .get(id) as WorkflowDispatch | undefined) ?? null;
  }

  private listRunSources(runId: string): WorkflowSource[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            run_id AS runId,
            source_type AS sourceType,
            source_ref AS sourceRef,
            payload_json AS payloadJson,
            created_at AS createdAt
          FROM workflow_sources
          WHERE run_id = ?
          ORDER BY created_at ASC
        `,
      )
      .all(runId) as WorkflowSource[];
  }

  getRunDetail(id: string): {
    run: WorkflowRun;
    steps: WorkflowStep[];
    decisions: WorkflowDecision[];
    dispatches: WorkflowDispatch[];
    sources: WorkflowSource[];
  } | null {
    const run = this.getRun(id);
    if (!run) {
      return null;
    }

    return {
      run,
      steps: this.listRunSteps(id),
      decisions: this.listRunDecisions(id),
      dispatches: this.listRunDispatches(id),
      sources: this.listRunSources(id),
    };
  }

  private insertRunBase(input: {
    triggerType: string;
    workflowKey: string;
    status: WorkflowRunStatus;
    inputJson: string;
    idempotencyKey: string | null;
    correlationId: string;
  }): WorkflowRun {
    const now = new Date().toISOString();
    const run: WorkflowRun = {
      id: `wf_${randomUUID()}`,
      triggerType: input.triggerType,
      workflowKey: input.workflowKey,
      status: input.status,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      inputJson: input.inputJson,
      decisionJson: null,
      error: null,
      createdAt: now,
      updatedAt: now,
      startedAt: now,
      finishedAt: input.status === "completed" ? now : null,
    };

    this.db
      .prepare(
        `
          INSERT INTO workflow_runs (
            id, trigger_type, workflow_key, status, correlation_id, idempotency_key, input_json,
            decision_json, error, created_at, updated_at, started_at, finished_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        run.id,
        run.triggerType,
        run.workflowKey,
        run.status,
        run.correlationId,
        run.idempotencyKey,
        run.inputJson,
        run.decisionJson,
        run.error,
        run.createdAt,
        run.updatedAt,
        run.startedAt,
        run.finishedAt,
      );

    return run;
  }

  private seedDecisionFlow(runId: string): WorkflowDecisionPayload {
    const now = new Date().toISOString();
    const steps: Array<{
      stepName: string;
      status: WorkflowStepStatus;
      sequenceNo: number;
      detailJson: string;
    }> = [
      {
        stepName: "trigger_received",
        status: "completed",
        sequenceNo: 1,
        detailJson: JSON.stringify({ summary: "Instruction trigger accepted." }),
      },
      {
        stepName: "rag_retrieval",
        status: "completed",
        sequenceNo: 2,
        detailJson: JSON.stringify({ summary: "Context loaded from RAG snapshot." }),
      },
      {
        stepName: "rule_evaluation",
        status: "completed",
        sequenceNo: 3,
        detailJson: JSON.stringify({ policy: "deterministic", outcome: "allow" }),
      },
      {
        stepName: "model_assessment",
        status: "completed",
        sequenceNo: 4,
        detailJson: JSON.stringify({ model: "scaffold", confidence: 0.78 }),
      },
    ];

    for (const step of steps) {
      this.db
        .prepare(
          `
            INSERT INTO workflow_steps (
              id, run_id, step_name, status, sequence_no, detail_json, error, started_at, finished_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
          `,
        )
        .run(
          `step_${randomUUID()}`,
          runId,
          step.stepName,
          step.status,
          step.sequenceNo,
          step.detailJson,
          now,
          now,
          now,
        );
    }

    const decisionCandidate: WorkflowDecisionPayload = {
      action: "dispatch_to_indesign",
      destination: "indesign",
      confidence: 0.78,
      rationale: "Seeded deterministic decision from workflow scaffold.",
      requiresHumanApproval: false,
    };
    const validatedDecision = parseDecisionPayload(decisionCandidate);
    if (!validatedDecision.ok) {
      throw new Error(`Invalid seeded decision payload: ${validatedDecision.error}`);
    }
    const decision = validatedDecision.value;

    this.db
      .prepare(
        `
          INSERT INTO workflow_decisions (
            id, run_id, decision_type, result, confidence, output_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `decision_${randomUUID()}`,
        runId,
        "dispatch",
        "approved",
        decision.confidence,
        JSON.stringify(decision),
        now,
      );

    this.db
      .prepare(
        `
          UPDATE workflow_runs
          SET status = 'requires_review', decision_json = ?, updated_at = ?, finished_at = ?
          WHERE id = ?
        `,
      )
      .run(JSON.stringify(decision), now, now, runId);

    return decision;
  }

  private insertSource(input: {
    runId: string;
    sourceType: string;
    sourceRef: string;
    payloadJson: string;
  }) {
    this.db
      .prepare(
        `
          INSERT INTO workflow_sources (
            id, run_id, source_type, source_ref, payload_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `source_${randomUUID()}`,
        input.runId,
        input.sourceType,
        input.sourceRef,
        input.payloadJson,
        new Date().toISOString(),
      );
  }

  private findRunByIdempotencyKey(idempotencyKey: string): WorkflowRun | null {
    return (this.db
      .prepare(
        `
          SELECT
            id,
            trigger_type AS triggerType,
            workflow_key AS workflowKey,
            status,
            correlation_id AS correlationId,
            idempotency_key AS idempotencyKey,
            input_json AS inputJson,
            decision_json AS decisionJson,
            error,
            created_at AS createdAt,
            updated_at AS updatedAt,
            started_at AS startedAt,
            finished_at AS finishedAt
          FROM workflow_runs
          WHERE idempotency_key = ?
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get(idempotencyKey) as WorkflowRun | undefined) ?? null;
  }

  createRun(input: {
    triggerType: string;
    workflowKey: string;
    inputJson: string;
    idempotencyKey: string | null;
    sourceType?: string;
    sourceRef?: string;
  }): WorkflowRun {
    if (input.idempotencyKey) {
      const existing = this.findRunByIdempotencyKey(input.idempotencyKey);
      if (existing) {
        return existing;
      }
    }

    const run = this.insertRunBase({
      triggerType: input.triggerType,
      workflowKey: input.workflowKey,
      status: "running",
      inputJson: input.inputJson,
      idempotencyKey: input.idempotencyKey,
      correlationId: `corr_${randomUUID()}`,
    });

    if (input.sourceType && input.sourceRef) {
      this.insertSource({
        runId: run.id,
        sourceType: input.sourceType,
        sourceRef: input.sourceRef,
        payloadJson: input.inputJson,
      });
    }

    const decision = this.seedDecisionFlow(run.id);
    const created = this.getRun(run.id) as WorkflowRun;

    this.recordWorkflowEvent({
      runId: created.id,
      correlationId: created.correlationId,
      message: "workflow.triggered",
      statusCode: 201,
      payload: {
        triggerType: created.triggerType,
        workflowKey: created.workflowKey,
        idempotencyKey: created.idempotencyKey,
      },
    });

    this.recordWorkflowEvent({
      runId: created.id,
      correlationId: created.correlationId,
      message: "workflow.assessed",
      statusCode: 200,
      payload: {
        decision,
        status: created.status,
      },
    });
    this.recordRunEvent({
      runId: created.id,
      correlationId: created.correlationId,
      eventType: "trigger.received",
      payload: {
        triggerType: created.triggerType,
        workflowKey: created.workflowKey,
      },
    });
    this.recordRunEvent({
      runId: created.id,
      correlationId: created.correlationId,
      eventType: "trigger.normalized",
      payload: {
        input: JSON.parse(created.inputJson) as unknown,
      },
    });
    this.recordRunEvent({
      runId: created.id,
      correlationId: created.correlationId,
      eventType: "profile.resolved",
      payload: {
        workflowKey: created.workflowKey,
        profileId: "ai_workflows_default",
      },
    });
    this.recordRunEvent({
      runId: created.id,
      correlationId: created.correlationId,
      eventType: "workflow.step.started",
      stepId: "brief.assess",
      payload: {
        status: created.status,
      },
    });
    this.recordRunEvent({
      runId: created.id,
      correlationId: created.correlationId,
      eventType: "workflow.step.completed",
      stepId: "brief.assess",
      payload: {
        decision,
        status: created.status,
      },
    });

    return created;
  }

  replayRun(runId: string): WorkflowRun | null {
    const existing = this.getRun(runId);
    if (!existing) {
      return null;
    }

    const replayed = this.createRun({
      triggerType: "replay",
      workflowKey: existing.workflowKey,
      inputJson: existing.inputJson,
      idempotencyKey: null,
      sourceType: "replay",
      sourceRef: runId,
    });

    return replayed;
  }

  dispatchRun(input: {
    runId: string;
    targetSystem: string;
    endpoint?: string | null;
    payloadJson: string;
    maxAttempts: number;
  }): WorkflowDispatch | null {
    const run = this.getRun(input.runId);
    if (!run) {
      return null;
    }

    const now = new Date().toISOString();
    const dispatch: WorkflowDispatch = {
      id: `dispatch_${randomUUID()}`,
      runId: input.runId,
      targetSystem: input.targetSystem,
      endpoint: input.endpoint ?? null,
      status: "queued",
      payloadJson: input.payloadJson,
      responseJson: null,
      error: null,
      attempts: 0,
      maxAttempts: input.maxAttempts,
      nextRetryAt: null,
      lastAttemptAt: null,
      createdAt: now,
      updatedAt: now,
      dispatchedAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO workflow_dispatches (
            id, run_id, target_system, endpoint, status, payload_json, response_json,
            error, attempts, max_attempts, next_retry_at, last_attempt_at, created_at, updated_at, dispatched_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        dispatch.id,
        dispatch.runId,
        dispatch.targetSystem,
        dispatch.endpoint,
        dispatch.status,
        dispatch.payloadJson,
        dispatch.responseJson,
        dispatch.error,
        dispatch.attempts,
        dispatch.maxAttempts,
        dispatch.nextRetryAt,
        dispatch.lastAttemptAt,
        dispatch.createdAt,
        dispatch.updatedAt,
        dispatch.dispatchedAt,
      );
    const dispatchStep = createWorkflowStepExecutor({
      stepId: "dispatch",
      emitEvent: (event) => {
        this.recordRunEvent({
          runId: dispatch.runId,
          correlationId: run.correlationId,
          eventType: event.eventType,
          stepId: event.stepId,
          payload: event.payload,
        });
      },
    });
    dispatchStep.start({
      dispatchId: dispatch.id,
      targetSystem: dispatch.targetSystem,
      endpoint: dispatch.endpoint,
    });
    dispatchStep.actionDispatched({
      dispatchId: dispatch.id,
      targetSystem: dispatch.targetSystem,
      endpoint: dispatch.endpoint,
      attempts: dispatch.attempts,
      maxAttempts: dispatch.maxAttempts,
    });

    return this.attemptDispatch(dispatch.id);
  }

  attemptDispatch(dispatchId: string): WorkflowDispatch | null {
    const dispatch = this.getDispatch(dispatchId);
    if (!dispatch) {
      return null;
    }
    if (dispatch.status === "success" || dispatch.status === "dead_letter") {
      return dispatch;
    }

    const now = new Date().toISOString();
    const attempts = dispatch.attempts + 1;
    const maxAttempts = Math.max(1, dispatch.maxAttempts);
    const run = this.getRun(dispatch.runId);
    const correlationId = run?.correlationId ?? `corr_${dispatch.runId}`;

    let shouldFail = false;
    try {
      const parsed = JSON.parse(dispatch.payloadJson) as { simulateFailure?: boolean };
      shouldFail = parsed.simulateFailure === true;
    } catch {
      shouldFail = false;
    }

    if (shouldFail) {
      const exhausted = attempts >= maxAttempts;
      const backoffSeconds = Math.min(300, 2 ** attempts);
      const nextRetryAt = exhausted
        ? null
        : new Date(Date.now() + backoffSeconds * 1000).toISOString();
      this.db
        .prepare(
          `
            UPDATE workflow_dispatches
            SET
              status = ?,
              error = ?,
              attempts = ?,
              next_retry_at = ?,
              last_attempt_at = ?,
              updated_at = ?,
              response_json = NULL
            WHERE id = ?
          `,
        )
        .run(
          exhausted ? "dead_letter" : "failed",
          exhausted ? "Dispatch exhausted retries and moved to dead-letter." : "Dispatch failed. Backoff scheduled.",
          attempts,
          nextRetryAt,
          now,
          now,
          dispatchId,
        );
      const failedDispatch = this.getDispatch(dispatchId);
      const dispatchStep = createWorkflowStepExecutor({
        stepId: "dispatch",
        emitEvent: (event) => {
          this.recordRunEvent({
            runId: dispatch.runId,
            correlationId,
            eventType: event.eventType,
            stepId: event.stepId,
            payload: event.payload,
          });
        },
      });
      dispatchStep.finish(exhausted ? "failed" : "paused", {
        dispatchId: dispatch.id,
        status: exhausted ? "dead_letter" : "failed",
        attempts,
        maxAttempts,
        nextRetryAt,
      });
      this.recordWorkflowEvent({
        runId: dispatch.runId,
        correlationId,
        message: "workflow.failed",
        statusCode: exhausted ? 500 : 429,
        level: exhausted ? "error" : "warn",
        payload: {
          dispatchId: dispatch.id,
          targetSystem: dispatch.targetSystem,
          status: exhausted ? "dead_letter" : "failed",
          attempts,
          maxAttempts,
          nextRetryAt,
        },
      });
      return failedDispatch;
    }

    this.db
      .prepare(
        `
          UPDATE workflow_dispatches
          SET
            status = 'success',
            error = NULL,
            attempts = ?,
            next_retry_at = NULL,
            last_attempt_at = ?,
            updated_at = ?,
            response_json = ?
          WHERE id = ?
        `,
      )
      .run(
        attempts,
        now,
        now,
        JSON.stringify({ ok: true, acceptedAt: now }),
        dispatchId,
      );

    const successDispatch = this.getDispatch(dispatchId);
    const dispatchStep = createWorkflowStepExecutor({
      stepId: "dispatch",
      emitEvent: (event) => {
        this.recordRunEvent({
          runId: dispatch.runId,
          correlationId,
          eventType: event.eventType,
          stepId: event.stepId,
          payload: event.payload,
        });
      },
    });
    dispatchStep.complete({
      dispatchId: dispatch.id,
      targetSystem: dispatch.targetSystem,
      endpoint: dispatch.endpoint,
      attempts,
    });
    this.recordWorkflowEvent({
      runId: dispatch.runId,
      correlationId,
      message: "workflow.dispatched",
      statusCode: 200,
      payload: {
        dispatchId: dispatch.id,
        targetSystem: dispatch.targetSystem,
        endpoint: dispatch.endpoint,
        attempts,
      },
    });
    return successDispatch;
  }

  updateRunStatus(runId: string, status: WorkflowRunStatus): WorkflowRun | null {
    const existing = this.getRun(runId);
    if (!existing) {
      return null;
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE workflow_runs
          SET status = ?, updated_at = ?, finished_at = CASE WHEN ? IN ('completed', 'failed') THEN ? ELSE finished_at END
          WHERE id = ?
        `,
      )
      .run(status, now, status, now, runId);

    const updated = this.getRun(runId);
    if (updated && (status === "completed" || status === "failed" || status === "paused")) {
      this.recordRunEvent({
        runId: updated.id,
        correlationId: updated.correlationId,
        eventType: getWorkflowRunTerminalEventType(status),
        payload: {
          status,
        },
      });
    }
    return updated;
  }

  getSettings(): AiWorkflowSettings {
    const fromEnv = readSettingsFromEnv();
    const row = this.db
      .prepare(
        `
          SELECT settings_json AS settingsJson
          FROM ai_workflow_settings
          WHERE id = 'default'
          LIMIT 1
        `,
      )
      .get() as { settingsJson: string } | undefined;

    if (!row) {
      return fromEnv;
    }

    try {
      const parsed = JSON.parse(row.settingsJson) as unknown;
      return mergeSettings(fromEnv, parsed);
    } catch {
      return fromEnv;
    }
  }

  updateSettings(candidate: unknown): AiWorkflowSettings {
    const next = mergeSettings(this.getSettings(), candidate);
    this.db
      .prepare(
        `
          INSERT INTO ai_workflow_settings (id, settings_json, updated_at)
          VALUES ('default', ?, ?)
          ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at
        `,
      )
      .run(JSON.stringify(next), next.updatedAt);
    return next;
  }
}

const storesByPath = new Map<string, SqliteAiWorkflowsStore>();

const getStore = (sqlitePath: string): SqliteAiWorkflowsStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }

  const created = new SqliteAiWorkflowsStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const aiWorkflowContractRefs = {
  settings: {
    schema: "schema://ai-workflows/settings",
    version: "1.0.0",
  },
  trigger: {
    key: "trello.card.updated",
    inputSchema: {
      schema: "schema://ai-workflows/triggers/trello.card.updated.input",
      version: "1.0.0",
    },
  },
  actions: {
    analyzeBrief: {
      key: "briefs.analyze",
      inputSchema: {
        schema: "schema://ai-workflows/actions/briefs.analyze.input",
        version: "1.0.0",
      },
      outputSchema: {
        schema: "schema://ai-workflows/actions/briefs.analyze.output",
        version: "1.0.0",
      },
    },
    dispatchRun: {
      key: "runs.dispatch",
      inputSchema: {
        schema: "schema://ai-workflows/actions/runs.dispatch.input",
        version: "1.0.0",
      },
      outputSchema: {
        schema: "schema://ai-workflows/actions/runs.dispatch.output",
        version: "1.0.0",
      },
    },
  },
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/settings", context.guards.permission("aiworkflows:list"), (_req, res) => {
    const data = store.getSettings();
    res.json({
      ok: true,
      data,
      contract: {
        settingsSchema: aiWorkflowContractRefs.settings,
      },
    });
  });

  router.put("/settings", context.guards.permission("aiworkflows:update"), (req, res) => {
    const data = store.updateSettings(req.body ?? {});
    res.json({
      ok: true,
      data,
      contract: {
        settingsSchema: aiWorkflowContractRefs.settings,
      },
    });
  });

  router.post("/briefs/analyze", context.guards.permission("aiworkflows:create"), (req, res) => {
    const brief = req.body?.brief;
    if (!isRecord(brief) && !isRecord(brief?.brief)) {
      res.status(400).json({ ok: false, error: "brief object is required" });
      return;
    }
    const settings = store.getSettings();
    const data = analyzeBrief(brief, settings);
    res.json({
      ok: true,
      data,
      contract: {
        action: aiWorkflowContractRefs.actions.analyzeBrief,
      },
    });
  });

  router.post("/triggers/trello", context.guards.permission("aiworkflows:create"), (req, res) => {
    const boardId = typeof req.body?.boardId === "string" ? req.body.boardId.trim() : "";
    const cardId = typeof req.body?.cardId === "string" ? req.body.cardId.trim() : "";
    const instruction = typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";
    const brief = isRecord(req.body?.brief) ? req.body.brief : null;
    const analyzeBeforeRun = req.body?.analyzeBrief !== false;
    const idempotencyKey =
      typeof req.body?.idempotencyKey === "string" && req.body.idempotencyKey.trim().length > 0
        ? req.body.idempotencyKey.trim()
        : null;

    if (!boardId || !cardId || !instruction) {
      res.status(400).json({ ok: false, error: "boardId, cardId, and instruction are required" });
      return;
    }

    const analysis = brief && analyzeBeforeRun ? analyzeBrief(brief, store.getSettings()) : null;
    const run = store.createRun({
      triggerType: "trello",
      workflowKey: "trello_to_design_pipeline",
      inputJson: JSON.stringify({
        boardId,
        cardId,
        instruction,
        trigger: "trello",
        brief,
        briefAnalysis: analysis,
      }),
      idempotencyKey,
      sourceType: "trello",
      sourceRef: cardId,
    });

    res.status(201).json({
      ok: true,
      data: run,
      analysis,
      contract: {
        trigger: aiWorkflowContractRefs.trigger,
        action: aiWorkflowContractRefs.actions.analyzeBrief,
      },
    });
  });

  router.post("/runs", context.guards.permission("aiworkflows:create"), (req, res) => {
    const workflowKey = typeof req.body?.workflowKey === "string" ? req.body.workflowKey.trim() : "";
    const triggerType = typeof req.body?.triggerType === "string" ? req.body.triggerType.trim() : "api";
    const input = req.body?.input;
    const idempotencyKey =
      typeof req.body?.idempotencyKey === "string" && req.body.idempotencyKey.trim().length > 0
        ? req.body.idempotencyKey.trim()
        : null;

    if (!workflowKey) {
      res.status(400).json({ ok: false, error: "workflowKey is required" });
      return;
    }

    const run = store.createRun({
      triggerType,
      workflowKey,
      inputJson: JSON.stringify(input ?? {}),
      idempotencyKey,
      sourceType: "api",
      sourceRef: workflowKey,
    });

    res.status(201).json({ ok: true, data: run });
  });

  router.get("/runs", context.guards.permission("aiworkflows:list"), (req, res) => {
    const statusRaw = typeof req.query.status === "string" ? req.query.status.trim() : undefined;
    const status = statusRaw ? asRunStatus(statusRaw) : null;
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 200) : 50;
    const data = store.listRuns({ status: status ?? undefined, limit });
    res.json({ data });
  });

  router.get("/runs/:id", context.guards.permission("aiworkflows:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const detail = store.getRunDetail(id);
    if (!detail) {
      res.status(404).json({ ok: false, error: "Workflow run not found" });
      return;
    }
    res.json({ data: detail });
  });

  router.put("/runs/:id", context.guards.permission("aiworkflows:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const status = asRunStatus(req.body?.status);
    if (!status) {
      res.status(400).json({ ok: false, error: "Invalid status" });
      return;
    }

    const updated = store.updateRunStatus(id, status);
    if (!updated) {
      res.status(404).json({ ok: false, error: "Workflow run not found" });
      return;
    }

    res.json({ ok: true, data: updated });
  });

  router.get("/runs/:id/events", context.guards.permission("aiworkflows:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const run = store.getRun(id);
    if (!run) {
      res.status(404).json({ ok: false, error: "Workflow run not found" });
      return;
    }
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 200) : 50;
    const data = store.listRunEvents(id, limit);
    res.json({ ok: true, data });
  });

  router.post("/runs/:id/replay", context.guards.permission("aiworkflows:replay"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const replayed = store.replayRun(id);
    if (!replayed) {
      res.status(404).json({ ok: false, error: "Workflow run not found" });
      return;
    }
    res.status(201).json({ ok: true, data: replayed });
  });

  router.post("/runs/:id/dispatch", context.guards.permission("aiworkflows:dispatch"), (req, res) => {
    const runId = String(req.params.id ?? "").trim();
    const run = store.getRun(runId);
    if (!run) {
      res.status(404).json({ ok: false, error: "Workflow run not found" });
      return;
    }

    const targetSystem = typeof req.body?.targetSystem === "string" ? req.body.targetSystem.trim() : "indesign";
    const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint.trim() : null;
    const guardrailSettings = readGuardrailSettings();
    const requestedDecisionSource =
      typeof req.body?.decisionSource === "string" && req.body.decisionSource.trim().toLowerCase() === "agent"
        ? "agent"
        : "deterministic";

    const deterministicDecision = parseDecisionPayload(run.decisionJson);
    const requestedDecision = parseDecisionPayload(req.body?.decision ?? run.decisionJson);
    let effectiveDecisionSource: "deterministic" | "agent" = "deterministic";
    let fallbackApplied = false;
    let fallbackReason: string | null = null;
    let effectiveDecision: WorkflowDecisionPayload | null = null;

    if (requestedDecisionSource === "agent") {
      if (guardrailSettings.agenticMode !== "bounded") {
        fallbackApplied = true;
        fallbackReason = "agentic_mode_disabled";
        if (deterministicDecision.ok) {
          effectiveDecision = deterministicDecision.value;
        }
      } else if (!requestedDecision.ok) {
        fallbackApplied = true;
        fallbackReason = "agent_output_invalid";
        if (deterministicDecision.ok) {
          effectiveDecision = deterministicDecision.value;
        }
      } else if (requestedDecision.value.confidence < guardrailSettings.minimumAgentConfidence) {
        fallbackApplied = true;
        fallbackReason = "agent_low_confidence";
        if (deterministicDecision.ok) {
          effectiveDecision = deterministicDecision.value;
        }
      } else {
        effectiveDecisionSource = "agent";
        effectiveDecision = requestedDecision.value;
      }
    } else if (requestedDecision.ok) {
      effectiveDecision = requestedDecision.value;
    }

    if (!effectiveDecision) {
      const error =
        requestedDecisionSource === "agent" && !requestedDecision.ok
          ? requestedDecision.error
          : deterministicDecision.ok
            ? "Unable to resolve effective decision"
            : deterministicDecision.error;
      res.status(422).json({ ok: false, error });
      return;
    }

    const policyDecision = store.evaluateDispatchPolicy(run, targetSystem);
    const dispatchGuardrailsStep = createWorkflowStepExecutor({
      stepId: "dispatch_guardrails",
      emitEvent: (event) => {
        store.recordRunEvent({
          runId: run.id,
          correlationId: run.correlationId,
          eventType: event.eventType,
          stepId: event.stepId,
          payload: event.payload,
        });
      },
    });
    dispatchGuardrailsStep.start({
      targetSystem,
      endpoint,
    });
    dispatchGuardrailsStep.emit({
      eventType: "policy.evaluated",
      payload: {
        outcome: policyDecision.outcome,
        matchedRuleIds: policyDecision.matchedRuleIds,
      },
    });
    const payloadObject = req.body?.payload ?? {};
    const highRiskDetected = isHighRiskDispatch({
      targetSystem,
      endpoint,
      payload: payloadObject,
      decision: effectiveDecision,
    });
    const approvalRequestId =
      typeof req.body?.approvalRequestId === "string" && req.body.approvalRequestId.trim().length > 0
        ? req.body.approvalRequestId.trim()
        : null;
    const requiresApproval =
      policyDecision.outcome === "require_approval" ||
      (guardrailSettings.requireApprovalForHighRisk && highRiskDetected);

    store.recordDispatchGuardrailStep(run.id, {
      decisionSource: requestedDecisionSource,
      effectiveDecisionSource,
      fallbackApplied,
      fallbackReason,
      agenticMode: guardrailSettings.agenticMode,
      minimumAgentConfidence: guardrailSettings.minimumAgentConfidence,
      highRiskDetected,
      requiresApproval,
      approvalRequestId,
    });

    if (policyDecision.outcome === "deny") {
      dispatchGuardrailsStep.fail({
        reason: "policy_deny",
        outcome: policyDecision.outcome,
        matchedRuleIds: policyDecision.matchedRuleIds,
      });
      store.recordPolicyBlock(run, targetSystem, policyDecision);
      res.status(403).json({
        ok: false,
        error: "Dispatch blocked by policy",
        policy: policyDecision,
      });
      return;
    }
    if (requiresApproval) {
      if (!approvalRequestId || !store.hasApprovedDispatchRequest({ approvalRequestId, runId, targetSystem })) {
        store.recordRunEvent({
          runId: run.id,
          correlationId: run.correlationId,
          eventType: "approval.required",
          stepId: "dispatch_guardrails",
          payload: {
            approvalRequestId,
            reason:
              policyDecision.outcome === "require_approval" ? "policy_require_approval" : "high_risk_action",
          },
        });
        dispatchGuardrailsStep.pause({
          reason:
            policyDecision.outcome === "require_approval" ? "policy_require_approval" : "high_risk_action",
          approvalRequestId,
        });
        store.recordPolicyBlock(run, targetSystem, policyDecision);
        res.status(202).json({
          ok: false,
          requiresApproval: true,
          policy: policyDecision,
          guardrails: {
            reason:
              policyDecision.outcome === "require_approval" ? "policy_require_approval" : "high_risk_action",
            highRiskDetected,
            approvalRequestId,
          },
        });
        return;
      }
    }
    dispatchGuardrailsStep.complete({
      outcome: policyDecision.outcome,
      requiresApproval,
      approvalRequestId,
    });

    const maxAttemptsRaw = Number(req.body?.maxAttempts);
    const maxAttempts = Number.isFinite(maxAttemptsRaw) ? Math.min(Math.max(Math.floor(maxAttemptsRaw), 1), 10) : 3;
    const payloadJson = JSON.stringify({
      ...(isRecord(payloadObject) ? payloadObject : {}),
      decision: effectiveDecision,
      guardrails: {
        decisionSource: requestedDecisionSource,
        effectiveDecisionSource,
        fallbackApplied,
        fallbackReason,
        agenticMode: guardrailSettings.agenticMode,
      },
    });

    const dispatch = store.dispatchRun({
      runId,
      targetSystem,
      endpoint,
      payloadJson,
      maxAttempts,
    });

    if (!dispatch) {
      res.status(404).json({ ok: false, error: "Workflow run not found" });
      return;
    }

    res.status(201).json({
      ok: true,
      data: dispatch,
      guardrails: {
        decisionSource: requestedDecisionSource,
        effectiveDecisionSource,
        fallbackApplied,
        fallbackReason,
        agenticMode: guardrailSettings.agenticMode,
        highRiskDetected,
      },
      contract: {
        action: aiWorkflowContractRefs.actions.dispatchRun,
      },
    });
  });

  router.post("/dispatches/:id/retry", context.guards.permission("aiworkflows:dispatch"), (req, res) => {
    const dispatchId = String(req.params.id ?? "").trim();
    if (!dispatchId) {
      res.status(400).json({ ok: false, error: "Dispatch id is required" });
      return;
    }

    const updated = store.attemptDispatch(dispatchId);
    if (!updated) {
      res.status(404).json({ ok: false, error: "Dispatch not found" });
      return;
    }

    res.json({ ok: true, data: updated });
  });

  return router;
};

export const aiWorkflowsApiPlugin: ApiPluginDefinition = {
  id: "ai-workflows",
  mountPath: "/plugin/ai-workflows",
  register: (app, context) => {
    app.use("/plugin/ai-workflows", buildRouter(context));
  },
};
