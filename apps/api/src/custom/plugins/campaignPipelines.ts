import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { PipelineProfileBinding, WorkflowDefinition, WorkflowRunEventType, WorkflowRunStatus } from "@shared";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type CampaignTier = "bronze" | "silver" | "gold" | "platinum" | "diamond";
type ConceptMode = "automated" | "manual";
type BriefStatus =
  | "submitted"
  | "validation_failed"
  | "validated"
  | "concept_approved"
  | "production_in_progress"
  | "qa_review"
  | "qa_amend"
  | "distribution_in_progress"
  | "completed"
  | "failed";
type SignalType = "label" | "checklist" | "custom_field" | "comment_command";
type SignalEvaluationDecision = "proceed" | "pause" | "ignore";
type FormatClass = "print" | "social" | "video" | "layout_package" | "email" | "generic";

type SignalDecisionRule = {
  approvalOutcome: SignalEvaluationDecision;
  noSignalOutcome: SignalEvaluationDecision;
  rejectionOutcome: SignalEvaluationDecision;
  ambiguousOutcome: SignalEvaluationDecision;
  unsupportedSignalOutcome: SignalEvaluationDecision;
  escalationTarget: string;
};

type CampaignPipelineProfileConfig = {
  triggerPolicy: {
    acceptedSignals: SignalType[];
    approvalIndicators: string[];
    rejectionIndicators: string[];
    validationMode: "ai_validated";
    onConflict: "pause_and_request_clarification";
    decisionTree: {
      formatClassPatterns: Record<FormatClass, string[]>;
      rulesByFormatClass: Record<FormatClass, SignalDecisionRule>;
    };
  };
  tierDefaults: Record<CampaignTier, string[]>;
  qa: {
    sampleRateByTier: Record<CampaignTier, number>;
  };
  amends: {
    maxRoundsByTier: Record<CampaignTier, number>;
    manualTriggerEnabled: boolean;
  };
  escalation: {
    targetMode: "user_or_role_tag";
  };
  distribution: {
    cantoFolderPattern: string;
  };
};

type ParsedCampaignBrief = {
  campaignName: string;
  campaignObjective: string;
  dates: "single" | "multi_date" | "range" | "ongoing";
  targetAudience: string;
  locations: string[];
  keyMessaging: string;
  ctas: string[];
  assetTier: CampaignTier;
  requiredFormats: string[];
  brandAssets: {
    cantoRef: string;
  };
  mainSponsor: string | null;
  referenceExample: {
    cantoRef: string | null;
  };
  deadlines: string;
  notes: string | null;
  isBespokeRequested: boolean;
  isConceptAutoEligible: boolean;
  mandatoryFieldsMissing: string[];
};

type ConceptStatus = "draft" | "approved" | "amend_requested" | "escalated_manual";
type ProductionJobStatus = "queued" | "running" | "succeeded" | "failed";
type ProductionExecutorMode = "desktop_bridge";
type QaReviewStatus = "pending_approval" | "approved" | "rework_required" | "escalated_manual";
type DistributionStatus = "published";
type TrelloUpdateStatus = "pending" | "sent";
type AutomationPauseReason =
  | "brief_not_found"
  | "validation_failed"
  | "concept_review_required"
  | "concept_manual_required"
  | "signal_approval_required"
  | "qa_approval_required"
  | "manual_intervention_required"
  | "unknown_state";
type AutomationRunStatus = "completed" | "paused" | "failed";
type CampaignWorkflowStatus = "active" | "inactive";
type CampaignWorkflowStageMode = "automatic" | "manual" | "hybrid";

type CampaignWorkflowStage = {
  id: "A" | "B" | "C" | "D" | "E" | "F";
  title: string;
  mode: CampaignWorkflowStageMode;
  dependencies: string[];
};

type CampaignWorkflow = {
  id: string;
  profileId: string;
  name: string;
  status: CampaignWorkflowStatus;
  description: string | null;
  stages: CampaignWorkflowStage[];
  dependencies: string[];
  createdAt: string;
  updatedAt: string;
};

type CampaignWorkflowIntegrations = {
  workflowId: string;
  webhook: Record<string, unknown> | null;
  notifications: Record<string, unknown> | null;
  cron: Record<string, unknown> | null;
  approval: Record<string, unknown> | null;
  rules: Record<string, unknown> | null;
  updatedAt: string;
};

type CampaignWorkflowExecutionStatus = Exclude<WorkflowRunStatus, "running">;
type CampaignWorkflowTriggerType = "manual" | "webhook" | "cron";
type CampaignWorkflowEventType = WorkflowRunEventType | `workflow.${string}` | `trello.${string}` | `campaign.${string}` | `profile.${string}` | `brief.${string}` | `concept.${string}` | `signals.${string}` | `production.${string}` | `qa.${string}` | `distribution.${string}` | `automation.${string}`;

type CampaignWorkflowExecution = {
  id: string;
  workflowId: string;
  triggerType: CampaignWorkflowTriggerType;
  status: CampaignWorkflowExecutionStatus;
  pauseReason: string | null;
  steps: string[];
  actions: Array<Record<string, unknown>>;
  payload: Record<string, unknown>;
  createdAt: string;
};

type CampaignWorkflowEvent = {
  id: string;
  eventType: CampaignWorkflowEventType;
  payload: Record<string, unknown>;
  createdAt: string;
};

type ProductionDispatchTarget = {
  formatKey: string;
  outputExt?: string;
};

type ProductionFormatRule = {
  dimensions: {
    width: number;
    height: number;
    unit: "px" | "mm" | "in";
  };
  safeZone: { top: number; right: number; bottom: number; left: number };
  bleed: { top: number; right: number; bottom: number; left: number };
  colorMode: "rgb" | "cmyk";
  resolutionDpi: number;
  logoPolicy: {
    minSizePx: number;
    placementZones: string[];
    clearspacePx: number;
  };
  textPolicy: {
    maxLines: number;
    reflowStrategy: "truncate" | "scale" | "wrap";
  };
  imagePolicy: {
    cropMode: "cover" | "contain";
    focalPointStrategy: "center" | "metadata";
    minPixelQuality: number;
  };
  qaChecks: string[];
};

type ProductionDispatchPayload = {
  masterAsset: string;
  targets: ProductionDispatchTarget[];
  rules: Record<string, ProductionFormatRule>;
  campaignContext: {
    campaignId: string;
    campaignName: string;
    tier: CampaignTier;
  };
  simulateFailure?: boolean;
};

const isoNow = () => new Date().toISOString();

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
};

const asString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

const asStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item)).filter((item): item is string => Boolean(item));
  }
  const singleton = asString(value);
  return singleton ? [singleton] : [];
};

const normalizeTier = (value: unknown): CampaignTier | null => {
  const raw = asString(value)?.toLowerCase();
  if (raw === "bronze" || raw === "silver" || raw === "gold" || raw === "platinum" || raw === "diamond") {
    return raw;
  }
  return null;
};

const normalizeDatesType = (
  value: unknown,
): "single" | "multi_date" | "range" | "ongoing" | null => {
  const raw = asString(value)?.toLowerCase();
  if (raw === "single" || raw === "multi_date" || raw === "range" || raw === "ongoing") {
    return raw;
  }
  return null;
};

const normalizeSignalType = (value: unknown): SignalType | null => {
  const raw = asString(value)?.toLowerCase();
  if (raw === "label" || raw === "checklist" || raw === "custom_field" || raw === "comment_command") {
    return raw;
  }
  return null;
};

const asFiniteNumber = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return value;
};

const asBoolean = (value: unknown): boolean | null => {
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
  return null;
};

const buildTrelloIngestPayload = (input: { trelloEvent: unknown; sourceRefFallback?: string | null }) => {
  const event = asRecord(input.trelloEvent) ?? {};
  const action = asRecord(event.action) ?? {};
  const actionData = asRecord(action.data) ?? {};
  const card = asRecord(actionData.card) ?? asRecord(event.card) ?? {};
  const board = asRecord(actionData.board) ?? asRecord(event.board) ?? {};
  const brief = asRecord(event.brief) ?? {};

  const sourceRef =
    asString(input.sourceRefFallback) ??
    asString(action.id) ??
    asString(card.id) ??
    asString(event.id) ??
    `trello-ingest-${randomUUID()}`;

  return {
    sourceType: "trello",
    sourceRef,
    trello: {
      boardId: asString(board.id),
      cardId: asString(card.id),
      card: {
        id: asString(card.id),
        idBoard: asString(board.id),
        name: asString(card.name),
        due: asString(card.due),
        assetTier: asString(brief.assetTier) ?? asString(brief.tier),
      },
    },
    brief,
    rawEvent: event,
  };
};

const toSharedWorkflowDefinition = (workflow: CampaignWorkflow): WorkflowDefinition => {
  const stageIndex = new Map<string, number>();
  for (let index = 0; index < workflow.stages.length; index += 1) {
    stageIndex.set(workflow.stages[index].id, index);
  }

  const steps = workflow.stages.map((stage, index) => {
    const nextStage = workflow.stages[index + 1];
    return {
      id: stage.id,
      title: stage.title,
      mode: stage.mode,
      actionRef: `campaign.stage.${stage.id.toLowerCase()}`,
      onSuccess: nextStage ? nextStage.id : undefined,
      onFailure: undefined,
      onPause: undefined,
      retryPolicy: {
        maxAttempts: 3,
        backoffSeconds: 5,
      },
    };
  });

  const lastStageId = workflow.stages.length > 0 ? workflow.stages[workflow.stages.length - 1].id : "F";
  const firstStageId = workflow.stages.length > 0 ? workflow.stages[0].id : "A";
  const pausedStates = Array.from(stageIndex.keys()).filter((id) => id !== lastStageId);

  return {
    id: workflow.id,
    version: "1.0.0",
    name: workflow.name,
    description: workflow.description ?? "",
    initialStepId: firstStageId,
    steps,
    terminalStates: {
      completed: [lastStageId],
      failed: ["FAILED"],
      paused: pausedStates,
    },
  };
};

const toSharedProfileBinding = (
  workflow: CampaignWorkflow,
  integrations: CampaignWorkflowIntegrations,
): PipelineProfileBinding => {
  const connectorBindings: PipelineProfileBinding["connectorBindings"] = [];

  if (integrations.webhook) {
    connectorBindings.push({
      pluginId: "integration-hub",
      triggerKeys: ["trello.webhook"],
      actionKeys: ["webhook.dispatch"],
      configRef: `workflow:${workflow.id}:webhook`,
    });
  }
  if (integrations.notifications) {
    connectorBindings.push({
      pluginId: "custom-notifications",
      actionKeys: ["notifications.dispatch"],
      configRef: `workflow:${workflow.id}:notifications`,
    });
  }
  if (integrations.cron) {
    connectorBindings.push({
      pluginId: "cronjobs",
      triggerKeys: ["cron.schedule"],
      actionKeys: ["cron.dispatch"],
      configRef: `workflow:${workflow.id}:cron`,
    });
  }
  if (integrations.approval) {
    connectorBindings.push({
      pluginId: "approval-workflows",
      actionKeys: ["requests.create", "requests.decision"],
      configRef: `workflow:${workflow.id}:approval`,
    });
  }
  if (integrations.rules) {
    connectorBindings.push({
      pluginId: "policy-engine",
      actionKeys: ["evaluate"],
      configRef: `workflow:${workflow.id}:rules`,
    });
  }

  return {
    profileId: workflow.profileId,
    workflowId: workflow.id,
    workflowVersion: "1.0.0",
    connectorBindings,
    policyBindings: {
      policyId: asString(asRecord(integrations.rules)?.policyId) ?? undefined,
      approvalWorkflowId: asString(asRecord(integrations.approval)?.workflowId) ?? undefined,
    },
    executionDefaults: {
      timezone: "UTC",
      retryLimit: 3,
      requiresCorrelationId: true,
    },
  };
};

const campaignTiers: CampaignTier[] = ["bronze", "silver", "gold", "platinum", "diamond"];
const formatClasses: FormatClass[] = ["print", "social", "video", "layout_package", "email", "generic"];
const workflowStageIds = new Set(["A", "B", "C", "D", "E", "F"]);

const normalizeDecisionOutcome = (
  value: unknown,
  fallback: SignalEvaluationDecision,
): SignalEvaluationDecision => {
  const raw = asString(value)?.toLowerCase();
  return raw === "proceed" || raw === "pause" || raw === "ignore" ? raw : fallback;
};

const cloneSignalDecisionRule = (rule: SignalDecisionRule): SignalDecisionRule => ({
  approvalOutcome: rule.approvalOutcome,
  noSignalOutcome: rule.noSignalOutcome,
  rejectionOutcome: rule.rejectionOutcome,
  ambiguousOutcome: rule.ambiguousOutcome,
  unsupportedSignalOutcome: rule.unsupportedSignalOutcome,
  escalationTarget: rule.escalationTarget,
});

const resolveFormatClass = (
  formatKey: string,
  patterns: CampaignPipelineProfileConfig["triggerPolicy"]["decisionTree"]["formatClassPatterns"],
): FormatClass => {
  const normalized = formatKey.trim().toLowerCase();
  if (!normalized) {
    return "generic";
  }
  for (const formatClass of formatClasses) {
    const candidates = patterns[formatClass] ?? [];
    if (candidates.some((candidate) => normalized.includes(candidate.trim().toLowerCase()))) {
      return formatClass;
    }
  }
  return "generic";
};

const defaultWorkflowStages: CampaignWorkflowStage[] = [
  {
    id: "A",
    title: "Brief Submission & Validation",
    mode: "automatic",
    dependencies: ["trello_ingest", "brief_validation_rules"],
  },
  {
    id: "B",
    title: "Design Concept Creation",
    mode: "hybrid",
    dependencies: ["rag_retrieval", "template_library", "brand_assets", "tier_rules"],
  },
  {
    id: "C",
    title: "Multi-Format Production",
    mode: "automatic",
    dependencies: ["format_rules", "indesign_executor", "approved_concept"],
  },
  {
    id: "D",
    title: "Approval & QA",
    mode: "hybrid",
    dependencies: ["qa_policy", "stakeholder_signals", "amend_limits"],
  },
  {
    id: "E",
    title: "Asset Distribution & Storage",
    mode: "automatic",
    dependencies: ["canto_connector", "metadata_tagging", "trello_writeback"],
  },
  {
    id: "F",
    title: "Monitoring & Dashboard",
    mode: "automatic",
    dependencies: ["health_checks", "run_history", "worker_stats"],
  },
];

const defaultProfileConfig: CampaignPipelineProfileConfig = {
  triggerPolicy: {
    acceptedSignals: ["label", "checklist", "custom_field", "comment_command"],
    approvalIndicators: ["approved", "approve", "ready_for_production", "ready_for_stage_c"],
    rejectionIndicators: ["reject", "rejected", "blocked", "needs_changes"],
    validationMode: "ai_validated",
    onConflict: "pause_and_request_clarification",
    decisionTree: {
      formatClassPatterns: {
        print: ["a4", "a3", "poster", "print", "flyer", "leaflet", "brochure", "pdf"],
        social: ["facebook", "instagram", "story", "social", "linkedin", "x_", "twitter", "tiktok"],
        video: ["video", "reel", "mp4", "mov", "youtube", "shorts"],
        layout_package: ["indesign", "indd", "layout", "package"],
        email: ["email", "header", "newsletter"],
        generic: ["generic"],
      },
      rulesByFormatClass: {
        print: {
          approvalOutcome: "proceed",
          noSignalOutcome: "pause",
          rejectionOutcome: "pause",
          ambiguousOutcome: "pause",
          unsupportedSignalOutcome: "pause",
          escalationTarget: "role:design_manager",
        },
        social: {
          approvalOutcome: "proceed",
          noSignalOutcome: "ignore",
          rejectionOutcome: "pause",
          ambiguousOutcome: "pause",
          unsupportedSignalOutcome: "pause",
          escalationTarget: "role:marketing_pm",
        },
        video: {
          approvalOutcome: "proceed",
          noSignalOutcome: "pause",
          rejectionOutcome: "pause",
          ambiguousOutcome: "pause",
          unsupportedSignalOutcome: "pause",
          escalationTarget: "role:motion_lead",
        },
        layout_package: {
          approvalOutcome: "proceed",
          noSignalOutcome: "pause",
          rejectionOutcome: "pause",
          ambiguousOutcome: "pause",
          unsupportedSignalOutcome: "pause",
          escalationTarget: "role:design_ops",
        },
        email: {
          approvalOutcome: "proceed",
          noSignalOutcome: "ignore",
          rejectionOutcome: "pause",
          ambiguousOutcome: "pause",
          unsupportedSignalOutcome: "pause",
          escalationTarget: "role:crm_manager",
        },
        generic: {
          approvalOutcome: "proceed",
          noSignalOutcome: "ignore",
          rejectionOutcome: "pause",
          ambiguousOutcome: "pause",
          unsupportedSignalOutcome: "pause",
          escalationTarget: "role:campaign_pm",
        },
      },
    },
  },
  tierDefaults: {
    bronze: ["a4_poster", "facebook_1200x628"],
    silver: ["a4_poster", "facebook_1200x628", "instagram_1080x1080"],
    gold: ["a4_poster", "facebook_1200x628", "instagram_1080x1080", "story_1080x1920"],
    platinum: ["a4_poster", "facebook_1200x628", "instagram_1080x1080", "story_1080x1920", "email_header"],
    diamond: [
      "a4_poster",
      "facebook_1200x628",
      "instagram_1080x1080",
      "story_1080x1920",
      "email_header",
      "print_large_format",
    ],
  },
  qa: {
    sampleRateByTier: {
      bronze: 0.1,
      silver: 0.1,
      gold: 0.15,
      platinum: 0.2,
      diamond: 0.2,
    },
  },
  amends: {
    maxRoundsByTier: {
      bronze: 2,
      silver: 2,
      gold: 2,
      platinum: 2,
      diamond: 2,
    },
    manualTriggerEnabled: true,
  },
  escalation: {
    targetMode: "user_or_role_tag",
  },
  distribution: {
    cantoFolderPattern: "{campaignId}_{campaignName}",
  },
};

const buildDefaultFormatRule = (formatKey: string): ProductionFormatRule => {
  const normalized = formatKey.toLowerCase();
  if (normalized.includes("facebook")) {
    return {
      dimensions: { width: 1200, height: 628, unit: "px" },
      safeZone: { top: 48, right: 48, bottom: 48, left: 48 },
      bleed: { top: 0, right: 0, bottom: 0, left: 0 },
      colorMode: "rgb",
      resolutionDpi: 72,
      logoPolicy: { minSizePx: 56, placementZones: ["top_left", "bottom_right"], clearspacePx: 12 },
      textPolicy: { maxLines: 4, reflowStrategy: "wrap" },
      imagePolicy: { cropMode: "cover", focalPointStrategy: "metadata", minPixelQuality: 0.8 },
      qaChecks: ["dimensions", "color_mode", "logo_presence", "text_overflow"],
    };
  }
  if (normalized.includes("instagram")) {
    return {
      dimensions: { width: 1080, height: 1080, unit: "px" },
      safeZone: { top: 48, right: 48, bottom: 48, left: 48 },
      bleed: { top: 0, right: 0, bottom: 0, left: 0 },
      colorMode: "rgb",
      resolutionDpi: 72,
      logoPolicy: { minSizePx: 56, placementZones: ["top_left", "bottom_right"], clearspacePx: 12 },
      textPolicy: { maxLines: 5, reflowStrategy: "wrap" },
      imagePolicy: { cropMode: "cover", focalPointStrategy: "metadata", minPixelQuality: 0.8 },
      qaChecks: ["dimensions", "color_mode", "logo_presence", "text_overflow"],
    };
  }
  return {
    dimensions: { width: 210, height: 297, unit: "mm" },
    safeZone: { top: 10, right: 10, bottom: 10, left: 10 },
    bleed: { top: 3, right: 3, bottom: 3, left: 3 },
    colorMode: "cmyk",
    resolutionDpi: 300,
    logoPolicy: { minSizePx: 120, placementZones: ["top_left", "bottom_right"], clearspacePx: 16 },
    textPolicy: { maxLines: 8, reflowStrategy: "wrap" },
    imagePolicy: { cropMode: "cover", focalPointStrategy: "metadata", minPixelQuality: 0.85 },
    qaChecks: ["dimensions", "color_mode", "resolution", "logo_presence", "text_overflow"],
  };
};

const parseProductionDispatchPayload = (
  candidate: unknown,
  fallbackBrief: { id: string; parsed: ParsedCampaignBrief; tier: CampaignTier | null } | null,
): { payload: ProductionDispatchPayload | null; errors: string[] } => {
  const errors: string[] = [];
  const row = asRecord(candidate) ?? {};
  const campaignContext = asRecord(row.campaignContext) ?? {};

  const masterAsset = asString(row.masterAsset) ?? "";
  if (!masterAsset) {
    errors.push("masterAsset is required");
  }

  const inputTargets = Array.isArray(row.targets) ? row.targets : [];
  const parsedTargets: ProductionDispatchTarget[] = inputTargets.flatMap((target) => {
    const targetRow = asRecord(target);
    if (!targetRow) {
      return [];
    }
    const formatKey = asString(targetRow.formatKey);
    if (!formatKey) {
      return [];
    }
    const outputExt = asString(targetRow.outputExt);
    return outputExt ? [{ formatKey, outputExt }] : [{ formatKey }];
  });

  const fallbackFormats = fallbackBrief?.parsed.requiredFormats ?? [];
  const targets = parsedTargets.length > 0 ? parsedTargets : fallbackFormats.map((formatKey) => ({ formatKey }));
  if (targets.length === 0) {
    errors.push("targets must include at least one format");
  }

  const tier = normalizeTier(campaignContext.tier) ?? fallbackBrief?.tier ?? fallbackBrief?.parsed.assetTier ?? null;
  if (!tier) {
    errors.push("campaignContext.tier is required");
  }

  const campaignId = asString(campaignContext.campaignId) ?? fallbackBrief?.id ?? "";
  if (!campaignId) {
    errors.push("campaignContext.campaignId is required");
  }

  const campaignName = asString(campaignContext.campaignName) ?? fallbackBrief?.parsed.campaignName ?? "";
  if (!campaignName) {
    errors.push("campaignContext.campaignName is required");
  }

  const rawRules = asRecord(row.rules) ?? {};
  const parsedRules: Record<string, ProductionFormatRule> = {};

  for (const target of targets) {
    const existingRule = asRecord(rawRules[target.formatKey]);
    const baseRule = existingRule ?? buildDefaultFormatRule(target.formatKey);

    const dimensions = asRecord(baseRule.dimensions) ?? {};
    const safeZone = asRecord(baseRule.safeZone) ?? {};
    const bleed = asRecord(baseRule.bleed) ?? {};
    const logoPolicy = asRecord(baseRule.logoPolicy) ?? {};
    const textPolicy = asRecord(baseRule.textPolicy) ?? {};
    const imagePolicy = asRecord(baseRule.imagePolicy) ?? {};

    const unit = asString(dimensions.unit);
    const colorMode = asString(baseRule.colorMode);
    const reflowStrategy = asString(textPolicy.reflowStrategy);
    const cropMode = asString(imagePolicy.cropMode);
    const focalPointStrategy = asString(imagePolicy.focalPointStrategy);

    const parsedRule: ProductionFormatRule = {
      dimensions: {
        width: asFiniteNumber(dimensions.width) ?? -1,
        height: asFiniteNumber(dimensions.height) ?? -1,
        unit: unit === "px" || unit === "mm" || unit === "in" ? unit : "px",
      },
      safeZone: {
        top: asFiniteNumber(safeZone.top) ?? -1,
        right: asFiniteNumber(safeZone.right) ?? -1,
        bottom: asFiniteNumber(safeZone.bottom) ?? -1,
        left: asFiniteNumber(safeZone.left) ?? -1,
      },
      bleed: {
        top: asFiniteNumber(bleed.top) ?? -1,
        right: asFiniteNumber(bleed.right) ?? -1,
        bottom: asFiniteNumber(bleed.bottom) ?? -1,
        left: asFiniteNumber(bleed.left) ?? -1,
      },
      colorMode: colorMode === "rgb" || colorMode === "cmyk" ? colorMode : "rgb",
      resolutionDpi: asFiniteNumber(baseRule.resolutionDpi) ?? -1,
      logoPolicy: {
        minSizePx: asFiniteNumber(logoPolicy.minSizePx) ?? -1,
        placementZones: asStringArray(logoPolicy.placementZones),
        clearspacePx: asFiniteNumber(logoPolicy.clearspacePx) ?? -1,
      },
      textPolicy: {
        maxLines: asFiniteNumber(textPolicy.maxLines) ?? -1,
        reflowStrategy:
          reflowStrategy === "truncate" || reflowStrategy === "scale" || reflowStrategy === "wrap"
            ? reflowStrategy
            : "wrap",
      },
      imagePolicy: {
        cropMode: cropMode === "cover" || cropMode === "contain" ? cropMode : "cover",
        focalPointStrategy: focalPointStrategy === "center" || focalPointStrategy === "metadata" ? focalPointStrategy : "metadata",
        minPixelQuality: asFiniteNumber(imagePolicy.minPixelQuality) ?? -1,
      },
      qaChecks: asStringArray(baseRule.qaChecks),
    };

    const key = target.formatKey;
    if (parsedRule.dimensions.width <= 0 || parsedRule.dimensions.height <= 0) {
      errors.push(`rules.${key}.dimensions width/height must be > 0`);
    }
    if (parsedRule.safeZone.top < 0 || parsedRule.safeZone.right < 0 || parsedRule.safeZone.bottom < 0 || parsedRule.safeZone.left < 0) {
      errors.push(`rules.${key}.safeZone values must be >= 0`);
    }
    if (parsedRule.bleed.top < 0 || parsedRule.bleed.right < 0 || parsedRule.bleed.bottom < 0 || parsedRule.bleed.left < 0) {
      errors.push(`rules.${key}.bleed values must be >= 0`);
    }
    if (parsedRule.resolutionDpi <= 0) {
      errors.push(`rules.${key}.resolutionDpi must be > 0`);
    }
    if (parsedRule.logoPolicy.minSizePx <= 0 || parsedRule.logoPolicy.clearspacePx < 0) {
      errors.push(`rules.${key}.logoPolicy values are invalid`);
    }
    if (parsedRule.logoPolicy.placementZones.length === 0) {
      errors.push(`rules.${key}.logoPolicy.placementZones must include at least one zone`);
    }
    if (parsedRule.textPolicy.maxLines <= 0) {
      errors.push(`rules.${key}.textPolicy.maxLines must be > 0`);
    }
    if (parsedRule.imagePolicy.minPixelQuality <= 0 || parsedRule.imagePolicy.minPixelQuality > 1) {
      errors.push(`rules.${key}.imagePolicy.minPixelQuality must be between 0 and 1`);
    }
    if (parsedRule.qaChecks.length === 0) {
      errors.push(`rules.${key}.qaChecks must include at least one check`);
    }

    parsedRules[key] = parsedRule;
  }

  if (errors.length > 0 || !tier) {
    return { payload: null, errors };
  }

  return {
    payload: {
      masterAsset,
      targets,
      rules: parsedRules,
      campaignContext: {
        campaignId,
        campaignName,
        tier,
      },
      simulateFailure: row.simulateFailure === true,
    },
    errors,
  };
};

const parseProfileConfig = (value: unknown): CampaignPipelineProfileConfig => {
  const config = asRecord(value) ?? {};
  const triggerPolicy = asRecord(config.triggerPolicy) ?? {};
  const qa = asRecord(config.qa) ?? {};
  const sampleRateByTierRaw = asRecord(qa.sampleRateByTier) ?? {};
  const amends = asRecord(config.amends) ?? {};
  const maxRoundsByTierRaw = asRecord(amends.maxRoundsByTier) ?? {};
  const escalation = asRecord(config.escalation) ?? {};
  const distribution = asRecord(config.distribution) ?? {};
  const tierDefaultsRaw = asRecord(config.tierDefaults) ?? {};
  const decisionTreeRaw = asRecord(triggerPolicy.decisionTree) ?? {};
  const formatClassPatternsRaw = asRecord(decisionTreeRaw.formatClassPatterns) ?? {};
  const rulesByFormatClassRaw = asRecord(decisionTreeRaw.rulesByFormatClass) ?? {};

  const acceptedSignals = asStringArray(triggerPolicy.acceptedSignals)
    .map((item) => normalizeSignalType(item))
    .filter((item): item is SignalType => Boolean(item));

  const tierDefaults: Record<CampaignTier, string[]> = {
    bronze: asStringArray(tierDefaultsRaw.bronze),
    silver: asStringArray(tierDefaultsRaw.silver),
    gold: asStringArray(tierDefaultsRaw.gold),
    platinum: asStringArray(tierDefaultsRaw.platinum),
    diamond: asStringArray(tierDefaultsRaw.diamond),
  };

  const sampleRateByTier: Record<CampaignTier, number> = {
    bronze:
      typeof sampleRateByTierRaw.bronze === "number" ? Number(sampleRateByTierRaw.bronze) : defaultProfileConfig.qa.sampleRateByTier.bronze,
    silver:
      typeof sampleRateByTierRaw.silver === "number" ? Number(sampleRateByTierRaw.silver) : defaultProfileConfig.qa.sampleRateByTier.silver,
    gold: typeof sampleRateByTierRaw.gold === "number" ? Number(sampleRateByTierRaw.gold) : defaultProfileConfig.qa.sampleRateByTier.gold,
    platinum:
      typeof sampleRateByTierRaw.platinum === "number"
        ? Number(sampleRateByTierRaw.platinum)
        : defaultProfileConfig.qa.sampleRateByTier.platinum,
    diamond:
      typeof sampleRateByTierRaw.diamond === "number"
        ? Number(sampleRateByTierRaw.diamond)
        : defaultProfileConfig.qa.sampleRateByTier.diamond,
  };

  const maxRoundsByTier: Record<CampaignTier, number> = {
    bronze:
      typeof maxRoundsByTierRaw.bronze === "number" ? Math.floor(Number(maxRoundsByTierRaw.bronze)) : defaultProfileConfig.amends.maxRoundsByTier.bronze,
    silver:
      typeof maxRoundsByTierRaw.silver === "number" ? Math.floor(Number(maxRoundsByTierRaw.silver)) : defaultProfileConfig.amends.maxRoundsByTier.silver,
    gold:
      typeof maxRoundsByTierRaw.gold === "number" ? Math.floor(Number(maxRoundsByTierRaw.gold)) : defaultProfileConfig.amends.maxRoundsByTier.gold,
    platinum:
      typeof maxRoundsByTierRaw.platinum === "number"
        ? Math.floor(Number(maxRoundsByTierRaw.platinum))
        : defaultProfileConfig.amends.maxRoundsByTier.platinum,
    diamond:
      typeof maxRoundsByTierRaw.diamond === "number"
        ? Math.floor(Number(maxRoundsByTierRaw.diamond))
        : defaultProfileConfig.amends.maxRoundsByTier.diamond,
  };

  const formatClassPatterns: Record<FormatClass, string[]> = {
    print: asStringArray(formatClassPatternsRaw.print),
    social: asStringArray(formatClassPatternsRaw.social),
    video: asStringArray(formatClassPatternsRaw.video),
    layout_package: asStringArray(formatClassPatternsRaw.layout_package),
    email: asStringArray(formatClassPatternsRaw.email),
    generic: asStringArray(formatClassPatternsRaw.generic),
  };

  const rulesByFormatClass: Record<FormatClass, SignalDecisionRule> = {
    print: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.print),
    social: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.social),
    video: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.video),
    layout_package: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.layout_package),
    email: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.email),
    generic: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.generic),
  };

  for (const formatClass of formatClasses) {
    const rawRule = asRecord(rulesByFormatClassRaw[formatClass]) ?? {};
    const fallbackRule = defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass[formatClass];
    rulesByFormatClass[formatClass] = {
      approvalOutcome: normalizeDecisionOutcome(rawRule.approvalOutcome, fallbackRule.approvalOutcome),
      noSignalOutcome: normalizeDecisionOutcome(rawRule.noSignalOutcome, fallbackRule.noSignalOutcome),
      rejectionOutcome: normalizeDecisionOutcome(rawRule.rejectionOutcome, fallbackRule.rejectionOutcome),
      ambiguousOutcome: normalizeDecisionOutcome(rawRule.ambiguousOutcome, fallbackRule.ambiguousOutcome),
      unsupportedSignalOutcome: normalizeDecisionOutcome(rawRule.unsupportedSignalOutcome, fallbackRule.unsupportedSignalOutcome),
      escalationTarget: asString(rawRule.escalationTarget) ?? fallbackRule.escalationTarget,
    };
  }

  return {
    triggerPolicy: {
      acceptedSignals: acceptedSignals.length > 0 ? acceptedSignals : defaultProfileConfig.triggerPolicy.acceptedSignals,
      approvalIndicators:
        asStringArray(triggerPolicy.approvalIndicators).length > 0
          ? asStringArray(triggerPolicy.approvalIndicators)
          : defaultProfileConfig.triggerPolicy.approvalIndicators,
      rejectionIndicators:
        asStringArray(triggerPolicy.rejectionIndicators).length > 0
          ? asStringArray(triggerPolicy.rejectionIndicators)
          : defaultProfileConfig.triggerPolicy.rejectionIndicators,
      validationMode: "ai_validated",
      onConflict: "pause_and_request_clarification",
      decisionTree: {
        formatClassPatterns: {
          print:
            formatClassPatterns.print.length > 0
              ? formatClassPatterns.print
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.print],
          social:
            formatClassPatterns.social.length > 0
              ? formatClassPatterns.social
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.social],
          video:
            formatClassPatterns.video.length > 0
              ? formatClassPatterns.video
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.video],
          layout_package:
            formatClassPatterns.layout_package.length > 0
              ? formatClassPatterns.layout_package
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.layout_package],
          email:
            formatClassPatterns.email.length > 0
              ? formatClassPatterns.email
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.email],
          generic:
            formatClassPatterns.generic.length > 0
              ? formatClassPatterns.generic
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.generic],
        },
        rulesByFormatClass,
      },
    },
    tierDefaults: {
      bronze: tierDefaults.bronze.length > 0 ? tierDefaults.bronze : [...defaultProfileConfig.tierDefaults.bronze],
      silver: tierDefaults.silver.length > 0 ? tierDefaults.silver : [...defaultProfileConfig.tierDefaults.silver],
      gold: tierDefaults.gold.length > 0 ? tierDefaults.gold : [...defaultProfileConfig.tierDefaults.gold],
      platinum: tierDefaults.platinum.length > 0 ? tierDefaults.platinum : [...defaultProfileConfig.tierDefaults.platinum],
      diamond: tierDefaults.diamond.length > 0 ? tierDefaults.diamond : [...defaultProfileConfig.tierDefaults.diamond],
    },
    qa: {
      sampleRateByTier,
    },
    amends: {
      maxRoundsByTier,
      manualTriggerEnabled:
        typeof amends.manualTriggerEnabled === "boolean"
          ? amends.manualTriggerEnabled
          : defaultProfileConfig.amends.manualTriggerEnabled,
    },
    escalation: {
      targetMode: asString(escalation.targetMode) === "user_or_role_tag" ? "user_or_role_tag" : "user_or_role_tag",
    },
    distribution: {
      cantoFolderPattern: asString(distribution.cantoFolderPattern) ?? defaultProfileConfig.distribution.cantoFolderPattern,
    },
  };
};

const validateProfileConfig = (config: CampaignPipelineProfileConfig): string[] => {
  const errors: string[] = [];

  if (config.triggerPolicy.acceptedSignals.length === 0) {
    errors.push("triggerPolicy.acceptedSignals must include at least one supported signal type");
  }
  if (config.triggerPolicy.approvalIndicators.length === 0) {
    errors.push("triggerPolicy.approvalIndicators must include at least one value");
  }
  if (config.triggerPolicy.rejectionIndicators.length === 0) {
    errors.push("triggerPolicy.rejectionIndicators must include at least one value");
  }
  for (const formatClass of formatClasses) {
    const patterns = config.triggerPolicy.decisionTree.formatClassPatterns[formatClass];
    if (!Array.isArray(patterns) || patterns.length === 0) {
      errors.push(`triggerPolicy.decisionTree.formatClassPatterns.${formatClass} must include at least one pattern`);
    }
    const rule = config.triggerPolicy.decisionTree.rulesByFormatClass[formatClass];
    if (!rule.escalationTarget.trim()) {
      errors.push(`triggerPolicy.decisionTree.rulesByFormatClass.${formatClass}.escalationTarget is required`);
    }
  }

  for (const tier of campaignTiers) {
    if (!Array.isArray(config.tierDefaults[tier]) || config.tierDefaults[tier].length === 0) {
      errors.push(`tierDefaults.${tier} must include at least one format`);
    }

    const sampleRate = config.qa.sampleRateByTier[tier];
    if (!Number.isFinite(sampleRate) || sampleRate < 0 || sampleRate > 1) {
      errors.push(`qa.sampleRateByTier.${tier} must be between 0 and 1`);
    }

    const maxRounds = config.amends.maxRoundsByTier[tier];
    if (!Number.isInteger(maxRounds) || maxRounds < 0 || maxRounds > 10) {
      errors.push(`amends.maxRoundsByTier.${tier} must be an integer between 0 and 10`);
    }
  }

  if (!config.distribution.cantoFolderPattern.trim()) {
    errors.push("distribution.cantoFolderPattern is required");
  }

  return errors;
};

const parseWorkflowStages = (value: unknown): CampaignWorkflowStage[] => {
  if (!Array.isArray(value)) {
    return defaultWorkflowStages.map((stage) => ({ ...stage, dependencies: [...stage.dependencies] }));
  }
  const stages = value
    .map((item) => {
      const row = asRecord(item);
      if (!row) {
        return null;
      }
      const stageId = asString(row.id)?.toUpperCase() ?? "";
      const title = asString(row.title);
      const mode = asString(row.mode)?.toLowerCase();
      if (!workflowStageIds.has(stageId) || !title) {
        return null;
      }
      if (mode !== "automatic" && mode !== "manual" && mode !== "hybrid") {
        return null;
      }
      return {
        id: stageId as CampaignWorkflowStage["id"],
        title,
        mode: mode as CampaignWorkflowStageMode,
        dependencies: asStringArray(row.dependencies),
      };
    })
    .filter((stage): stage is CampaignWorkflowStage => Boolean(stage));

  if (stages.length === 0) {
    return defaultWorkflowStages.map((stage) => ({ ...stage, dependencies: [...stage.dependencies] }));
  }
  return stages;
};

const parseWorkflowInput = (input: unknown): {
  name: string | null;
  description: string | null;
  status: CampaignWorkflowStatus | null;
  profileId: string | null;
  stages: CampaignWorkflowStage[];
  dependencies: string[];
  hasStages: boolean;
  hasDependencies: boolean;
} => {
  const row = asRecord(input) ?? {};
  const statusRaw = asString(row.status)?.toLowerCase();
  const hasStages = Array.isArray(row.stages);
  const hasDependencies = Array.isArray(row.dependencies);
  return {
    name: asString(row.name),
    description: asString(row.description),
    status: statusRaw ? (statusRaw === "inactive" ? "inactive" : "active") : null,
    profileId: asString(row.profileId),
    stages: hasStages ? parseWorkflowStages(row.stages) : [],
    dependencies: hasDependencies ? asStringArray(row.dependencies) : [],
    hasStages,
    hasDependencies,
  };
};

class CampaignPipelinesStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS campaign_pipeline_profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL CHECK(status IN ('active', 'inactive')),
        config_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS campaign_pipeline_briefs (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        source_type TEXT NOT NULL,
        source_ref TEXT,
        trello_board_id TEXT,
        trello_card_id TEXT,
        payload_json TEXT NOT NULL,
        parsed_json TEXT NOT NULL,
        status TEXT NOT NULL,
        validation_errors_json TEXT NOT NULL,
        tier TEXT,
        concept_mode TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (profile_id) REFERENCES campaign_pipeline_profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS campaign_pipeline_events (
        id TEXT PRIMARY KEY,
        brief_id TEXT,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS campaign_pipeline_production_jobs (
        id TEXT PRIMARY KEY,
        brief_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'succeeded', 'failed')),
        executor_mode TEXT NOT NULL CHECK(executor_mode IN ('desktop_bridge')),
        payload_json TEXT NOT NULL,
        result_json TEXT,
        error_code TEXT,
        error_detail TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS campaign_pipeline_qa_reviews (
        id TEXT PRIMARY KEY,
        brief_id TEXT NOT NULL,
        production_job_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending_approval', 'approved', 'rework_required', 'escalated_manual')),
        amend_round INTEGER NOT NULL,
        max_amend_rounds INTEGER NOT NULL,
        escalation_required INTEGER NOT NULL DEFAULT 0,
        contact_sheet_json TEXT NOT NULL,
        decision_notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        decided_at TEXT,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE,
        FOREIGN KEY (production_job_id) REFERENCES campaign_pipeline_production_jobs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS campaign_pipeline_distributions (
        id TEXT PRIMARY KEY,
        brief_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('published')),
        folder_path TEXT NOT NULL,
        assets_json TEXT NOT NULL,
        metadata_json TEXT NOT NULL,
        trello_notification_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        published_at TEXT NOT NULL,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS campaign_pipeline_trello_updates (
        id TEXT PRIMARY KEY,
        brief_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'sent')),
        message TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        sent_at TEXT,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_briefs_status ON campaign_pipeline_briefs(status, updated_at DESC);
      CREATE TABLE IF NOT EXISTS campaign_pipeline_concepts (
        id TEXT PRIMARY KEY,
        brief_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('draft', 'approved', 'amend_requested', 'escalated_manual')),
        concept_json TEXT NOT NULL,
        feedback_json TEXT NOT NULL,
        amend_round INTEGER NOT NULL,
        max_amend_rounds INTEGER NOT NULL,
        escalation_required INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        approved_at TEXT,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS campaign_pipeline_ingest_events (
        id TEXT PRIMARY KEY,
        source_type TEXT NOT NULL,
        idempotency_key TEXT NOT NULL UNIQUE,
        source_ref TEXT,
        brief_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS campaign_pipeline_ingest_cursors (
        id TEXT PRIMARY KEY,
        source_type TEXT NOT NULL,
        profile_id TEXT NOT NULL,
        cursor TEXT,
        last_polled_at TEXT NOT NULL,
        total_ingested INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS campaign_pipeline_automation_runs (
        id TEXT PRIMARY KEY,
        brief_id TEXT NOT NULL,
        trigger_type TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('completed', 'paused', 'failed')),
        pause_reason TEXT,
        steps_json TEXT NOT NULL,
        final_status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (brief_id) REFERENCES campaign_pipeline_briefs(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS campaign_pipeline_worker_config (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 0,
        interval_ms INTEGER NOT NULL DEFAULT 60000,
        auto_concept_approve INTEGER NOT NULL DEFAULT 1,
        auto_qa_approve INTEGER NOT NULL DEFAULT 0,
        last_run_at TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS campaign_pipeline_workflows (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('active', 'inactive')),
        description TEXT,
        stages_json TEXT NOT NULL,
        dependencies_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (profile_id) REFERENCES campaign_pipeline_profiles(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS campaign_pipeline_workflow_integrations (
        workflow_id TEXT PRIMARY KEY,
        webhook_json TEXT,
        notifications_json TEXT,
        cron_json TEXT,
        approval_json TEXT,
        rules_json TEXT,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (workflow_id) REFERENCES campaign_pipeline_workflows(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS campaign_pipeline_workflow_executions (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        trigger_type TEXT NOT NULL CHECK(trigger_type IN ('manual', 'webhook', 'cron')),
        status TEXT NOT NULL CHECK(status IN ('completed', 'paused', 'failed')),
        pause_reason TEXT,
        steps_json TEXT NOT NULL,
        actions_json TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (workflow_id) REFERENCES campaign_pipeline_workflows(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_events_brief ON campaign_pipeline_events(brief_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_prod_jobs_brief ON campaign_pipeline_production_jobs(brief_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_qa_brief ON campaign_pipeline_qa_reviews(brief_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_dist_brief ON campaign_pipeline_distributions(brief_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_trello_brief ON campaign_pipeline_trello_updates(brief_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_concepts_brief ON campaign_pipeline_concepts(brief_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_ingest_key ON campaign_pipeline_ingest_events(idempotency_key);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_campaign_pipeline_ingest_cursor_unique
        ON campaign_pipeline_ingest_cursors(source_type, profile_id);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_automation_runs_brief
        ON campaign_pipeline_automation_runs(brief_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_workflows_profile
        ON campaign_pipeline_workflows(profile_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_campaign_pipeline_workflow_executions_workflow
        ON campaign_pipeline_workflow_executions(workflow_id, created_at DESC);
    `);

    this.seedDefaultProfile();
    this.seedDefaultWorkerConfig();
    this.seedDefaultWorkflow();
  }

  private seedDefaultProfile() {
    const now = isoNow();
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_profiles (
            id, name, description, status, config_json, created_at, updated_at
          ) VALUES (?, ?, ?, 'active', ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            description = excluded.description,
            status = excluded.status,
            config_json = excluded.config_json,
            updated_at = excluded.updated_at
        `,
      )
      .run(
        "arc_default",
        "ARC Default",
        "Default profile for campaign pipeline behavior.",
        JSON.stringify(defaultProfileConfig),
        now,
        now,
      );
  }

  private seedDefaultWorkerConfig() {
    const now = isoNow();
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_worker_config (
            id, profile_id, enabled, interval_ms, auto_concept_approve, auto_qa_approve, last_run_at, updated_at
          ) VALUES ('campaign_worker_default', 'arc_default', 0, 60000, 1, 0, NULL, ?)
          ON CONFLICT(id) DO UPDATE SET
            profile_id = excluded.profile_id,
            updated_at = excluded.updated_at
        `,
      )
      .run(now);
  }

  private seedDefaultWorkflow() {
    const now = isoNow();
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_workflows (
            id, profile_id, name, status, description, stages_json, dependencies_json, created_at, updated_at
          ) VALUES (
            'arc_campaign_stage_a_f',
            'arc_default',
            'ARC Campaign Stage A-F',
            'active',
            'Default campaign workflow orchestrating Stage A through Stage F.',
            ?,
            ?,
            ?,
            ?
          )
          ON CONFLICT(id) DO UPDATE SET
            profile_id = excluded.profile_id,
            name = excluded.name,
            status = excluded.status,
            description = excluded.description,
            stages_json = excluded.stages_json,
            dependencies_json = excluded.dependencies_json,
            updated_at = excluded.updated_at
        `,
      )
      .run(
        JSON.stringify(defaultWorkflowStages),
        JSON.stringify(["campaign-pipelines", "trello", "rag", "indesign", "canto"]),
        now,
        now,
      );
  }

  private hasTable(tableName: string): boolean {
    const row = this.db
      .prepare(
        `
          SELECT name
          FROM sqlite_master
          WHERE type = 'table' AND name = ?
          LIMIT 1
        `,
      )
      .get(tableName) as { name: string } | undefined;
    return Boolean(row?.name);
  }

  private queueTrelloUpdate(input: {
    briefId: string;
    stage: string;
    message: string;
    payload: Record<string, unknown>;
  }) {
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_trello_updates (id, brief_id, stage, status, message, payload_json, created_at, sent_at)
          VALUES (?, ?, ?, 'pending', ?, ?, ?, NULL)
        `,
      )
      .run(
        `campaign_trello_${randomUUID()}`,
        input.briefId,
        input.stage,
        input.message,
        JSON.stringify(input.payload),
        isoNow(),
      );
  }

  listTrelloUpdates(briefId: string): Array<{
    id: string;
    briefId: string;
    stage: string;
    status: TrelloUpdateStatus;
    message: string;
    payload: Record<string, unknown>;
    createdAt: string;
    sentAt: string | null;
  }> {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            brief_id AS briefId,
            stage,
            status,
            message,
            payload_json AS payloadJson,
            created_at AS createdAt,
            sent_at AS sentAt
          FROM campaign_pipeline_trello_updates
          WHERE brief_id = ?
          ORDER BY created_at ASC
        `,
      )
      .all(briefId) as Array<{
      id: string;
      briefId: string;
      stage: string;
      status: TrelloUpdateStatus;
      message: string;
      payloadJson: string;
      createdAt: string;
      sentAt: string | null;
    }>;

    return rows.map((row) => ({
      id: row.id,
      briefId: row.briefId,
      stage: row.stage,
      status: row.status,
      message: row.message,
      payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
      createdAt: row.createdAt,
      sentAt: row.sentAt,
    }));
  }

  syncPendingTrelloUpdates(briefId: string): {
    syncedCount: number;
    updates: Array<{
      id: string;
      stage: string;
      message: string;
      payload: Record<string, unknown>;
      sentAt: string;
    }>;
  } {
    const pending = this.db
      .prepare(
        `
          SELECT id, stage, message, payload_json AS payloadJson
          FROM campaign_pipeline_trello_updates
          WHERE brief_id = ? AND status = 'pending'
          ORDER BY created_at ASC
        `,
      )
      .all(briefId) as Array<{ id: string; stage: string; message: string; payloadJson: string }>;

    const sentAt = isoNow();
    const updates = pending.map((row) => ({
      id: row.id,
      stage: row.stage,
      message: row.message,
      payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
      sentAt,
    }));

    if (pending.length > 0) {
      const ids = pending.map((row) => row.id);
      for (const id of ids) {
        this.db
          .prepare(
            `
              UPDATE campaign_pipeline_trello_updates
              SET status = 'sent', sent_at = ?
              WHERE id = ?
            `,
          )
          .run(sentAt, id);
      }
    }

    return {
      syncedCount: updates.length,
      updates,
    };
  }

  ingestTrelloBrief(input: {
    profileId: string;
    trelloEvent: unknown;
    idempotencyKey?: string | null;
    sourceRef?: string | null;
  }):
    | {
        replayed: boolean;
        idempotencyKey: string;
        brief: {
          id: string;
          status: BriefStatus;
          parsed: ParsedCampaignBrief;
          validationErrors: string[];
          conceptMode: ConceptMode;
          nextStage: "stage_a_rework" | "stage_b_ready";
        };
      }
    | { error: "profile_not_found"; idempotencyKey: string } {
    const profile = this.getProfile(input.profileId);
    const idempotencyKey =
      asString(input.idempotencyKey) ??
      asString(input.sourceRef) ??
      asString(asRecord(input.trelloEvent)?.id) ??
      `trello_ingest_${randomUUID()}`;
    if (!profile) {
      return { error: "profile_not_found", idempotencyKey };
    }

    const existing = this.db
      .prepare(
        `
          SELECT brief_id AS briefId
          FROM campaign_pipeline_ingest_events
          WHERE idempotency_key = ?
          LIMIT 1
        `,
      )
      .get(idempotencyKey) as { briefId: string } | undefined;

    if (existing?.briefId) {
      const brief = this.getBrief(existing.briefId);
      if (brief) {
        return {
          replayed: true,
          idempotencyKey,
          brief: {
            id: brief.id,
            status: brief.status,
            parsed: brief.parsed,
            validationErrors: brief.validationErrors,
            conceptMode: brief.conceptMode ?? (brief.parsed.isConceptAutoEligible ? "automated" : "manual"),
            nextStage: brief.status === "validation_failed" ? "stage_a_rework" : "stage_b_ready",
          },
        };
      }
    }

    const payload = buildTrelloIngestPayload({
      trelloEvent: input.trelloEvent,
      sourceRefFallback: input.sourceRef ?? null,
    });
    const validated = this.createValidatedBrief({
      profileId: profile.id,
      payload,
    });

    if (!validated) {
      return { error: "profile_not_found", idempotencyKey };
    }

    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_ingest_events (
            id, source_type, idempotency_key, source_ref, brief_id, payload_json, created_at
          ) VALUES (?, 'trello', ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `campaign_ingest_${randomUUID()}`,
        idempotencyKey,
        asString(payload.sourceRef),
        validated.id,
        JSON.stringify(payload),
        isoNow(),
      );

    this.recordEvent({
      briefId: validated.id,
      eventType: "trello.ingest.received",
      payload: {
        idempotencyKey,
        sourceRef: asString(payload.sourceRef),
      },
    });

    return {
      replayed: false,
      idempotencyKey,
      brief: validated,
    };
  }

  getTrelloPollerState(profileId: string): {
    profileId: string;
    cursor: string | null;
    lastPolledAt: string | null;
    totalIngested: number;
  } {
    const row = this.db
      .prepare(
        `
          SELECT
            profile_id AS profileId,
            cursor,
            last_polled_at AS lastPolledAt,
            total_ingested AS totalIngested
          FROM campaign_pipeline_ingest_cursors
          WHERE source_type = 'trello' AND profile_id = ?
          LIMIT 1
        `,
      )
      .get(profileId) as
      | { profileId: string; cursor: string | null; lastPolledAt: string; totalIngested: number }
      | undefined;

    return {
      profileId,
      cursor: row?.cursor ?? null,
      lastPolledAt: row?.lastPolledAt ?? null,
      totalIngested: Number(row?.totalIngested ?? 0),
    };
  }

  pollTrelloIngest(input: {
    profileId: string;
    events: unknown[];
    cursor?: string | null;
  }):
    | {
        profileId: string;
        polledCount: number;
        createdCount: number;
        replayedCount: number;
        cursor: string | null;
        items: Array<{
          sourceRef: string;
          replayed: boolean;
          briefId: string;
          status: BriefStatus;
        }>;
      }
    | { error: "profile_not_found" } {
    const profile = this.getProfile(input.profileId);
    if (!profile) {
      return { error: "profile_not_found" };
    }

    const events = Array.isArray(input.events) ? input.events : [];
    const items: Array<{ sourceRef: string; replayed: boolean; briefId: string; status: BriefStatus }> = [];
    let replayedCount = 0;
    let createdCount = 0;

    for (let index = 0; index < events.length; index += 1) {
      const event = events[index];
      const payload = buildTrelloIngestPayload({
        trelloEvent: event,
      });
      const sourceRef = asString(payload.sourceRef) ?? `poll_event_${index + 1}`;
      const idempotencyKey = `campaign_poll:${profile.id}:${sourceRef}`;
      const result = this.ingestTrelloBrief({
        profileId: profile.id,
        trelloEvent: event,
        idempotencyKey,
        sourceRef,
      });
      if ("error" in result) {
        continue;
      }
      if (result.replayed) {
        replayedCount += 1;
      } else {
        createdCount += 1;
      }
      items.push({
        sourceRef,
        replayed: result.replayed,
        briefId: result.brief.id,
        status: result.brief.status,
      });
    }

    const latestEvent = events.length > 0 ? asRecord(events[events.length - 1]) : null;
    const latestAction = asRecord(latestEvent?.action);
    const resolvedCursor = asString(input.cursor) ?? asString(latestAction?.date) ?? isoNow();
    const now = isoNow();
    const currentState = this.getTrelloPollerState(profile.id);
    const totalIngested = currentState.totalIngested + createdCount;

    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_ingest_cursors (
            id, source_type, profile_id, cursor, last_polled_at, total_ingested, updated_at
          ) VALUES (?, 'trello', ?, ?, ?, ?, ?)
          ON CONFLICT(source_type, profile_id) DO UPDATE SET
            cursor = excluded.cursor,
            last_polled_at = excluded.last_polled_at,
            total_ingested = excluded.total_ingested,
            updated_at = excluded.updated_at
        `,
      )
      .run(`campaign_poll_cursor_${profile.id}`, profile.id, resolvedCursor, now, totalIngested, now);

    this.recordEvent({
      briefId: null,
      eventType: "trello.poll.completed",
      payload: {
        profileId: profile.id,
        polledCount: events.length,
        createdCount,
        replayedCount,
        cursor: resolvedCursor,
      },
    });

    return {
      profileId: profile.id,
      polledCount: events.length,
      createdCount,
      replayedCount,
      cursor: resolvedCursor,
      items,
    };
  }

  listProfiles(): Array<{ id: string; name: string; status: string; description: string | null }> {
    return this.db
      .prepare(
        `
          SELECT id, name, status, description
          FROM campaign_pipeline_profiles
          ORDER BY id ASC
        `,
      )
      .all() as Array<{ id: string; name: string; status: string; description: string | null }>;
  }

  listWorkflows(profileId?: string | null): CampaignWorkflow[] {
    const hasProfileFilter = Boolean(asString(profileId));
    const rows = (hasProfileFilter
      ? this.db
          .prepare(
            `
              SELECT
                id,
                profile_id AS profileId,
                name,
                status,
                description,
                stages_json AS stagesJson,
                dependencies_json AS dependenciesJson,
                created_at AS createdAt,
                updated_at AS updatedAt
              FROM campaign_pipeline_workflows
              WHERE profile_id = ?
              ORDER BY updated_at DESC, id ASC
            `,
          )
          .all(asString(profileId))
      : this.db
          .prepare(
            `
              SELECT
                id,
                profile_id AS profileId,
                name,
                status,
                description,
                stages_json AS stagesJson,
                dependencies_json AS dependenciesJson,
                created_at AS createdAt,
                updated_at AS updatedAt
              FROM campaign_pipeline_workflows
              ORDER BY updated_at DESC, id ASC
            `,
          )
          .all()) as Array<{
      id: string;
      profileId: string;
      name: string;
      status: CampaignWorkflowStatus;
      description: string | null;
      stagesJson: string;
      dependenciesJson: string;
      createdAt: string;
      updatedAt: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      profileId: row.profileId,
      name: row.name,
      status: row.status,
      description: row.description,
      stages: parseWorkflowStages(JSON.parse(row.stagesJson) as unknown),
      dependencies: asStringArray(JSON.parse(row.dependenciesJson) as unknown),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }

  createWorkflow(input: unknown): CampaignWorkflow | { error: "profile_not_found" | "name_required" } {
    const payload = parseWorkflowInput(input);
    if (!payload.name) {
      return { error: "name_required" };
    }
    const profileId = payload.profileId ?? "arc_default";
    if (!this.getProfile(profileId)) {
      return { error: "profile_not_found" };
    }
    const id = `campaign_workflow_${randomUUID()}`;
    const now = isoNow();
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_workflows (
            id, profile_id, name, status, description, stages_json, dependencies_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        profileId,
        payload.name,
        payload.status ?? "active",
        payload.description,
        JSON.stringify(payload.hasStages ? payload.stages : defaultWorkflowStages),
        JSON.stringify(payload.hasDependencies ? payload.dependencies : []),
        now,
        now,
      );
    const created = this.listWorkflows(null).find((item) => item.id === id);
    if (!created) {
      throw new Error("Failed to create workflow");
    }
    this.recordEvent({
      briefId: null,
      eventType: "workflow.created",
      payload: { workflowId: created.id, profileId: created.profileId },
    });
    return created;
  }

  updateWorkflow(id: string, input: unknown): CampaignWorkflow | { error: "workflow_not_found" | "profile_not_found" | "name_required" } {
    const workflowId = asString(id);
    if (!workflowId) {
      return { error: "workflow_not_found" };
    }
    const current = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!current) {
      return { error: "workflow_not_found" };
    }
    const payload = parseWorkflowInput(input);
    const profileId = payload.profileId ?? current.profileId;
    if (!this.getProfile(profileId)) {
      return { error: "profile_not_found" };
    }
    const name = payload.name ?? current.name;
    if (!name) {
      return { error: "name_required" };
    }
    const next: CampaignWorkflow = {
      ...current,
      profileId,
      name,
      status: payload.status ?? current.status,
      description: payload.description ?? current.description,
      stages: payload.hasStages ? payload.stages : current.stages,
      dependencies: payload.hasDependencies ? payload.dependencies : current.dependencies,
      updatedAt: isoNow(),
    };
    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_workflows
          SET profile_id = ?, name = ?, status = ?, description = ?, stages_json = ?, dependencies_json = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        next.profileId,
        next.name,
        next.status,
        next.description,
        JSON.stringify(next.stages),
        JSON.stringify(next.dependencies),
        next.updatedAt,
        workflowId,
      );
    this.recordEvent({
      briefId: null,
      eventType: "workflow.updated",
      payload: { workflowId, profileId: next.profileId },
    });
    return next;
  }

  deleteWorkflow(id: string): boolean {
    const workflowId = asString(id);
    if (!workflowId) {
      return false;
    }
    const result = this.db.prepare(`DELETE FROM campaign_pipeline_workflows WHERE id = ?`).run(workflowId);
    if (Number(result.changes ?? 0) > 0) {
      this.recordEvent({
        briefId: null,
        eventType: "workflow.deleted",
        payload: { workflowId },
      });
      return true;
    }
    return false;
  }

  getWorkflowIntegrations(workflowId: string): CampaignWorkflowIntegrations | { error: "workflow_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const row = this.db
      .prepare(
        `
          SELECT
            workflow_id AS workflowId,
            webhook_json AS webhookJson,
            notifications_json AS notificationsJson,
            cron_json AS cronJson,
            approval_json AS approvalJson,
            rules_json AS rulesJson,
            updated_at AS updatedAt
          FROM campaign_pipeline_workflow_integrations
          WHERE workflow_id = ?
          LIMIT 1
        `,
      )
      .get(workflowId) as
      | {
          workflowId: string;
          webhookJson: string | null;
          notificationsJson: string | null;
          cronJson: string | null;
          approvalJson: string | null;
          rulesJson: string | null;
          updatedAt: string;
        }
      | undefined;

    if (!row) {
      return {
        workflowId,
        webhook: null,
        notifications: null,
        cron: null,
        approval: null,
        rules: null,
        updatedAt: isoNow(),
      };
    }

    return {
      workflowId: row.workflowId,
      webhook: row.webhookJson ? (JSON.parse(row.webhookJson) as Record<string, unknown>) : null,
      notifications: row.notificationsJson ? (JSON.parse(row.notificationsJson) as Record<string, unknown>) : null,
      cron: row.cronJson ? (JSON.parse(row.cronJson) as Record<string, unknown>) : null,
      approval: row.approvalJson ? (JSON.parse(row.approvalJson) as Record<string, unknown>) : null,
      rules: row.rulesJson ? (JSON.parse(row.rulesJson) as Record<string, unknown>) : null,
      updatedAt: row.updatedAt,
    };
  }

  updateWorkflowIntegrations(
    workflowId: string,
    input: unknown,
  ): CampaignWorkflowIntegrations | { error: "workflow_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const payload = asRecord(input) ?? {};
    const next: CampaignWorkflowIntegrations = {
      workflowId,
      webhook: asRecord(payload.webhook),
      notifications: asRecord(payload.notifications),
      cron: asRecord(payload.cron),
      approval: asRecord(payload.approval),
      rules: asRecord(payload.rules),
      updatedAt: isoNow(),
    };
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_workflow_integrations (
            workflow_id, webhook_json, notifications_json, cron_json, approval_json, rules_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(workflow_id) DO UPDATE SET
            webhook_json = excluded.webhook_json,
            notifications_json = excluded.notifications_json,
            cron_json = excluded.cron_json,
            approval_json = excluded.approval_json,
            rules_json = excluded.rules_json,
            updated_at = excluded.updated_at
        `,
      )
      .run(
        workflowId,
        next.webhook ? JSON.stringify(next.webhook) : null,
        next.notifications ? JSON.stringify(next.notifications) : null,
        next.cron ? JSON.stringify(next.cron) : null,
        next.approval ? JSON.stringify(next.approval) : null,
        next.rules ? JSON.stringify(next.rules) : null,
        next.updatedAt,
      );

    this.recordEvent({
      briefId: null,
      eventType: "workflow.integrations.updated",
      payload: { workflowId },
    });
    return next;
  }

  private dispatchApprovalRequest(input: {
    workflowId: string;
    approvalConfig: Record<string, unknown>;
    executionPayload: Record<string, unknown>;
  }): { ok: boolean; action: Record<string, unknown> } {
    if (!this.hasTable("approval_requests")) {
      return {
        ok: false,
        action: { type: "approval", status: "failed", error: "approval_plugin_unavailable" },
      };
    }
    const approvalWorkflowId = asString(input.approvalConfig.workflowId);
    if (!approvalWorkflowId) {
      return {
        ok: false,
        action: { type: "approval", status: "failed", error: "approval_workflow_id_missing" },
      };
    }
    const requestId = `approval_req_${randomUUID()}`;
    const now = isoNow();
    const action = asString(input.executionPayload.action) ?? "dispatch";
    this.db
      .prepare(
        `
          INSERT INTO approval_requests (
            id, workflow_id, resource_type, resource_id, action, requester_id, status, metadata, created_at, updated_at, approved_at, rejected_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, NULL, NULL)
        `,
      )
      .run(
        requestId,
        approvalWorkflowId,
        "campaign_workflow",
        input.workflowId,
        action,
        "system:campaign-pipelines",
        JSON.stringify({ executionPayload: input.executionPayload }),
        now,
        now,
      );
    return {
      ok: true,
      action: { type: "approval", status: "created", requestId, workflowId: approvalWorkflowId },
    };
  }

  private dispatchNotification(input: {
    executionId: string;
    config: Record<string, unknown>;
    status: CampaignWorkflowExecutionStatus;
    pauseReason: string | null;
  }): { ok: boolean; action: Record<string, unknown> } {
    if (!this.hasTable("notification_deliveries")) {
      return { ok: false, action: { type: "notifications", status: "failed", error: "notifications_plugin_unavailable" } };
    }
    const deliveryId = `notification_delivery_${randomUUID()}`;
    const channelId = asString(input.config.channelId) ?? "channel_default";
    const eventType = asString(input.config.eventType) ?? "campaign.workflow.execution";
    const severityRaw = asString(input.config.severity)?.toLowerCase();
    const severity = severityRaw === "warn" || severityRaw === "error" ? severityRaw : "info";
    const detail = `workflow execution ${input.executionId} status=${input.status}${input.pauseReason ? ` pause=${input.pauseReason}` : ""}`;
    this.db
      .prepare(
        `
          INSERT INTO notification_deliveries (id, rule_id, channel_id, event_type, severity, status, detail, created_at)
          VALUES (?, ?, ?, ?, ?, 'success', ?, ?)
        `,
      )
      .run(deliveryId, asString(input.config.ruleId), channelId, eventType, severity, detail, isoNow());
    return { ok: true, action: { type: "notifications", status: "sent", deliveryId, channelId, eventType } };
  }

  private dispatchWebhook(input: {
    executionId: string;
    config: Record<string, unknown>;
    payload: Record<string, unknown>;
  }): { ok: boolean; action: Record<string, unknown> } {
    if (!this.hasTable("webhook_endpoints") || !this.hasTable("webhook_deliveries")) {
      return { ok: false, action: { type: "webhook", status: "failed", error: "webhooks_plugin_unavailable" } };
    }
    const endpointId = asString(input.config.endpointId);
    if (!endpointId) {
      return { ok: false, action: { type: "webhook", status: "failed", error: "endpoint_id_missing" } };
    }
    const endpoint = this.db
      .prepare(
        `
          SELECT id, name, max_attempts AS maxAttempts
          FROM webhook_endpoints
          WHERE id = ? AND enabled = 1
          LIMIT 1
        `,
      )
      .get(endpointId) as { id: string; name: string; maxAttempts: number } | undefined;
    if (!endpoint) {
      return { ok: false, action: { type: "webhook", status: "failed", error: "endpoint_not_found", endpointId } };
    }
    const deliveryId = `webhook_delivery_${randomUUID()}`;
    const eventName = asString(input.config.eventName) ?? "campaign.workflow.execution";
    const now = isoNow();
    this.db
      .prepare(
        `
          INSERT INTO webhook_deliveries (
            id, endpoint_id, endpoint_name, event_name, status, attempts, max_attempts, response_status,
            last_error, payload, created_at, updated_at, last_attempt_at, next_attempt_at
          ) VALUES (?, ?, ?, ?, 'pending', 0, ?, NULL, NULL, ?, ?, ?, NULL, ?)
        `,
      )
      .run(
        deliveryId,
        endpoint.id,
        endpoint.name,
        eventName,
        Math.max(1, Number(endpoint.maxAttempts ?? 3)),
        JSON.stringify({ executionId: input.executionId, payload: input.payload }),
        now,
        now,
        now,
      );
    return { ok: true, action: { type: "webhook", status: "queued", deliveryId, endpointId } };
  }

  private dispatchCron(input: { config: Record<string, unknown> }): { ok: boolean; action: Record<string, unknown> } {
    if (!this.hasTable("cron_jobs") || !this.hasTable("cron_runs") || !this.hasTable("cron_dispatches")) {
      return { ok: false, action: { type: "cron", status: "failed", error: "cron_plugin_unavailable" } };
    }
    const jobId = asString(input.config.jobId);
    if (!jobId) {
      return { ok: true, action: { type: "cron", status: "skipped", reason: "cron_job_id_missing" } };
    }
    const job = this.db
      .prepare(`SELECT id, retry_limit AS retryLimit FROM cron_jobs WHERE id = ? AND enabled = 1 LIMIT 1`)
      .get(jobId) as { id: string; retryLimit: number } | undefined;
    if (!job) {
      return { ok: false, action: { type: "cron", status: "failed", error: "cron_job_not_found", jobId } };
    }

    const now = isoNow();
    const runId = `cron_run_${randomUUID()}`;
    const idempotencyKey = `campaign-workflow:${job.id}:${new Date().toISOString().slice(0, 16)}`;
    this.db
      .prepare(
        `
          INSERT INTO cron_runs (
            id, job_id, status, idempotency_key, started_at, finished_at, attempts, max_attempts, error, result_json, created_at, updated_at
          ) VALUES (?, ?, 'succeeded', ?, ?, ?, 1, ?, NULL, ?, ?, ?)
        `,
      )
      .run(
        runId,
        job.id,
        idempotencyKey,
        now,
        now,
        Math.max(1, Number(job.retryLimit ?? 0) + 1),
        JSON.stringify({ source: "campaign_workflow_dispatch" }),
        now,
        now,
      );
    this.db
      .prepare(
        `
          INSERT OR REPLACE INTO cron_dispatches (
            id, run_id, job_id, idempotency_key, status, attempts, max_attempts, error, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'succeeded', 1, ?, NULL, ?, ?)
        `,
      )
      .run(
        `cron_dispatch_${randomUUID()}`,
        runId,
        job.id,
        idempotencyKey,
        Math.max(1, Number(job.retryLimit ?? 0) + 1),
        now,
        now,
      );
    return { ok: true, action: { type: "cron", status: "dispatched", runId, jobId: job.id } };
  }

  runWorkflowExecution(input: {
    workflowId: string;
    triggerType: CampaignWorkflowTriggerType;
    payload: Record<string, unknown>;
  }): CampaignWorkflowExecution | { error: "workflow_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === input.workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const integrationsResult = this.getWorkflowIntegrations(input.workflowId);
    if ("error" in integrationsResult) {
      return { error: "workflow_not_found" };
    }
    const integrations = integrationsResult;
    const sharedWorkflowDefinition = toSharedWorkflowDefinition(workflow);
    const sharedProfileBinding = toSharedProfileBinding(workflow, integrations);

    const steps: string[] = [];
    const actions: Array<Record<string, unknown>> = [];
    let status: CampaignWorkflowExecutionStatus = "completed";
    let pauseReason: string | null = null;

    if (input.triggerType === "webhook") {
      if (!integrations.webhook) {
        status = "paused";
        pauseReason = "webhook_not_configured";
        steps.push("webhook.missing");
      } else {
        steps.push("webhook.accepted");
      }
    }
    if (input.triggerType === "cron") {
      const cronEnabled = asBoolean(asRecord(integrations.cron)?.enabled) ?? false;
      if (!cronEnabled) {
        status = "paused";
        pauseReason = "cron_disabled";
        steps.push("cron.disabled");
      } else {
        steps.push("cron.accepted");
      }
    }

    if (status === "completed" && integrations.rules) {
      const rulesRow = asRecord(integrations.rules) ?? {};
      const outcomeRaw =
        asString(input.payload.policyOutcome)?.toLowerCase() ??
        asString(rulesRow.defaultOutcome)?.toLowerCase() ??
        "allow";
      steps.push("rules.evaluated");
      if (outcomeRaw === "deny" || outcomeRaw === "block") {
        status = "failed";
        pauseReason = "policy_denied";
        steps.push("rules.denied");
      } else if (outcomeRaw === "require_approval") {
        status = "paused";
        pauseReason = "approval_required";
        steps.push("rules.require_approval");
      } else {
        steps.push("rules.allowed");
      }
    }

    if (status === "completed" && integrations.approval) {
      const approvalRow = asRecord(integrations.approval) ?? {};
      const approvalRequired = asBoolean(approvalRow.required) ?? false;
      if (approvalRequired) {
        const decision = asString(input.payload.approvalDecision)?.toLowerCase();
        if (decision === "approve" || decision === "approved") {
          steps.push("approval.approved");
        } else {
          status = "paused";
          pauseReason = "approval_required";
          steps.push("approval.pending");
        }
      }
    }

    const executionId = `campaign_workflow_exec_${randomUUID()}`;

    if (status === "paused" && pauseReason === "approval_required" && integrations.approval) {
      const approvalDispatch = this.dispatchApprovalRequest({
        workflowId: input.workflowId,
        approvalConfig: asRecord(integrations.approval) ?? {},
        executionPayload: input.payload,
      });
      actions.push(approvalDispatch.action);
      if (approvalDispatch.ok) {
        steps.push("approval.request_created");
      } else {
        status = "failed";
        pauseReason = "approval_dispatch_failed";
        steps.push("approval.request_failed");
      }
    }

    if (status === "completed" && integrations.webhook) {
      const webhookDispatch = this.dispatchWebhook({
        executionId,
        config: asRecord(integrations.webhook) ?? {},
        payload: input.payload,
      });
      actions.push(webhookDispatch.action);
      if (webhookDispatch.ok) {
        steps.push("webhook.dispatched");
      } else {
        status = "failed";
        pauseReason = "webhook_dispatch_failed";
        steps.push("webhook.dispatch_failed");
      }
    }
    if (status === "completed" && integrations.notifications) {
      const notificationDispatch = this.dispatchNotification({
        executionId,
        config: asRecord(integrations.notifications) ?? {},
        status,
        pauseReason,
      });
      actions.push(notificationDispatch.action);
      if (notificationDispatch.ok) {
        steps.push("notifications.dispatched");
      } else {
        status = "failed";
        pauseReason = "notification_dispatch_failed";
        steps.push("notifications.dispatch_failed");
      }
    }
    if (status === "completed" && integrations.cron) {
      const cronDispatch = this.dispatchCron({
        config: asRecord(integrations.cron) ?? {},
      });
      actions.push(cronDispatch.action);
      if (cronDispatch.ok) {
        steps.push("cron.dispatched");
      } else {
        status = "failed";
        pauseReason = "cron_dispatch_failed";
        steps.push("cron.dispatch_failed");
      }
    }
    if (status === "completed") {
      steps.push("workflow.completed");
    }

    const execution: CampaignWorkflowExecution = {
      id: executionId,
      workflowId: input.workflowId,
      triggerType: input.triggerType,
      status,
      pauseReason,
      steps,
      actions,
      payload: input.payload,
      createdAt: isoNow(),
    };
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_workflow_executions (
            id, workflow_id, trigger_type, status, pause_reason, steps_json, actions_json, payload_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        execution.id,
        execution.workflowId,
        execution.triggerType,
        execution.status,
        execution.pauseReason,
        JSON.stringify(execution.steps),
        JSON.stringify(execution.actions),
        JSON.stringify(execution.payload),
        execution.createdAt,
      );
    for (let index = 0; index < execution.steps.length; index += 1) {
      this.recordEvent({
        briefId: null,
        eventType: "workflow.execution.step",
        payload: {
          workflowId: execution.workflowId,
          executionId: execution.id,
          step: execution.steps[index],
          stepIndex: index,
          status: execution.status,
          triggerType: execution.triggerType,
        },
      });
    }
    for (let index = 0; index < execution.actions.length; index += 1) {
      this.recordEvent({
        briefId: null,
        eventType: "workflow.execution.action",
        payload: {
          workflowId: execution.workflowId,
          executionId: execution.id,
          actionIndex: index,
          action: execution.actions[index],
          status: execution.status,
          triggerType: execution.triggerType,
        },
      });
    }
    this.recordEvent({
      briefId: null,
      eventType: "workflow.execution.created",
      payload: {
        workflowId: execution.workflowId,
        executionId: execution.id,
        status: execution.status,
        triggerType: execution.triggerType,
        sharedWorkflowDefinition: {
          id: sharedWorkflowDefinition.id,
          version: sharedWorkflowDefinition.version,
          initialStepId: sharedWorkflowDefinition.initialStepId,
        },
        sharedProfileBinding: {
          profileId: sharedProfileBinding.profileId,
          workflowVersion: sharedProfileBinding.workflowVersion,
          connectorCount: sharedProfileBinding.connectorBindings.length,
        },
      },
    });
    return execution;
  }

  getWorkflowExecution(
    workflowId: string,
    executionId: string,
  ): CampaignWorkflowExecution | { error: "workflow_not_found" | "execution_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            workflow_id AS workflowId,
            trigger_type AS triggerType,
            status,
            pause_reason AS pauseReason,
            steps_json AS stepsJson,
            actions_json AS actionsJson,
            payload_json AS payloadJson,
            created_at AS createdAt
          FROM campaign_pipeline_workflow_executions
          WHERE workflow_id = ? AND id = ?
          LIMIT 1
        `,
      )
      .get(workflowId, executionId) as
      | {
          id: string;
          workflowId: string;
          triggerType: CampaignWorkflowTriggerType;
          status: CampaignWorkflowExecutionStatus;
          pauseReason: string | null;
          stepsJson: string;
          actionsJson: string;
          payloadJson: string;
          createdAt: string;
        }
      | undefined;
    if (!row) {
      return { error: "execution_not_found" };
    }
    return {
      id: row.id,
      workflowId: row.workflowId,
      triggerType: row.triggerType,
      status: row.status,
      pauseReason: row.pauseReason,
      steps: JSON.parse(row.stepsJson) as string[],
      actions: JSON.parse(row.actionsJson) as Array<Record<string, unknown>>,
      payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
      createdAt: row.createdAt,
    };
  }

  retryWorkflowExecution(input: {
    workflowId: string;
    executionId: string;
    mode: "retry" | "resume";
  }): CampaignWorkflowExecution | { error: "workflow_not_found" | "execution_not_found" } {
    const previous = this.getWorkflowExecution(input.workflowId, input.executionId);
    if ("error" in previous) {
      return previous;
    }
    const payload = {
      ...previous.payload,
      retryOfExecutionId: previous.id,
      retryMode: input.mode,
      resumedAt: isoNow(),
    };
    return this.runWorkflowExecution({
      workflowId: input.workflowId,
      triggerType: previous.triggerType,
      payload,
    });
  }

  listWorkflowExecutions(workflowId: string, limit: number): CampaignWorkflowExecution[] | { error: "workflow_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(200, Math.floor(limit))) : 20;
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            workflow_id AS workflowId,
            trigger_type AS triggerType,
            status,
            pause_reason AS pauseReason,
            steps_json AS stepsJson,
            actions_json AS actionsJson,
            payload_json AS payloadJson,
            created_at AS createdAt
          FROM campaign_pipeline_workflow_executions
          WHERE workflow_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(workflowId, safeLimit) as Array<{
      id: string;
      workflowId: string;
      triggerType: CampaignWorkflowTriggerType;
      status: CampaignWorkflowExecutionStatus;
      pauseReason: string | null;
      stepsJson: string;
      actionsJson: string;
      payloadJson: string;
      createdAt: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      workflowId: row.workflowId,
      triggerType: row.triggerType,
      status: row.status,
      pauseReason: row.pauseReason,
      steps: JSON.parse(row.stepsJson) as string[],
      actions: JSON.parse(row.actionsJson) as Array<Record<string, unknown>>,
      payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
      createdAt: row.createdAt,
    }));
  }

  listWorkflowEvents(workflowId: string, limit: number): CampaignWorkflowEvent[] | { error: "workflow_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(200, Math.floor(limit))) : 50;
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            event_type AS eventType,
            payload_json AS payloadJson,
            created_at AS createdAt
          FROM campaign_pipeline_events
          WHERE payload_json LIKE ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(`%"workflowId":"${workflowId}"%`, safeLimit) as Array<{
      id: string;
      eventType: CampaignWorkflowEventType;
      payloadJson: string;
      createdAt: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
      createdAt: row.createdAt,
    }));
  }

  testConnector(provider: string): {
    provider: string;
    status: "connected" | "degraded" | "disconnected";
    ready: boolean;
    checkedAt: string;
    details: string;
  } {
    const normalizedProvider = provider.trim().toLowerCase();
    let status: "connected" | "degraded" | "disconnected" = "disconnected";
    if (this.hasTable("integration_connectors")) {
      const row = this.db
        .prepare(
          `
            SELECT status
            FROM integration_connectors
            WHERE provider = ?
            LIMIT 1
          `,
        )
        .get(normalizedProvider) as { status: string } | undefined;
      const parsed = asString(row?.status)?.toLowerCase();
      if (parsed === "connected" || parsed === "degraded" || parsed === "disconnected") {
        status = parsed;
      }
    }
    const ready = status === "connected" || status === "degraded";
    return {
      provider: normalizedProvider,
      status,
      ready,
      checkedAt: isoNow(),
      details: ready
        ? `${normalizedProvider} connector is ${status}`
        : `${normalizedProvider} connector is disconnected or not configured`,
    };
  }

  previewTrelloPayload(trelloEvent: unknown): Record<string, unknown> {
    return buildTrelloIngestPayload({
      trelloEvent,
      sourceRefFallback: null,
    }) as unknown as Record<string, unknown>;
  }

  private getProfile(profileId: string): { id: string; config: CampaignPipelineProfileConfig } | null {
    const row = this.db
      .prepare(
        `
          SELECT id, config_json AS configJson
          FROM campaign_pipeline_profiles
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(profileId) as { id: string; configJson: string } | undefined;

    if (!row) {
      return null;
    }

    try {
      const parsed = parseProfileConfig(JSON.parse(row.configJson) as unknown);
      return { id: row.id, config: parsed };
    } catch {
      return { id: row.id, config: defaultProfileConfig };
    }
  }

  getProfileSettings(profileId: string): {
    profileId: string;
    name: string;
    status: string;
    description: string | null;
    config: CampaignPipelineProfileConfig;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT id, name, status, description, config_json AS configJson
          FROM campaign_pipeline_profiles
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(profileId) as
      | {
          id: string;
          name: string;
          status: string;
          description: string | null;
          configJson: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    let config = defaultProfileConfig;
    try {
      config = parseProfileConfig(JSON.parse(row.configJson) as unknown);
    } catch {
      config = defaultProfileConfig;
    }

    return {
      profileId: row.id,
      name: row.name,
      status: row.status,
      description: row.description,
      config,
    };
  }

  validateSettingsConfig(rawConfig: unknown): { config: CampaignPipelineProfileConfig; errors: string[] } {
    const config = parseProfileConfig(rawConfig);
    const errors = validateProfileConfig(config);
    return { config, errors };
  }

  updateProfileSettings(input: {
    profileId: string;
    config: unknown;
  }): {
    profileId: string;
    config: CampaignPipelineProfileConfig;
    errors: string[];
  } | null {
    const current = this.getProfileSettings(input.profileId);
    if (!current) {
      return null;
    }

    const { config, errors } = this.validateSettingsConfig(input.config);
    if (errors.length > 0) {
      return {
        profileId: input.profileId,
        config,
        errors,
      };
    }

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_profiles
          SET config_json = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(JSON.stringify(config), isoNow(), input.profileId);

    this.recordEvent({
      briefId: null,
      eventType: "profile.settings.updated",
      payload: {
        profileId: input.profileId,
      },
    });

    return {
      profileId: input.profileId,
      config,
      errors: [],
    };
  }

  private buildBriefFromPayload(payload: unknown, profileConfig: CampaignPipelineProfileConfig): {
    parsed: ParsedCampaignBrief;
    source: { type: string; ref: string | null; boardId: string | null; cardId: string | null };
  } {
    const payloadRecord = asRecord(payload) ?? {};
    const trello = asRecord(payloadRecord.trello);
    const trelloCard = asRecord(trello?.card);
    const brief = asRecord(payloadRecord.brief) ?? asRecord(payloadRecord);

    const tier =
      normalizeTier(brief?.assetTier) ??
      normalizeTier(brief?.tier) ??
      normalizeTier(brief?.assetTierSelection) ??
      normalizeTier(trelloCard?.assetTier) ??
      "bronze";

    const campaignName =
      asString(brief?.campaignName) ?? asString(brief?.campaign) ?? asString(trelloCard?.name) ?? "";
    const campaignObjective =
      asString(brief?.campaignObjective) ?? asString(brief?.objective) ?? asString(brief?.campaignObjectiveText) ?? "";

    const dates =
      normalizeDatesType(brief?.datesType) ??
      normalizeDatesType(brief?.dates) ??
      normalizeDatesType(brief?.dateType) ??
      "single";

    const targetAudience = asString(brief?.targetAudience) ?? asString(brief?.audience) ?? "";
    const locations = asStringArray(brief?.locations ?? brief?.location);
    const keyMessaging = asString(brief?.keyMessaging) ?? asString(brief?.messaging) ?? "";
    const ctas = asStringArray(brief?.ctas ?? brief?.cta);

    const explicitFormats = asStringArray(brief?.requiredFormats ?? brief?.formats);
    const requiredFormats = explicitFormats.length > 0 ? explicitFormats : [...profileConfig.tierDefaults[tier]];

    const brandAssets = asRecord(brief?.brandAssets) ?? {};
    const brandAssetsCantoRef =
      asString(brandAssets.cantoRef) ??
      asString(brief?.brandAssetsCantoRef) ??
      asString(brief?.cantoRef) ??
      "";

    const deadlines =
      asString(brief?.deadlines) ?? asString(brief?.deadline) ?? asString(trelloCard?.due) ?? "";

    const mainSponsor = asString(brief?.mainSponsor);
    const referenceExample = asRecord(brief?.referenceExample);
    const referenceExampleCantoRef = asString(referenceExample?.cantoRef) ?? asString(brief?.referenceExampleCantoRef);
    const notes = asString(brief?.notes);

    const bespokeRequirements = asStringArray(brief?.bespokeRequirements ?? brief?.bespokeAssets);

    const parsed: ParsedCampaignBrief = {
      campaignName,
      campaignObjective,
      dates,
      targetAudience,
      locations,
      keyMessaging,
      ctas,
      assetTier: tier,
      requiredFormats,
      brandAssets: {
        cantoRef: brandAssetsCantoRef,
      },
      mainSponsor,
      referenceExample: {
        cantoRef: referenceExampleCantoRef,
      },
      deadlines,
      notes,
      isBespokeRequested: bespokeRequirements.length > 0,
      isConceptAutoEligible: tier === "bronze" || tier === "silver",
      mandatoryFieldsMissing: [],
    };

    const sourceType = asString(payloadRecord.sourceType) ?? "trello";
    const sourceRef =
      asString(payloadRecord.sourceRef) ?? asString(trelloCard?.id) ?? asString(brief?.trelloCardId) ?? null;
    const boardId = asString(trello?.boardId) ?? asString(trelloCard?.idBoard) ?? asString(brief?.trelloBoardId) ?? null;
    const cardId = asString(trello?.cardId) ?? asString(trelloCard?.id) ?? asString(brief?.trelloCardId) ?? null;

    return {
      parsed,
      source: {
        type: sourceType,
        ref: sourceRef,
        boardId,
        cardId,
      },
    };
  }

  private validateParsedBrief(parsed: ParsedCampaignBrief): string[] {
    const missing: string[] = [];
    if (!parsed.campaignName) {
      missing.push("campaignName");
    }
    if (!parsed.campaignObjective) {
      missing.push("campaignObjective");
    }
    if (!parsed.targetAudience) {
      missing.push("targetAudience");
    }
    if (parsed.locations.length === 0) {
      missing.push("locations");
    }
    if (!parsed.keyMessaging) {
      missing.push("keyMessaging");
    }
    if (parsed.ctas.length === 0) {
      missing.push("ctas");
    }
    if (parsed.requiredFormats.length === 0) {
      missing.push("requiredFormats");
    }
    if (!parsed.brandAssets.cantoRef) {
      missing.push("brandAssets.cantoRef");
    }
    if (!parsed.deadlines) {
      missing.push("deadlines");
    }
    return missing;
  }

  createValidatedBrief(input: { profileId: string; payload: unknown }): {
    id: string;
    status: BriefStatus;
    parsed: ParsedCampaignBrief;
    validationErrors: string[];
    conceptMode: ConceptMode;
    nextStage: "stage_a_rework" | "stage_b_ready";
  } | null {
    const profile = this.getProfile(input.profileId);
    if (!profile) {
      return null;
    }

    const { parsed, source } = this.buildBriefFromPayload(input.payload, profile.config);
    const validationErrors = this.validateParsedBrief(parsed);
    parsed.mandatoryFieldsMissing = validationErrors;

    const status: BriefStatus = validationErrors.length > 0 ? "validation_failed" : "validated";
    const conceptMode: ConceptMode = parsed.isConceptAutoEligible ? "automated" : "manual";
    const now = isoNow();
    const id = `campaign_brief_${randomUUID()}`;

    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_briefs (
            id, profile_id, source_type, source_ref, trello_board_id, trello_card_id,
            payload_json, parsed_json, status, validation_errors_json, tier, concept_mode, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        profile.id,
        source.type,
        source.ref,
        source.boardId,
        source.cardId,
        JSON.stringify(input.payload ?? {}),
        JSON.stringify(parsed),
        status,
        JSON.stringify(validationErrors),
        parsed.assetTier,
        conceptMode,
        now,
        now,
      );

    this.recordEvent({
      briefId: id,
      eventType: "brief.validated",
      payload: {
        status,
        validationErrors,
      },
    });
    this.queueTrelloUpdate({
      briefId: id,
      stage: "stage_a_validation",
      message:
        validationErrors.length > 0
          ? `Brief validation failed. Missing fields: ${validationErrors.join(", ")}`
          : "Brief validated and moved to Stage B.",
      payload: {
        status,
        missingFields: validationErrors,
        nextStage: validationErrors.length > 0 ? "stage_a_rework" : "stage_b_ready",
      },
    });

    return {
      id,
      status,
      parsed,
      validationErrors,
      conceptMode,
      nextStage: validationErrors.length > 0 ? "stage_a_rework" : "stage_b_ready",
    };
  }

  getBrief(id: string): {
    id: string;
    profileId: string;
    status: BriefStatus;
    tier: CampaignTier | null;
    conceptMode: ConceptMode | null;
    parsed: ParsedCampaignBrief;
    validationErrors: string[];
    createdAt: string;
    updatedAt: string;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            profile_id AS profileId,
            status,
            tier,
            concept_mode AS conceptMode,
            parsed_json AS parsedJson,
            validation_errors_json AS validationErrorsJson,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM campaign_pipeline_briefs
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(id) as
      | {
          id: string;
          profileId: string;
          status: BriefStatus;
          tier: CampaignTier | null;
          conceptMode: ConceptMode | null;
          parsedJson: string;
          validationErrorsJson: string;
          createdAt: string;
          updatedAt: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    const parsed = JSON.parse(row.parsedJson) as ParsedCampaignBrief;
    const validationErrors = JSON.parse(row.validationErrorsJson) as string[];

    return {
      id: row.id,
      profileId: row.profileId,
      status: row.status,
      tier: row.tier,
      conceptMode: row.conceptMode,
      parsed,
      validationErrors,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  getLatestConcept(briefId: string): {
    id: string;
    briefId: string;
    status: ConceptStatus;
    concept: Record<string, unknown>;
    feedback: Array<Record<string, unknown>>;
    amendRound: number;
    maxAmendRounds: number;
    escalationRequired: boolean;
    createdAt: string;
    updatedAt: string;
    approvedAt: string | null;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            brief_id AS briefId,
            status,
            concept_json AS conceptJson,
            feedback_json AS feedbackJson,
            amend_round AS amendRound,
            max_amend_rounds AS maxAmendRounds,
            escalation_required AS escalationRequired,
            created_at AS createdAt,
            updated_at AS updatedAt,
            approved_at AS approvedAt
          FROM campaign_pipeline_concepts
          WHERE brief_id = ?
          ORDER BY updated_at DESC
          LIMIT 1
        `,
      )
      .get(briefId) as
      | {
          id: string;
          briefId: string;
          status: ConceptStatus;
          conceptJson: string;
          feedbackJson: string;
          amendRound: number;
          maxAmendRounds: number;
          escalationRequired: number;
          createdAt: string;
          updatedAt: string;
          approvedAt: string | null;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      briefId: row.briefId,
      status: row.status,
      concept: JSON.parse(row.conceptJson) as Record<string, unknown>,
      feedback: JSON.parse(row.feedbackJson) as Array<Record<string, unknown>>,
      amendRound: Number(row.amendRound),
      maxAmendRounds: Number(row.maxAmendRounds),
      escalationRequired: Number(row.escalationRequired) === 1,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      approvedAt: row.approvedAt,
    };
  }

  generateConcept(input: {
    briefId: string;
  }):
    | {
        conceptId: string;
        briefId: string;
        conceptMode: ConceptMode;
        status: ConceptStatus;
        amendRound: number;
        maxAmendRounds: number;
        concept: Record<string, unknown>;
        nextStage: "stage_b_review";
      }
    | { error: "brief_not_found" | "brief_not_ready" } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return { error: "brief_not_found" };
    }
    if (brief.status !== "validated" && brief.status !== "concept_approved") {
      return { error: "brief_not_ready" };
    }

    const now = isoNow();
    const profile = this.getProfile(brief.profileId);
    const maxAmendRounds = profile?.config.amends.maxRoundsByTier[brief.parsed.assetTier] ?? 2;
    const latestConcept = this.getLatestConcept(brief.id);
    const amendRound =
      latestConcept?.status === "amend_requested"
        ? Math.min(latestConcept.amendRound + 1, maxAmendRounds)
        : latestConcept?.amendRound ?? 1;
    const conceptId = `campaign_concept_${randomUUID()}`;

    const conceptMode: ConceptMode = brief.conceptMode ?? (brief.parsed.isConceptAutoEligible ? "automated" : "manual");
    const concept =
      conceptMode === "automated"
        ? {
            mode: "automated",
            variantCount: 1,
            template: {
              source: brief.parsed.referenceExample.cantoRef ? "reference_example" : "semantic_match_stub",
              reference: brief.parsed.referenceExample.cantoRef ?? "library://templates/default",
            },
            campaign: {
              name: brief.parsed.campaignName,
              objective: brief.parsed.campaignObjective,
              tier: brief.parsed.assetTier,
            },
            rulesApplied: {
              requiredFormats: brief.parsed.requiredFormats,
              brandAssetsRef: brief.parsed.brandAssets.cantoRef,
            },
          }
        : {
            mode: "manual",
            assignment: {
              required: true,
              reason: "Tier requires designer concept creation.",
            },
            campaign: {
              name: brief.parsed.campaignName,
              objective: brief.parsed.campaignObjective,
              tier: brief.parsed.assetTier,
            },
          };

    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_concepts (
            id, brief_id, status, concept_json, feedback_json, amend_round, max_amend_rounds,
            escalation_required, created_at, updated_at, approved_at
          ) VALUES (?, ?, 'draft', ?, '[]', ?, ?, 0, ?, ?, NULL)
        `,
      )
      .run(conceptId, brief.id, JSON.stringify(concept), amendRound, maxAmendRounds, now, now);

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_briefs
          SET status = 'validated', updated_at = ?
          WHERE id = ?
        `,
      )
      .run(now, brief.id);

    this.recordEvent({
      briefId: brief.id,
      eventType: "concept.generated",
      payload: {
        conceptId,
        conceptMode,
        amendRound,
        maxAmendRounds,
      },
    });
    this.queueTrelloUpdate({
      briefId: brief.id,
      stage: "stage_b_concept",
      message:
        conceptMode === "automated"
          ? `Automated concept generated (round ${amendRound}/${maxAmendRounds}).`
          : `Manual concept assignment created (round ${amendRound}/${maxAmendRounds}).`,
      payload: {
        conceptId,
        conceptMode,
        amendRound,
        maxAmendRounds,
        nextStage: "stage_b_review",
      },
    });

    return {
      conceptId,
      briefId: brief.id,
      conceptMode,
      status: "draft",
      amendRound,
      maxAmendRounds,
      concept,
      nextStage: "stage_b_review",
    };
  }

  applyConceptFeedback(input: {
    briefId: string;
    decision: "approve" | "amend";
    notes?: string | null;
  }):
    | {
        conceptId: string;
        briefId: string;
        status: ConceptStatus;
        escalationRequired: boolean;
        amendRound: number;
        maxAmendRounds: number;
        nextStage: "stage_c_ready" | "stage_b_review" | "manual_intervention_required";
      }
    | { error: "brief_not_found" | "concept_not_found" } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return { error: "brief_not_found" };
    }
    const concept = this.getLatestConcept(input.briefId);
    if (!concept || concept.status !== "draft") {
      return { error: "concept_not_found" };
    }

    const now = isoNow();
    const notes = asString(input.notes) ?? "";
    const feedback = [
      ...concept.feedback,
      {
        at: now,
        decision: input.decision,
        notes,
      },
    ];

    if (input.decision === "approve") {
      this.db
        .prepare(
          `
            UPDATE campaign_pipeline_concepts
            SET status = 'approved', feedback_json = ?, escalation_required = 0, approved_at = ?, updated_at = ?
            WHERE id = ?
          `,
        )
        .run(JSON.stringify(feedback), now, now, concept.id);
      this.db
        .prepare(
          `
            UPDATE campaign_pipeline_briefs
            SET status = 'concept_approved', updated_at = ?
            WHERE id = ?
          `,
        )
        .run(now, brief.id);

      this.recordEvent({
        briefId: brief.id,
        eventType: "concept.approved",
        payload: {
          conceptId: concept.id,
          amendRound: concept.amendRound,
        },
      });
      this.queueTrelloUpdate({
        briefId: brief.id,
        stage: "stage_b_concept",
        message: "Concept approved. Moving to Stage C production.",
        payload: {
          conceptId: concept.id,
          status: "approved",
          nextStage: "stage_c_ready",
        },
      });

      return {
        conceptId: concept.id,
        briefId: brief.id,
        status: "approved",
        escalationRequired: false,
        amendRound: concept.amendRound,
        maxAmendRounds: concept.maxAmendRounds,
        nextStage: "stage_c_ready",
      };
    }

    const profile = this.getProfile(brief.profileId);
    const manualTriggerEnabled = profile?.config.amends.manualTriggerEnabled ?? true;
    const escalationRequired = concept.amendRound >= concept.maxAmendRounds && manualTriggerEnabled;
    const status: ConceptStatus = escalationRequired ? "escalated_manual" : "amend_requested";
    const nextStage = escalationRequired ? "manual_intervention_required" : "stage_b_review";

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_concepts
          SET status = ?, feedback_json = ?, escalation_required = ?, approved_at = NULL, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(status, JSON.stringify(feedback), escalationRequired ? 1 : 0, now, concept.id);
    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_briefs
          SET status = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(escalationRequired ? "failed" : "validated", now, brief.id);

    this.recordEvent({
      briefId: brief.id,
      eventType: escalationRequired ? "concept.escalated_manual" : "concept.amend_requested",
      payload: {
        conceptId: concept.id,
        amendRound: concept.amendRound,
        maxAmendRounds: concept.maxAmendRounds,
      },
    });
    this.queueTrelloUpdate({
      briefId: brief.id,
      stage: "stage_b_concept",
      message: escalationRequired
        ? "Concept amend limit reached. Escalated to manual intervention."
        : "Concept amend requested. Regenerate concept for next round.",
      payload: {
        conceptId: concept.id,
        status,
        nextStage,
        amendRound: concept.amendRound,
      },
    });

    return {
      conceptId: concept.id,
      briefId: brief.id,
      status,
      escalationRequired,
      amendRound: concept.amendRound,
      maxAmendRounds: concept.maxAmendRounds,
      nextStage,
    };
  }

  evaluateSignals(input: {
    briefId: string;
    signals: Array<{ type: string; key: string; value: string }>;
  }): {
    decision: SignalEvaluationDecision;
    reasonCode:
      | "brief_not_found"
      | "brief_not_validated"
      | "no_approval_signal"
      | "approval_signal_valid"
      | "conflicting_signals"
      | "unsupported_signal_type"
      | "rule_conflict";
    matchedApprovalSignals: Array<{ type: string; key: string; value: string }>;
    matchedRejectionSignals: Array<{ type: string; key: string; value: string }>;
    unsupportedSignals: Array<{ type: string; key: string; value: string }>;
    escalationTarget: string | null;
    diagnostics: {
      scenario: "approval" | "no_signal" | "unsupported_signal" | "rejection" | "ambiguous";
      formatClasses: FormatClass[];
      appliedRules: Array<{ formatClass: FormatClass; decision: SignalEvaluationDecision; escalationTarget: string }>;
      ruleConflict: boolean;
      recommendation: string;
    };
    nextStage: "stage_b_review" | "stage_c_ready";
  } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return {
        decision: "pause",
        reasonCode: "brief_not_found",
        matchedApprovalSignals: [],
        matchedRejectionSignals: [],
        unsupportedSignals: [],
        escalationTarget: "role:campaign_pm",
        diagnostics: {
          scenario: "no_signal",
          formatClasses: ["generic"],
          appliedRules: [],
          ruleConflict: false,
          recommendation: "Create or sync the brief before signal evaluation.",
        },
        nextStage: "stage_b_review",
      };
    }

    if (brief.status !== "validated" && brief.status !== "concept_approved") {
      return {
        decision: "pause",
        reasonCode: "brief_not_validated",
        matchedApprovalSignals: [],
        matchedRejectionSignals: [],
        unsupportedSignals: [],
        escalationTarget: "role:campaign_pm",
        diagnostics: {
          scenario: "no_signal",
          formatClasses: ["generic"],
          appliedRules: [],
          ruleConflict: false,
          recommendation: "Complete Stage A/B validation before evaluating approval signals.",
        },
        nextStage: "stage_b_review",
      };
    }

    const profile = this.getProfile(brief.profileId);
    const config = profile?.config ?? defaultProfileConfig;
    const acceptedTypes = new Set(config.triggerPolicy.acceptedSignals);
    const approvalIndicators = config.triggerPolicy.approvalIndicators.map((item) => item.toLowerCase());
    const rejectionIndicators = config.triggerPolicy.rejectionIndicators.map((item) => item.toLowerCase());

    const matchedApprovalSignals: Array<{ type: string; key: string; value: string }> = [];
    const matchedRejectionSignals: Array<{ type: string; key: string; value: string }> = [];
    const unsupportedSignals: Array<{ type: string; key: string; value: string }> = [];

    for (const signal of input.signals) {
      const normalizedType = normalizeSignalType(signal.type);
      const normalizedSignal = {
        type: String(signal.type ?? "").trim().toLowerCase(),
        key: String(signal.key ?? "").trim(),
        value: String(signal.value ?? "").trim(),
      };

      if (!normalizedType || !acceptedTypes.has(normalizedType)) {
        unsupportedSignals.push(normalizedSignal);
        continue;
      }

      const fingerprint = `${normalizedSignal.key} ${normalizedSignal.value}`.toLowerCase();
      if (approvalIndicators.some((indicator) => fingerprint.includes(indicator))) {
        matchedApprovalSignals.push(normalizedSignal);
      }
      if (rejectionIndicators.some((indicator) => fingerprint.includes(indicator))) {
        matchedRejectionSignals.push(normalizedSignal);
      }
    }

    const parsedFormats = brief.parsed.requiredFormats;
    const detectedFormatClasses = Array.from(
      new Set((parsedFormats.length > 0 ? parsedFormats : ["generic"]).map((formatKey) => resolveFormatClass(formatKey, config.triggerPolicy.decisionTree.formatClassPatterns))),
    );

    const scenario: "approval" | "no_signal" | "unsupported_signal" | "rejection" | "ambiguous" =
      matchedApprovalSignals.length > 0 && matchedRejectionSignals.length > 0
        ? "ambiguous"
        : matchedRejectionSignals.length > 0
          ? "rejection"
          : matchedApprovalSignals.length > 0
            ? "approval"
            : unsupportedSignals.length > 0
              ? "unsupported_signal"
              : "no_signal";

    const appliedRules = detectedFormatClasses.map((formatClass) => {
      const rule = config.triggerPolicy.decisionTree.rulesByFormatClass[formatClass];
      const decision =
        scenario === "approval"
          ? rule.approvalOutcome
          : scenario === "rejection"
            ? rule.rejectionOutcome
            : scenario === "ambiguous"
              ? rule.ambiguousOutcome
              : scenario === "unsupported_signal"
                ? rule.unsupportedSignalOutcome
                : rule.noSignalOutcome;
      return {
        formatClass,
        decision,
        escalationTarget: rule.escalationTarget,
      };
    });
    const outcomeSet = new Set(appliedRules.map((rule) => rule.decision));
    const escalationTargetSet = new Set(appliedRules.map((rule) => rule.escalationTarget));
    const ruleConflict = outcomeSet.size > 1;

    let decision: SignalEvaluationDecision;
    let reasonCode:
      | "brief_not_found"
      | "brief_not_validated"
      | "no_approval_signal"
      | "approval_signal_valid"
      | "conflicting_signals"
      | "unsupported_signal_type"
      | "rule_conflict";

    if (ruleConflict) {
      decision = "pause";
      reasonCode = "rule_conflict";
    } else {
      decision = appliedRules[0]?.decision ?? "ignore";
      reasonCode =
        scenario === "approval"
          ? "approval_signal_valid"
          : scenario === "unsupported_signal"
            ? "unsupported_signal_type"
            : scenario === "rejection" || scenario === "ambiguous"
              ? "conflicting_signals"
              : "no_approval_signal";
    }

    const escalationTarget = decision === "pause" ? (escalationTargetSet.values().next().value ?? "role:campaign_pm") : null;

    if (decision === "proceed") {
      this.db
        .prepare(
          `
            UPDATE campaign_pipeline_briefs
            SET status = 'concept_approved', updated_at = ?
            WHERE id = ?
          `,
        )
        .run(isoNow(), brief.id);
    }

    this.recordEvent({
      briefId: brief.id,
      eventType: "signals.evaluated",
      payload: {
        decision,
        reasonCode,
        matchedApprovalSignals,
        matchedRejectionSignals,
        unsupportedSignals,
        escalationTarget,
        diagnostics: {
          scenario,
          formatClasses: detectedFormatClasses,
          appliedRules,
          ruleConflict,
          recommendation: ruleConflict
            ? "Conflicting format-class rules detected. Resolve policy conflict or split assets by workflow."
            : decision === "pause"
              ? "Signal policy requires clarification before Stage C."
              : decision === "ignore"
                ? "Awaiting qualifying approval signal."
                : "Approval signal accepted.",
        },
      },
    });
    this.queueTrelloUpdate({
      briefId: brief.id,
      stage: "stage_b_gate",
      message:
        decision === "proceed"
          ? "Concept approval signal accepted. Moving to Stage C production."
          : decision === "pause" && reasonCode === "rule_conflict"
            ? "Signal rules conflict across format classes. Clarification requested."
            : decision === "pause"
            ? "Concept approval signal conflict detected. Clarification requested."
            : "No qualifying approval signal detected yet.",
      payload: {
        decision,
        reasonCode,
        escalationTarget,
        nextStage: decision === "proceed" ? "stage_c_ready" : "stage_b_review",
      },
    });

    return {
      decision,
      reasonCode,
      matchedApprovalSignals,
      matchedRejectionSignals,
      unsupportedSignals,
      escalationTarget,
      diagnostics: {
        scenario,
        formatClasses: detectedFormatClasses,
        appliedRules,
        ruleConflict,
        recommendation: ruleConflict
          ? "Conflicting format-class rules detected. Resolve policy conflict or split assets by workflow."
          : decision === "pause"
            ? "Signal policy requires clarification before Stage C."
            : decision === "ignore"
              ? "Awaiting qualifying approval signal."
              : "Approval signal accepted.",
      },
      nextStage: decision === "proceed" ? "stage_c_ready" : "stage_b_review",
    };
  }

  dispatchProductionJob(input: {
    briefId: string;
    payload: unknown;
    executorMode?: ProductionExecutorMode;
  }): {
    jobId: string;
    briefId: string;
    status: ProductionJobStatus;
    executorMode: ProductionExecutorMode;
    payload: ProductionDispatchPayload;
    nextStage: "production_in_progress";
  } | { error: "brief_not_found" | "brief_not_ready" | "invalid_payload"; errors?: string[] } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return { error: "brief_not_found" };
    }
    if (brief.status !== "concept_approved" && brief.status !== "qa_amend") {
      return { error: "brief_not_ready" };
    }

    const parsedPayload = parseProductionDispatchPayload(input.payload, brief);
    if (!parsedPayload.payload || parsedPayload.errors.length > 0) {
      return { error: "invalid_payload", errors: parsedPayload.errors };
    }

    const now = isoNow();
    const id = `campaign_prod_${randomUUID()}`;
    const executorMode = input.executorMode ?? "desktop_bridge";

    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_production_jobs (
            id, brief_id, status, executor_mode, payload_json, result_json, error_code, error_detail,
            attempts, max_attempts, created_at, updated_at, started_at, finished_at
          ) VALUES (?, ?, 'queued', ?, ?, NULL, NULL, NULL, 0, 3, ?, ?, NULL, NULL)
        `,
      )
      .run(id, input.briefId, executorMode, JSON.stringify(parsedPayload.payload), now, now);

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_briefs
          SET status = 'production_in_progress', updated_at = ?
          WHERE id = ?
        `,
      )
      .run(now, input.briefId);

    this.recordEvent({
      briefId: input.briefId,
      eventType: "production.dispatched",
      payload: {
        jobId: id,
        executorMode,
      },
    });

    return {
      jobId: id,
      briefId: input.briefId,
      status: "queued",
      executorMode,
      payload: parsedPayload.payload,
      nextStage: "production_in_progress",
    };
  }

  getProductionJob(jobId: string): {
    id: string;
    briefId: string;
    status: ProductionJobStatus;
    executorMode: ProductionExecutorMode;
    payload: ProductionDispatchPayload;
    result: Record<string, unknown> | null;
    errorCode: string | null;
    errorDetail: string | null;
    attempts: number;
    maxAttempts: number;
    createdAt: string;
    updatedAt: string;
    startedAt: string | null;
    finishedAt: string | null;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            brief_id AS briefId,
            status,
            executor_mode AS executorMode,
            payload_json AS payloadJson,
            result_json AS resultJson,
            error_code AS errorCode,
            error_detail AS errorDetail,
            attempts,
            max_attempts AS maxAttempts,
            created_at AS createdAt,
            updated_at AS updatedAt,
            started_at AS startedAt,
            finished_at AS finishedAt
          FROM campaign_pipeline_production_jobs
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(jobId) as
      | {
          id: string;
          briefId: string;
          status: ProductionJobStatus;
          executorMode: ProductionExecutorMode;
          payloadJson: string;
          resultJson: string | null;
          errorCode: string | null;
          errorDetail: string | null;
          attempts: number;
          maxAttempts: number;
          createdAt: string;
          updatedAt: string;
          startedAt: string | null;
          finishedAt: string | null;
        }
      | undefined;
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      briefId: row.briefId,
      status: row.status,
      executorMode: row.executorMode,
      payload: JSON.parse(row.payloadJson) as ProductionDispatchPayload,
      result: row.resultJson ? (JSON.parse(row.resultJson) as Record<string, unknown>) : null,
      errorCode: row.errorCode,
      errorDetail: row.errorDetail,
      attempts: Number(row.attempts),
      maxAttempts: Number(row.maxAttempts),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
    };
  }

  executeProductionJob(jobId: string): {
    id: string;
    status: ProductionJobStatus;
    result: Record<string, unknown> | null;
    errorCode: string | null;
    errorDetail: string | null;
    attempts: number;
    finishedAt: string | null;
  } | null {
    const current = this.getProductionJob(jobId);
    if (!current) {
      return null;
    }
    if (current.status === "succeeded" || current.status === "failed") {
      return {
        id: current.id,
        status: current.status,
        result: current.result,
        errorCode: current.errorCode,
        errorDetail: current.errorDetail,
        attempts: current.attempts,
        finishedAt: current.finishedAt,
      };
    }

    const startedAt = isoNow();
    const attempts = current.attempts + 1;
    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_production_jobs
          SET status = 'running', attempts = ?, started_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(attempts, startedAt, startedAt, current.id);

    if (current.payload.simulateFailure === true) {
      const finishedAt = isoNow();
      this.db
        .prepare(
          `
            UPDATE campaign_pipeline_production_jobs
            SET status = 'failed', error_code = ?, error_detail = ?, finished_at = ?, updated_at = ?
            WHERE id = ?
          `,
        )
        .run("INDESIGN_DESKTOP_BRIDGE_FAILURE", "Desktop bridge execution failed (simulated).", finishedAt, finishedAt, current.id);
      this.recordEvent({
        briefId: current.briefId,
        eventType: "production.failed",
        payload: {
          jobId: current.id,
          errorCode: "INDESIGN_DESKTOP_BRIDGE_FAILURE",
        },
      });
      return this.executeProductionJob(current.id);
    }

    const artifacts = current.payload.targets.map((target) => {
      const rule = current.payload.rules[target.formatKey];
      const ext = (target.outputExt ?? "jpg").replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
      const safeCampaignName = current.payload.campaignContext.campaignName.replace(/[^a-z0-9]+/gi, "");
      return {
        formatKey: target.formatKey,
        fileName: `${safeCampaignName}_${target.formatKey}_${rule.dimensions.width}x${rule.dimensions.height}_v1.${ext}`,
        dimensions: rule.dimensions,
      };
    });

    const result = {
      executor: current.executorMode,
      runMode: "desktop_bridge_stub",
      artifacts,
      qualityChecks: {
        passed: true,
        checks: current.payload.targets.flatMap((target) => current.payload.rules[target.formatKey]?.qaChecks ?? []),
      },
    };

    const finishedAt = isoNow();
    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_production_jobs
          SET status = 'succeeded', result_json = ?, error_code = NULL, error_detail = NULL, finished_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(JSON.stringify(result), finishedAt, finishedAt, current.id);

    this.recordEvent({
      briefId: current.briefId,
      eventType: "production.succeeded",
      payload: {
        jobId: current.id,
        artifactCount: artifacts.length,
      },
    });

    return this.executeProductionJob(current.id);
  }

  getLatestQaReview(briefId: string): {
    id: string;
    briefId: string;
    productionJobId: string;
    status: QaReviewStatus;
    amendRound: number;
    maxAmendRounds: number;
    escalationRequired: boolean;
    contactSheet: Record<string, unknown>;
    decisionNotes: string | null;
    createdAt: string;
    updatedAt: string;
    decidedAt: string | null;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            brief_id AS briefId,
            production_job_id AS productionJobId,
            status,
            amend_round AS amendRound,
            max_amend_rounds AS maxAmendRounds,
            escalation_required AS escalationRequired,
            contact_sheet_json AS contactSheetJson,
            decision_notes AS decisionNotes,
            created_at AS createdAt,
            updated_at AS updatedAt,
            decided_at AS decidedAt
          FROM campaign_pipeline_qa_reviews
          WHERE brief_id = ?
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get(briefId) as
      | {
          id: string;
          briefId: string;
          productionJobId: string;
          status: QaReviewStatus;
          amendRound: number;
          maxAmendRounds: number;
          escalationRequired: number;
          contactSheetJson: string;
          decisionNotes: string | null;
          createdAt: string;
          updatedAt: string;
          decidedAt: string | null;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      briefId: row.briefId,
      productionJobId: row.productionJobId,
      status: row.status,
      amendRound: Number(row.amendRound),
      maxAmendRounds: Number(row.maxAmendRounds),
      escalationRequired: Number(row.escalationRequired) === 1,
      contactSheet: JSON.parse(row.contactSheetJson) as Record<string, unknown>,
      decisionNotes: row.decisionNotes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      decidedAt: row.decidedAt,
    };
  }

  getLatestSucceededProductionJobId(briefId: string): string | null {
    const row = this.db
      .prepare(
        `
          SELECT id
          FROM campaign_pipeline_production_jobs
          WHERE brief_id = ? AND status = 'succeeded'
          ORDER BY updated_at DESC
          LIMIT 1
        `,
      )
      .get(briefId) as { id: string } | undefined;
    return row?.id ?? null;
  }

  planAutomationForBrief(input: { briefId: string; autoConceptApprove?: boolean; autoQaApprove?: boolean }): {
    briefId: string;
    status: BriefStatus | "not_found";
    conceptMode: ConceptMode | null;
    suggestedAction:
      | "wait_for_brief_completion"
      | "generate_concept"
      | "approve_concept"
      | "dispatch_and_execute_production"
      | "create_qa_review"
      | "approve_qa"
      | "publish_distribution"
      | "noop_completed"
      | "manual_intervention_required"
      | "unknown";
    pauseReason: AutomationPauseReason | null;
  } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return {
        briefId: input.briefId,
        status: "not_found",
        conceptMode: null,
        suggestedAction: "wait_for_brief_completion",
        pauseReason: "brief_not_found",
      };
    }

    const concept = this.getLatestConcept(brief.id);
    const qa = this.getLatestQaReview(brief.id);

    if (brief.status === "validation_failed") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "wait_for_brief_completion",
        pauseReason: "validation_failed",
      };
    }

    if (brief.status === "failed") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "manual_intervention_required",
        pauseReason: "manual_intervention_required",
      };
    }

    if (brief.status === "validated" && !concept) {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "generate_concept",
        pauseReason: null,
      };
    }

    if (concept?.status === "draft") {
      if ((brief.conceptMode ?? "manual") === "manual") {
        return {
          briefId: brief.id,
          status: brief.status,
          conceptMode: brief.conceptMode,
          suggestedAction: "approve_concept",
          pauseReason: "concept_manual_required",
        };
      }
      if (input.autoConceptApprove === false) {
        return {
          briefId: brief.id,
          status: brief.status,
          conceptMode: brief.conceptMode,
          suggestedAction: "approve_concept",
          pauseReason: "concept_review_required",
        };
      }
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "approve_concept",
        pauseReason: null,
      };
    }

    if (brief.status === "concept_approved" || brief.status === "qa_amend") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "dispatch_and_execute_production",
        pauseReason: null,
      };
    }

    if (brief.status === "production_in_progress") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "create_qa_review",
        pauseReason: null,
      };
    }

    if (brief.status === "qa_review") {
      if (!qa || qa.status !== "pending_approval") {
        return {
          briefId: brief.id,
          status: brief.status,
          conceptMode: brief.conceptMode,
          suggestedAction: "create_qa_review",
          pauseReason: null,
        };
      }
      if (input.autoQaApprove === false) {
        return {
          briefId: brief.id,
          status: brief.status,
          conceptMode: brief.conceptMode,
          suggestedAction: "approve_qa",
          pauseReason: "qa_approval_required",
        };
      }
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "approve_qa",
        pauseReason: null,
      };
    }

    if (brief.status === "distribution_in_progress") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "publish_distribution",
        pauseReason: null,
      };
    }

    if (brief.status === "completed") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "noop_completed",
        pauseReason: null,
      };
    }

    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "unknown",
      pauseReason: "unknown_state",
    };
  }

  runAutomationForBrief(input: {
    briefId: string;
    autoConceptApprove?: boolean;
    autoQaApprove?: boolean;
    triggerType?: "manual_run" | "worker_tick";
  }): {
    briefId: string;
    completed: boolean;
    pauseReason: AutomationPauseReason | null;
    steps: string[];
    finalStatus: BriefStatus | "not_found";
  } {
    const steps: string[] = [];
    const autoConceptApprove = input.autoConceptApprove ?? true;
    const autoQaApprove = input.autoQaApprove ?? false;
    const triggerType = input.triggerType ?? "manual_run";
    const startedAt = isoNow();

    for (let iteration = 0; iteration < 20; iteration += 1) {
      const plan = this.planAutomationForBrief({
        briefId: input.briefId,
        autoConceptApprove,
        autoQaApprove,
      });

      if (plan.status === "not_found") {
        const result = {
          briefId: input.briefId,
          completed: false,
          pauseReason: "brief_not_found",
          steps,
          finalStatus: "not_found",
        };
        return result;
      }

      if (plan.pauseReason) {
        const result = {
          briefId: plan.briefId,
          completed: false,
          pauseReason: plan.pauseReason,
          steps,
          finalStatus: plan.status,
        };
        this.recordAutomationRun({
          briefId: plan.briefId,
          triggerType,
          status: "paused",
          pauseReason: plan.pauseReason,
          finalStatus: plan.status,
          steps,
          startedAt,
          finishedAt: isoNow(),
        });
        return result;
      }

      if (plan.suggestedAction === "noop_completed") {
        const result = {
          briefId: plan.briefId,
          completed: true,
          pauseReason: null,
          steps,
          finalStatus: "completed",
        };
        this.recordAutomationRun({
          briefId: plan.briefId,
          triggerType,
          status: "completed",
          pauseReason: null,
          finalStatus: "completed",
          steps,
          startedAt,
          finishedAt: isoNow(),
        });
        return result;
      }

      if (plan.suggestedAction === "generate_concept") {
        const generated = this.generateConcept({ briefId: plan.briefId });
        if ("error" in generated) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }
        steps.push("stage_b.concept_generated");
        continue;
      }

      if (plan.suggestedAction === "approve_concept") {
        const feedback = this.applyConceptFeedback({
          briefId: plan.briefId,
          decision: "approve",
          notes: "Automation auto-approved concept.",
        });
        if ("error" in feedback) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }
        steps.push("stage_b.concept_approved");
        continue;
      }

      if (plan.suggestedAction === "dispatch_and_execute_production") {
        const brief = this.getBrief(plan.briefId);
        if (!brief) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "brief_not_found",
            steps,
            finalStatus: "not_found",
          };
          return result;
        }

        const dispatch = this.dispatchProductionJob({
          briefId: plan.briefId,
          executorMode: "desktop_bridge",
          payload: {
            masterAsset: `${brief.parsed.brandAssets.cantoRef}/master.indd`,
            targets: brief.parsed.requiredFormats.map((formatKey) => ({ formatKey })),
            campaignContext: {
              campaignId: brief.id,
              campaignName: brief.parsed.campaignName,
              tier: brief.parsed.assetTier,
            },
          },
        });

        if ("error" in dispatch) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }

        const executed = this.executeProductionJob(dispatch.jobId);
        if (!executed || executed.status !== "succeeded") {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }
        steps.push("stage_c.production_succeeded");
        continue;
      }

      if (plan.suggestedAction === "create_qa_review") {
        const jobId = this.getLatestSucceededProductionJobId(plan.briefId);
        if (!jobId) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }
        const review = this.createQaReview({ briefId: plan.briefId, productionJobId: jobId });
        if ("error" in review) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }
        steps.push("stage_d.qa_review_created");
        continue;
      }

      if (plan.suggestedAction === "approve_qa") {
        const approved = this.decideQaReview({
          briefId: plan.briefId,
          decision: "approve",
          notes: "Automation auto-approved QA.",
        });
        if ("error" in approved) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }
        steps.push("stage_d.qa_approved");
        continue;
      }

      if (plan.suggestedAction === "publish_distribution") {
        const published = this.publishDistribution({ briefId: plan.briefId, provider: "canto" });
        if ("error" in published) {
          const result = {
            briefId: plan.briefId,
            completed: false,
            pauseReason: "unknown_state",
            steps,
            finalStatus: plan.status,
          };
          this.recordAutomationRun({
            briefId: plan.briefId,
            triggerType,
            status: "failed",
            pauseReason: "unknown_state",
            finalStatus: plan.status,
            steps,
            startedAt,
            finishedAt: isoNow(),
          });
          return result;
        }
        steps.push("stage_e.distribution_published");
        continue;
      }

      const result = {
        briefId: plan.briefId,
        completed: false,
        pauseReason: "unknown_state",
        steps,
        finalStatus: plan.status,
      };
      this.recordAutomationRun({
        briefId: plan.briefId,
        triggerType,
        status: "failed",
        pauseReason: "unknown_state",
        finalStatus: plan.status,
        steps,
        startedAt,
        finishedAt: isoNow(),
      });
      return result;
    }

    const brief = this.getBrief(input.briefId);
    const result = {
      briefId: input.briefId,
      completed: brief?.status === "completed",
      pauseReason: brief?.status === "completed" ? null : "unknown_state",
      steps,
      finalStatus: brief?.status ?? "not_found",
    };
    if (result.finalStatus !== "not_found") {
      this.recordAutomationRun({
        briefId: input.briefId,
        triggerType,
        status: result.completed ? "completed" : "failed",
        pauseReason: result.pauseReason,
        finalStatus: result.finalStatus,
        steps,
        startedAt,
        finishedAt: isoNow(),
      });
    }
    return result;
  }

  private recordAutomationRun(input: {
    briefId: string;
    triggerType: "manual_run" | "worker_tick";
    status: AutomationRunStatus;
    pauseReason: AutomationPauseReason | null;
    finalStatus: BriefStatus;
    steps: string[];
    startedAt: string;
    finishedAt: string;
  }) {
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_automation_runs (
            id, brief_id, trigger_type, status, pause_reason, steps_json, final_status,
            started_at, finished_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `campaign_auto_run_${randomUUID()}`,
        input.briefId,
        input.triggerType,
        input.status,
        input.pauseReason,
        JSON.stringify(input.steps),
        input.finalStatus,
        input.startedAt,
        input.finishedAt,
        input.finishedAt,
      );
  }

  listAutomationRuns(briefId: string, limit = 20): Array<{
    id: string;
    briefId: string;
    triggerType: string;
    status: AutomationRunStatus;
    pauseReason: string | null;
    steps: string[];
    finalStatus: string;
    startedAt: string;
    finishedAt: string;
    createdAt: string;
  }> {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            brief_id AS briefId,
            trigger_type AS triggerType,
            status,
            pause_reason AS pauseReason,
            steps_json AS stepsJson,
            final_status AS finalStatus,
            started_at AS startedAt,
            finished_at AS finishedAt,
            created_at AS createdAt
          FROM campaign_pipeline_automation_runs
          WHERE brief_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(briefId, limit) as Array<{
      id: string;
      briefId: string;
      triggerType: string;
      status: AutomationRunStatus;
      pauseReason: string | null;
      stepsJson: string;
      finalStatus: string;
      startedAt: string;
      finishedAt: string;
      createdAt: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      briefId: row.briefId,
      triggerType: row.triggerType,
      status: row.status,
      pauseReason: row.pauseReason,
      steps: JSON.parse(row.stepsJson) as string[],
      finalStatus: row.finalStatus,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
      createdAt: row.createdAt,
    }));
  }

  getWorkerConfig(): {
    id: string;
    profileId: string;
    enabled: boolean;
    intervalMs: number;
    autoConceptApprove: boolean;
    autoQaApprove: boolean;
    lastRunAt: string | null;
    updatedAt: string;
  } {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            profile_id AS profileId,
            enabled,
            interval_ms AS intervalMs,
            auto_concept_approve AS autoConceptApprove,
            auto_qa_approve AS autoQaApprove,
            last_run_at AS lastRunAt,
            updated_at AS updatedAt
          FROM campaign_pipeline_worker_config
          WHERE id = 'campaign_worker_default'
          LIMIT 1
        `,
      )
      .get() as
      | {
          id: string;
          profileId: string;
          enabled: number;
          intervalMs: number;
          autoConceptApprove: number;
          autoQaApprove: number;
          lastRunAt: string | null;
          updatedAt: string;
        }
      | undefined;

    if (!row) {
      this.seedDefaultWorkerConfig();
      return this.getWorkerConfig();
    }

    return {
      id: row.id,
      profileId: row.profileId,
      enabled: row.enabled === 1,
      intervalMs: Number(row.intervalMs),
      autoConceptApprove: row.autoConceptApprove === 1,
      autoQaApprove: row.autoQaApprove === 1,
      lastRunAt: row.lastRunAt,
      updatedAt: row.updatedAt,
    };
  }

  updateWorkerConfig(input: {
    enabled?: boolean;
    intervalMs?: number;
    profileId?: string;
    autoConceptApprove?: boolean;
    autoQaApprove?: boolean;
  }): {
    id: string;
    profileId: string;
    enabled: boolean;
    intervalMs: number;
    autoConceptApprove: boolean;
    autoQaApprove: boolean;
    lastRunAt: string | null;
    updatedAt: string;
  } {
    const current = this.getWorkerConfig();
    const profileId = input.profileId ?? current.profileId;
    const intervalMs =
      input.intervalMs !== undefined
        ? Math.max(1000, Math.min(Math.floor(input.intervalMs), 24 * 60 * 60 * 1000))
        : current.intervalMs;
    const now = isoNow();

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_worker_config
          SET
            profile_id = ?,
            enabled = ?,
            interval_ms = ?,
            auto_concept_approve = ?,
            auto_qa_approve = ?,
            updated_at = ?
          WHERE id = 'campaign_worker_default'
        `,
      )
      .run(
        profileId,
        (input.enabled ?? current.enabled) ? 1 : 0,
        intervalMs,
        (input.autoConceptApprove ?? current.autoConceptApprove) ? 1 : 0,
        (input.autoQaApprove ?? current.autoQaApprove) ? 1 : 0,
        now,
      );

    this.recordEvent({
      briefId: null,
      eventType: "automation.worker.config.updated",
      payload: {
        profileId,
        enabled: input.enabled ?? current.enabled,
        intervalMs,
      },
    });

    return this.getWorkerConfig();
  }

  runWorkerIfDue(input?: { force?: boolean }): {
    executed: boolean;
    reason: "disabled" | "not_due" | "ran";
    worker: ReturnType<CampaignPipelinesStore["getWorkerConfig"]>;
    run: ReturnType<CampaignPipelinesStore["runAutomationWorkerTick"]> | null;
    nextDueAt: string | null;
  } {
    const worker = this.getWorkerConfig();
    if (!worker.enabled && input?.force !== true) {
      return {
        executed: false,
        reason: "disabled",
        worker,
        run: null,
        nextDueAt: null,
      };
    }

    const nowMs = Date.now();
    const lastRunMs = worker.lastRunAt ? new Date(worker.lastRunAt).getTime() : null;
    const dueMs = lastRunMs === null ? 0 : lastRunMs + worker.intervalMs;
    if (input?.force !== true && nowMs < dueMs) {
      return {
        executed: false,
        reason: "not_due",
        worker,
        run: null,
        nextDueAt: new Date(dueMs).toISOString(),
      };
    }

    const run = this.runAutomationWorkerTick({
      profileId: worker.profileId,
      autoConceptApprove: worker.autoConceptApprove,
      autoQaApprove: worker.autoQaApprove,
      limit: 50,
    });
    const now = isoNow();
    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_worker_config
          SET last_run_at = ?, updated_at = ?
          WHERE id = 'campaign_worker_default'
        `,
      )
      .run(now, now);

    const updatedWorker = this.getWorkerConfig();
    const nextDueAt = new Date(new Date(now).getTime() + updatedWorker.intervalMs).toISOString();

    return {
      executed: true,
      reason: "ran",
      worker: updatedWorker,
      run,
      nextDueAt,
    };
  }

  runAutomationWorkerTick(input: {
    profileId: string;
    limit?: number;
    autoConceptApprove?: boolean;
    autoQaApprove?: boolean;
  }): {
    profileId: string;
    scannedCount: number;
    completedCount: number;
    pausedCount: number;
    failedCount: number;
    items: Array<{
      briefId: string;
      completed: boolean;
      pauseReason: AutomationPauseReason | null;
      finalStatus: BriefStatus | "not_found";
    }>;
  } {
    const profile = this.getProfile(input.profileId);
    if (!profile) {
      return {
        profileId: input.profileId,
        scannedCount: 0,
        completedCount: 0,
        pausedCount: 0,
        failedCount: 0,
        items: [],
      };
    }

    const limit = Number.isFinite(input.limit) ? Math.max(1, Math.min(Number(input.limit), 100)) : 20;
    const rows = this.db
      .prepare(
        `
          SELECT id
          FROM campaign_pipeline_briefs
          WHERE profile_id = ?
            AND status IN ('validated', 'concept_approved', 'production_in_progress', 'qa_review', 'qa_amend', 'distribution_in_progress')
          ORDER BY updated_at ASC
          LIMIT ?
        `,
      )
      .all(profile.id, limit) as Array<{ id: string }>;

    const items = rows.map((row) =>
      this.runAutomationForBrief({
        briefId: row.id,
        autoConceptApprove: input.autoConceptApprove ?? true,
        autoQaApprove: input.autoQaApprove ?? false,
        triggerType: "worker_tick",
      }),
    );

    const completedCount = items.filter((item) => item.completed).length;
    const pausedCount = items.filter((item) => !item.completed && item.pauseReason && item.pauseReason !== "unknown_state").length;
    const failedCount = items.filter((item) => !item.completed && (!item.pauseReason || item.pauseReason === "unknown_state")).length;

    return {
      profileId: profile.id,
      scannedCount: rows.length,
      completedCount,
      pausedCount,
      failedCount,
      items: items.map((item) => ({
        briefId: item.briefId,
        completed: item.completed,
        pauseReason: item.pauseReason,
        finalStatus: item.finalStatus,
      })),
    };
  }

  createQaReview(input: {
    briefId: string;
    productionJobId?: string;
  }):
    | {
        reviewId: string;
        briefId: string;
        productionJobId: string;
        status: QaReviewStatus;
        amendRound: number;
        maxAmendRounds: number;
        nextStage: "qa_review";
      }
    | { error: "brief_not_found" | "production_job_not_found" | "production_not_ready" } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return { error: "brief_not_found" };
    }

    const job = input.productionJobId
      ? this.getProductionJob(input.productionJobId)
      : (this.db
          .prepare(
            `
              SELECT id
              FROM campaign_pipeline_production_jobs
              WHERE brief_id = ? AND status = 'succeeded'
              ORDER BY updated_at DESC
              LIMIT 1
            `,
          )
          .get(input.briefId) as { id: string } | undefined);

    const selectedJob = input.productionJobId ? job : job?.id ? this.getProductionJob(job.id) : null;
    if (!selectedJob) {
      return { error: "production_job_not_found" };
    }
    if (selectedJob.status !== "succeeded") {
      return { error: "production_not_ready" };
    }

    const profile = this.getProfile(brief.profileId);
    const maxAmendRounds = profile?.config.amends.maxRoundsByTier[brief.parsed.assetTier] ?? 2;
    const latestReview = this.getLatestQaReview(input.briefId);
    const amendRound = latestReview ? latestReview.amendRound + 1 : 1;

    const artifacts = (selectedJob.result && Array.isArray(selectedJob.result.artifacts)
      ? (selectedJob.result.artifacts as Array<Record<string, unknown>>)
      : []) as Array<Record<string, unknown>>;

    const contactSheet = {
      generatedAt: isoNow(),
      briefId: brief.id,
      productionJobId: selectedJob.id,
      assets: artifacts.map((asset) => ({
        formatKey: String(asset.formatKey ?? ""),
        fileName: String(asset.fileName ?? ""),
      })),
    };

    const now = isoNow();
    const reviewId = `campaign_qa_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_qa_reviews (
            id, brief_id, production_job_id, status, amend_round, max_amend_rounds, escalation_required,
            contact_sheet_json, decision_notes, created_at, updated_at, decided_at
          ) VALUES (?, ?, ?, 'pending_approval', ?, ?, 0, ?, NULL, ?, ?, NULL)
        `,
      )
      .run(reviewId, brief.id, selectedJob.id, amendRound, maxAmendRounds, JSON.stringify(contactSheet), now, now);

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_briefs
          SET status = 'qa_review', updated_at = ?
          WHERE id = ?
        `,
      )
      .run(now, brief.id);

    this.recordEvent({
      briefId: brief.id,
      eventType: "qa.review.created",
      payload: {
        reviewId,
        productionJobId: selectedJob.id,
        amendRound,
      },
    });
    this.queueTrelloUpdate({
      briefId: brief.id,
      stage: "stage_d_qa",
      message: `QA review created (round ${amendRound}/${maxAmendRounds}).`,
      payload: {
        reviewId,
        productionJobId: selectedJob.id,
        amendRound,
        maxAmendRounds,
      },
    });

    return {
      reviewId,
      briefId: brief.id,
      productionJobId: selectedJob.id,
      status: "pending_approval",
      amendRound,
      maxAmendRounds,
      nextStage: "qa_review",
    };
  }

  decideQaReview(input: {
    briefId: string;
    decision: "approve" | "rework";
    notes?: string | null;
  }):
    | {
        reviewId: string;
        briefId: string;
        status: QaReviewStatus;
        escalationRequired: boolean;
        nextStage: "stage_e_ready" | "stage_c_rework" | "manual_intervention_required";
      }
    | { error: "brief_not_found" | "qa_review_not_found" } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return { error: "brief_not_found" };
    }

    const review = this.getLatestQaReview(input.briefId);
    if (!review || review.status !== "pending_approval") {
      return { error: "qa_review_not_found" };
    }

    const profile = this.getProfile(brief.profileId);
    const manualTriggerEnabled = profile?.config.amends.manualTriggerEnabled ?? true;
    const now = isoNow();
    const notes = asString(input.notes) ?? null;

    if (input.decision === "approve") {
      this.db
        .prepare(
          `
            UPDATE campaign_pipeline_qa_reviews
            SET status = 'approved', decision_notes = ?, escalation_required = 0, decided_at = ?, updated_at = ?
            WHERE id = ?
          `,
        )
        .run(notes, now, now, review.id);
      this.db
        .prepare(
          `
            UPDATE campaign_pipeline_briefs
            SET status = 'distribution_in_progress', updated_at = ?
            WHERE id = ?
          `,
        )
        .run(now, brief.id);

      this.recordEvent({
        briefId: brief.id,
        eventType: "qa.approved",
        payload: {
          reviewId: review.id,
        },
      });
      this.queueTrelloUpdate({
        briefId: brief.id,
        stage: "stage_d_qa",
        message: "Stakeholder QA approved. Ready for Stage E distribution publish.",
        payload: {
          reviewId: review.id,
          status: "approved",
          nextStage: "stage_e_ready",
        },
      });

      return {
        reviewId: review.id,
        briefId: brief.id,
        status: "approved",
        escalationRequired: false,
        nextStage: "stage_e_ready",
      };
    }

    const escalationRequired = review.amendRound >= review.maxAmendRounds;
    const escalated = escalationRequired && manualTriggerEnabled;
    const nextStatus: QaReviewStatus = escalated ? "escalated_manual" : "rework_required";
    const nextStage = escalated ? "manual_intervention_required" : "stage_c_rework";

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_qa_reviews
          SET status = ?, decision_notes = ?, escalation_required = ?, decided_at = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(nextStatus, notes, escalated ? 1 : 0, now, now, review.id);
    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_briefs
          SET status = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(escalated ? "failed" : "qa_amend", now, brief.id);

    this.recordEvent({
      briefId: brief.id,
      eventType: escalated ? "qa.escalated_manual" : "qa.rework_required",
      payload: {
        reviewId: review.id,
        amendRound: review.amendRound,
        maxAmendRounds: review.maxAmendRounds,
      },
    });
    this.queueTrelloUpdate({
      briefId: brief.id,
      stage: "stage_d_qa",
      message: escalated
        ? "QA rework limit reached. Escalated to manual intervention."
        : "QA requested rework. Returning to Stage C production.",
      payload: {
        reviewId: review.id,
        status: nextStatus,
        nextStage,
        amendRound: review.amendRound,
      },
    });

    return {
      reviewId: review.id,
      briefId: brief.id,
      status: nextStatus,
      escalationRequired: escalated,
      nextStage,
    };
  }

  getLatestDistribution(briefId: string): {
    id: string;
    briefId: string;
    provider: string;
    status: DistributionStatus;
    folderPath: string;
    assets: Array<Record<string, unknown>>;
    metadata: Record<string, unknown>;
    trelloNotification: Record<string, unknown>;
    createdAt: string;
    updatedAt: string;
    publishedAt: string;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            brief_id AS briefId,
            provider,
            status,
            folder_path AS folderPath,
            assets_json AS assetsJson,
            metadata_json AS metadataJson,
            trello_notification_json AS trelloNotificationJson,
            created_at AS createdAt,
            updated_at AS updatedAt,
            published_at AS publishedAt
          FROM campaign_pipeline_distributions
          WHERE brief_id = ?
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get(briefId) as
      | {
          id: string;
          briefId: string;
          provider: string;
          status: DistributionStatus;
          folderPath: string;
          assetsJson: string;
          metadataJson: string;
          trelloNotificationJson: string;
          createdAt: string;
          updatedAt: string;
          publishedAt: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      briefId: row.briefId,
      provider: row.provider,
      status: row.status,
      folderPath: row.folderPath,
      assets: JSON.parse(row.assetsJson) as Array<Record<string, unknown>>,
      metadata: JSON.parse(row.metadataJson) as Record<string, unknown>,
      trelloNotification: JSON.parse(row.trelloNotificationJson) as Record<string, unknown>,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      publishedAt: row.publishedAt,
    };
  }

  publishDistribution(input: {
    briefId: string;
    provider?: "canto";
  }):
    | {
        distributionId: string;
        briefId: string;
        provider: "canto";
        status: DistributionStatus;
        folderPath: string;
        assetCount: number;
        nextStage: "stage_f_monitoring";
      }
    | { error: "brief_not_found" | "qa_not_ready" | "production_artifacts_missing" } {
    const brief = this.getBrief(input.briefId);
    if (!brief) {
      return { error: "brief_not_found" };
    }

    const review = this.getLatestQaReview(input.briefId);
    if (!review || review.status !== "approved") {
      return { error: "qa_not_ready" };
    }

    const productionJob = this.getProductionJob(review.productionJobId);
    if (!productionJob || !productionJob.result || !Array.isArray(productionJob.result.artifacts)) {
      return { error: "production_artifacts_missing" };
    }

    const provider: "canto" = input.provider ?? "canto";
    const profile = this.getProfile(brief.profileId);
    const pattern = profile?.config.distribution.cantoFolderPattern ?? "{campaignId}_{campaignName}";
    const safeCampaignName = brief.parsed.campaignName.replace(/[^a-z0-9]+/gi, "_");
    const folderPath = pattern
      .replaceAll("{campaignId}", brief.id)
      .replaceAll("{campaignName}", safeCampaignName);

    const assets = (productionJob.result.artifacts as Array<Record<string, unknown>>).map((asset, index) => ({
      index: index + 1,
      formatKey: String(asset.formatKey ?? ""),
      fileName: String(asset.fileName ?? ""),
      storageRef: `canto://${folderPath}/${String(asset.fileName ?? `asset_${index + 1}`)}`,
    }));

    const keywords = [brief.parsed.targetAudience, brief.parsed.keyMessaging, ...brief.parsed.ctas]
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    const metadata = {
      campaignName: brief.parsed.campaignName,
      tier: brief.parsed.assetTier,
      dates: brief.parsed.dates,
      locations: brief.parsed.locations,
      requiredFormats: brief.parsed.requiredFormats,
      keywords,
      brandAssetsRef: brief.parsed.brandAssets.cantoRef,
    };
    const trelloNotification = {
      message: `Assets published to ${provider}.`,
      folderPath,
      links: assets.map((asset) => asset.storageRef),
      status: "campaign_complete",
    };

    const now = isoNow();
    const distributionId = `campaign_dist_${randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_distributions (
            id, brief_id, provider, status, folder_path, assets_json, metadata_json, trello_notification_json,
            created_at, updated_at, published_at
          ) VALUES (?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        distributionId,
        brief.id,
        provider,
        folderPath,
        JSON.stringify(assets),
        JSON.stringify(metadata),
        JSON.stringify(trelloNotification),
        now,
        now,
        now,
      );

    this.db
      .prepare(
        `
          UPDATE campaign_pipeline_briefs
          SET status = 'completed', updated_at = ?
          WHERE id = ?
        `,
      )
      .run(now, brief.id);

    this.recordEvent({
      briefId: brief.id,
      eventType: "distribution.published",
      payload: {
        distributionId,
        provider,
        folderPath,
        assetCount: assets.length,
      },
    });
    this.queueTrelloUpdate({
      briefId: brief.id,
      stage: "stage_e_distribution",
      message: `Assets published to ${provider} at ${folderPath}. Campaign marked complete.`,
      payload: {
        distributionId,
        folderPath,
        assetCount: assets.length,
        status: "campaign_complete",
      },
    });

    return {
      distributionId,
      briefId: brief.id,
      provider,
      status: "published",
      folderPath,
      assetCount: assets.length,
      nextStage: "stage_f_monitoring",
    };
  }

  getDashboardSummary(): {
    campaignsByStatus: Array<{ status: string; total: number }>;
    totalCampaigns: number;
    completedCampaigns: number;
    failedCampaigns: number;
    productionJobs: { total: number; succeeded: number; failed: number };
    qa: { totalReviews: number; escalated: number };
    distributions: { published: number };
  } {
    const campaignRows = this.db
      .prepare(
        `
          SELECT status, COUNT(1) AS total
          FROM campaign_pipeline_briefs
          GROUP BY status
          ORDER BY total DESC
        `,
      )
      .all() as Array<{ status: string; total: number }>;

    const productionRow = this.db
      .prepare(
        `
          SELECT
            COUNT(1) AS total,
            SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
            SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
          FROM campaign_pipeline_production_jobs
        `,
      )
      .get() as { total: number; succeeded: number | null; failed: number | null } | undefined;

    const qaRow = this.db
      .prepare(
        `
          SELECT
            COUNT(1) AS totalReviews,
            SUM(CASE WHEN status = 'escalated_manual' THEN 1 ELSE 0 END) AS escalated
          FROM campaign_pipeline_qa_reviews
        `,
      )
      .get() as { totalReviews: number; escalated: number | null } | undefined;

    const distRow = this.db
      .prepare(
        `
          SELECT COUNT(1) AS published
          FROM campaign_pipeline_distributions
          WHERE status = 'published'
        `,
      )
      .get() as { published: number } | undefined;

    const totalCampaigns = campaignRows.reduce((sum, row) => sum + Number(row.total), 0);
    const completedCampaigns = campaignRows
      .filter((row) => row.status === "completed")
      .reduce((sum, row) => sum + Number(row.total), 0);
    const failedCampaigns = campaignRows
      .filter((row) => row.status === "failed")
      .reduce((sum, row) => sum + Number(row.total), 0);

    return {
      campaignsByStatus: campaignRows.map((row) => ({ status: row.status, total: Number(row.total) })),
      totalCampaigns,
      completedCampaigns,
      failedCampaigns,
      productionJobs: {
        total: Number(productionRow?.total ?? 0),
        succeeded: Number(productionRow?.succeeded ?? 0),
        failed: Number(productionRow?.failed ?? 0),
      },
      qa: {
        totalReviews: Number(qaRow?.totalReviews ?? 0),
        escalated: Number(qaRow?.escalated ?? 0),
      },
      distributions: {
        published: Number(distRow?.published ?? 0),
      },
    };
  }

  getSystemHealth(): {
    checkedAt: string;
    connectors: Array<{ provider: string; status: "connected" | "degraded" | "disconnected"; ready: boolean }>;
    queue: { ready: boolean };
    productionExecutor: { mode: "desktop_bridge"; ready: boolean };
    rag: { ready: boolean; status: "connected" | "degraded" | "disconnected" };
  } {
    const connectorStatuses = new Map<string, "connected" | "degraded" | "disconnected">();
    if (this.hasTable("integration_connectors")) {
      const rows = this.db
        .prepare(
          `
            SELECT provider, status
            FROM integration_connectors
          `,
        )
        .all() as Array<{ provider: string; status: string }>;
      for (const row of rows) {
        const provider = String(row.provider ?? "").trim().toLowerCase();
        if (!provider) {
          continue;
        }
        const status = row.status === "connected" || row.status === "degraded" || row.status === "disconnected" ? row.status : "disconnected";
        connectorStatuses.set(provider, status);
      }
    }

    const resolve = (provider: string) => connectorStatuses.get(provider) ?? "disconnected";
    const connectors = ["trello", "canto", "indesign"].map((provider) => {
      const status = resolve(provider);
      return {
        provider,
        status,
        ready: status === "connected",
      };
    });

    const ragStatus = resolve("rag");
    return {
      checkedAt: isoNow(),
      connectors,
      queue: { ready: true },
      productionExecutor: { mode: "desktop_bridge", ready: true },
      rag: {
        ready: ragStatus === "connected" || ragStatus === "degraded",
        status: ragStatus,
      },
    };
  }

  private recordEvent(input: {
    briefId: string | null;
    eventType: CampaignWorkflowEventType;
    payload: Record<string, unknown>;
  }) {
    this.db
      .prepare(
        `
          INSERT INTO campaign_pipeline_events (id, brief_id, event_type, payload_json, created_at)
          VALUES (?, ?, ?, ?, ?)
        `,
      )
      .run(`campaign_event_${randomUUID()}`, input.briefId, input.eventType, JSON.stringify(input.payload), isoNow());
  }
}

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = new CampaignPipelinesStore(context.sqlitePath);
  const campaignContractRefs = {
    settingsSchema: {
      schema: "schema://campaign-pipelines/settings",
      version: "1.0.0",
    },
    triggers: {
      trelloWebhook: {
        key: "trello.webhook",
        inputSchema: {
          schema: "schema://campaign-pipelines/triggers/trello.webhook.input",
          version: "1.0.0",
        },
      },
      trelloPoll: {
        key: "trello.poll",
        inputSchema: {
          schema: "schema://campaign-pipelines/triggers/trello.poll.input",
          version: "1.0.0",
        },
      },
      manualRun: {
        key: "manual.run",
        inputSchema: {
          schema: "schema://campaign-pipelines/triggers/manual.run.input",
          version: "1.0.0",
        },
      },
    },
    actions: {
      runAutomation: {
        key: "automation.run",
        inputSchema: {
          schema: "schema://campaign-pipelines/actions/automation.run.input",
          version: "1.0.0",
        },
        outputSchema: {
          schema: "schema://campaign-pipelines/actions/automation.run.output",
          version: "1.0.0",
        },
      },
      dispatchProduction: {
        key: "production.dispatch",
        inputSchema: {
          schema: "schema://campaign-pipelines/actions/production.dispatch.input",
          version: "1.0.0",
        },
        outputSchema: {
          schema: "schema://campaign-pipelines/actions/production.dispatch.output",
          version: "1.0.0",
        },
      },
    },
  };

  router.get("/settings", context.guards.permission("campaign:list"), (req, res) => {
    const profileId = asString(req.query.profileId) ?? "arc_default";
    const settings = store.getProfileSettings(profileId);
    if (!settings) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    res.json({
      ok: true,
      data: settings,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.post("/settings/validate", context.guards.permission("campaign:update"), (req, res) => {
    const result = store.validateSettingsConfig(req.body?.config ?? req.body ?? {});
    if (result.errors.length > 0) {
      res.status(400).json({ ok: false, error: "settings_validation_failed", errors: result.errors, data: result.config });
      return;
    }
    res.json({
      ok: true,
      data: result.config,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.put("/settings", context.guards.permission("campaign:update"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const updated = store.updateProfileSettings({
      profileId,
      config: req.body?.config ?? req.body ?? {},
    });
    if (!updated) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    if (updated.errors.length > 0) {
      res.status(400).json({
        ok: false,
        error: "settings_validation_failed",
        errors: updated.errors,
        data: updated.config,
      });
      return;
    }
    res.json({
      ok: true,
      data: updated,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.get("/profiles", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({ ok: true, data: store.listProfiles() });
  });

  router.get("/workflows", context.guards.permission("campaign:list"), (req, res) => {
    const profileId = asString(req.query.profileId);
    res.json({ ok: true, data: store.listWorkflows(profileId) });
  });

  router.post("/workflows", context.guards.permission("campaign:create"), (req, res) => {
    const created = store.createWorkflow(req.body ?? {});
    if ("error" in created) {
      if (created.error === "profile_not_found") {
        res.status(404).json({ ok: false, error: created.error, message: "Campaign profile not found" });
        return;
      }
      res.status(400).json({ ok: false, error: created.error, message: "Workflow name is required" });
      return;
    }
    res.status(201).json({ ok: true, data: created });
  });

  router.put("/workflows/:id", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const updated = store.updateWorkflow(id, req.body ?? {});
    if ("error" in updated) {
      if (updated.error === "workflow_not_found") {
        res.status(404).json({ ok: false, error: updated.error, message: "Campaign workflow not found" });
        return;
      }
      if (updated.error === "profile_not_found") {
        res.status(404).json({ ok: false, error: updated.error, message: "Campaign profile not found" });
        return;
      }
      res.status(400).json({ ok: false, error: updated.error, message: "Workflow name is required" });
      return;
    }
    res.json({ ok: true, data: updated });
  });

  router.delete("/workflows/:id", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const deleted = store.deleteWorkflow(id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({ ok: true, data: { id, deleted: true } });
  });

  router.get("/workflows/:id/integrations", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const integrations = store.getWorkflowIntegrations(id);
    if ("error" in integrations) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: integrations,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.put("/workflows/:id/integrations", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const integrations = store.updateWorkflowIntegrations(id, req.body ?? {});
    if ("error" in integrations) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: integrations,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.post("/workflows/:id/executions", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const triggerTypeRaw = asString(req.body?.triggerType)?.toLowerCase();
    const triggerType: CampaignWorkflowTriggerType =
      triggerTypeRaw === "webhook" || triggerTypeRaw === "cron" ? triggerTypeRaw : "manual";
    const payload = asRecord(req.body?.payload) ?? {};
    const execution = store.runWorkflowExecution({
      workflowId: id,
      triggerType,
      payload,
    });
    if ("error" in execution) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    const contractTrigger =
      triggerType === "webhook"
        ? campaignContractRefs.triggers.trelloWebhook
        : triggerType === "cron"
          ? campaignContractRefs.triggers.trelloPoll
          : campaignContractRefs.triggers.manualRun;
    res.status(202).json({
      ok: true,
      data: execution,
      contract: {
        trigger: contractTrigger,
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });

  router.post("/workflows/:id/executions/:executionId/retry", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const executionId = String(req.params.executionId ?? "").trim();
    const modeRaw = asString(req.body?.mode)?.toLowerCase();
    const mode: "retry" | "resume" = modeRaw === "resume" ? "resume" : "retry";
    const retried = store.retryWorkflowExecution({
      workflowId: id,
      executionId,
      mode,
    });
    if ("error" in retried) {
      if (retried.error === "workflow_not_found") {
        res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
        return;
      }
      res.status(404).json({ ok: false, error: "execution_not_found", message: "Campaign workflow execution not found" });
      return;
    }
    res.status(202).json({
      ok: true,
      data: retried,
      contract: {
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });

  router.get("/workflows/:id/executions", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const limit = Number(req.query.limit ?? 20);
    const executions = store.listWorkflowExecutions(id, limit);
    if ("error" in executions) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: executions,
      contract: {
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });

  router.get("/workflows/:id/events", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const limit = Number(req.query.limit ?? 50);
    const events = store.listWorkflowEvents(id, limit);
    if ("error" in events) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: events,
      contract: {
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });

  router.post("/connectors/:provider/test", context.guards.permission("campaign:update"), (req, res) => {
    const provider = String(req.params.provider ?? "").trim();
    if (!provider) {
      res.status(400).json({ ok: false, error: "provider_required", message: "provider is required" });
      return;
    }
    res.json({ ok: true, data: store.testConnector(provider) });
  });

  router.post("/connectors/trello/preview", context.guards.permission("campaign:update"), (req, res) => {
    const trelloEvent = req.body?.trelloEvent ?? req.body;
    res.json({
      ok: true,
      data: {
        preview: store.previewTrelloPayload(trelloEvent),
      },
    });
  });

  router.get("/dashboard/summary", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({ ok: true, data: store.getDashboardSummary() });
  });

  router.get("/health", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({
      ok: true,
      data: store.getSystemHealth(),
      contract: {
        action: campaignContractRefs.actions.dispatchProduction,
      },
    });
  });

  router.post("/ingest/trello", context.guards.permission("campaign:create"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const idempotencyKey = asString(req.body?.idempotencyKey) ?? asString(req.headers["x-idempotency-key"]);
    const sourceRef = asString(req.body?.sourceRef);
    const trelloEvent = req.body?.trelloEvent ?? req.body;

    const ingested = store.ingestTrelloBrief({
      profileId,
      trelloEvent,
      idempotencyKey,
      sourceRef,
    });
    if ("error" in ingested) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }

    res.status(ingested.replayed ? 200 : 202).json({
      ok: true,
      data: {
        replayed: ingested.replayed,
        idempotencyKey: ingested.idempotencyKey,
        brief: ingested.brief,
      },
      contract: {
        trigger: campaignContractRefs.triggers.trelloWebhook,
      },
    });
  });

  router.get("/ingest/trello/poll/state", context.guards.permission("campaign:list"), (req, res) => {
    const profileId = asString(req.query.profileId) ?? "arc_default";
    const state = store.getTrelloPollerState(profileId);
    res.json({ ok: true, data: state });
  });

  router.post("/ingest/trello/poll", context.guards.permission("campaign:update"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const events = Array.isArray(req.body?.events) ? req.body.events : [];
    const cursor = asString(req.body?.cursor);
    const polled = store.pollTrelloIngest({
      profileId,
      events,
      cursor,
    });
    if ("error" in polled) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    res.status(202).json({
      ok: true,
      data: polled,
      contract: {
        trigger: campaignContractRefs.triggers.trelloPoll,
      },
    });
  });

  router.get("/automation/briefs/:id/plan", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const autoConceptApprove = req.query.autoConceptApprove === "true";
    const autoQaApprove = req.query.autoQaApprove === "true";
    const plan = store.planAutomationForBrief({ briefId, autoConceptApprove, autoQaApprove });
    if (plan.status === "not_found") {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    res.json({ ok: true, data: plan });
  });

  router.post("/automation/briefs/:id/run", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const run = store.runAutomationForBrief({
      briefId,
      autoConceptApprove: req.body?.autoConceptApprove !== false,
      autoQaApprove: req.body?.autoQaApprove === true,
    });
    if (run.finalStatus === "not_found") {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    res.json({ ok: true, data: run });
  });

  router.get("/automation/briefs/:id/runs", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const brief = store.getBrief(briefId);
    if (!brief) {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    const limit = Number(req.query.limit ?? 20);
    res.json({ ok: true, data: store.listAutomationRuns(briefId, Number.isFinite(limit) ? limit : 20) });
  });

  router.post("/automation/worker/tick", context.guards.permission("campaign:update"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const limit = Number(req.body?.limit ?? 20);
    const result = store.runAutomationWorkerTick({
      profileId,
      limit: Number.isFinite(limit) ? limit : 20,
      autoConceptApprove: req.body?.autoConceptApprove !== false,
      autoQaApprove: req.body?.autoQaApprove === true,
    });
    res.json({ ok: true, data: result });
  });

  router.get("/automation/worker/config", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({ ok: true, data: store.getWorkerConfig() });
  });

  router.put("/automation/worker/config", context.guards.permission("campaign:update"), (req, res) => {
    const updated = store.updateWorkerConfig({
      enabled: asBoolean(req.body?.enabled) ?? undefined,
      intervalMs: asFiniteNumber(req.body?.intervalMs) ?? undefined,
      profileId: asString(req.body?.profileId) ?? undefined,
      autoConceptApprove: asBoolean(req.body?.autoConceptApprove) ?? undefined,
      autoQaApprove: asBoolean(req.body?.autoQaApprove) ?? undefined,
    });
    res.json({ ok: true, data: updated });
  });

  router.post("/automation/worker/run-due", context.guards.permission("campaign:update"), (req, res) => {
    const result = store.runWorkerIfDue({
      force: req.body?.force === true,
    });
    res.json({ ok: true, data: result });
  });

  router.post("/briefs/validate", context.guards.permission("campaign:create"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const payload = req.body?.payload ?? req.body;
    const validated = store.createValidatedBrief({ profileId, payload });
    if (!validated) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    res.status(validated.status === "validated" ? 201 : 202).json({ ok: true, data: validated });
  });

  router.get("/briefs/:id", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const brief = store.getBrief(id);
    if (!brief) {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    res.json({ ok: true, data: brief });
  });

  router.post("/briefs/:id/concept/generate", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const generated = store.generateConcept({ briefId });
    if ("error" in generated) {
      if (generated.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      res.status(409).json({
        ok: false,
        error: "brief_not_ready",
        message: "Brief must be in validated/concept_approved before concept generation",
      });
      return;
    }
    res.status(201).json({ ok: true, data: generated });
  });

  router.get("/briefs/:id/concept", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const concept = store.getLatestConcept(briefId);
    if (!concept) {
      res.status(404).json({ ok: false, error: "concept_not_found", message: "Concept not found" });
      return;
    }
    res.json({ ok: true, data: concept });
  });

  router.post("/briefs/:id/concept/feedback", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const decision = asString(req.body?.decision);
    if (decision !== "approve" && decision !== "amend") {
      res.status(400).json({ ok: false, error: "decision_invalid", message: "decision must be approve or amend" });
      return;
    }
    const decided = store.applyConceptFeedback({
      briefId,
      decision,
      notes: asString(req.body?.notes),
    });
    if ("error" in decided) {
      if (decided.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      res.status(404).json({ ok: false, error: "concept_not_found", message: "Draft concept not found" });
      return;
    }
    res.json({ ok: true, data: decided });
  });

  router.get("/briefs/:id/trello/updates", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const brief = store.getBrief(briefId);
    if (!brief) {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    res.json({ ok: true, data: store.listTrelloUpdates(briefId) });
  });

  router.post("/briefs/:id/trello/sync", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const brief = store.getBrief(briefId);
    if (!brief) {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    const synced = store.syncPendingTrelloUpdates(briefId);
    res.json({ ok: true, data: synced });
  });

  router.post("/briefs/:id/production/dispatch", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const dispatched = store.dispatchProductionJob({
      briefId,
      payload: req.body?.payload ?? req.body ?? {},
      executorMode: "desktop_bridge",
    });
    if ("error" in dispatched) {
      if (dispatched.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      if (dispatched.error === "brief_not_ready") {
        res.status(409).json({
          ok: false,
          error: "brief_not_ready",
          message: "Brief must be concept_approved before production dispatch",
        });
        return;
      }
      res.status(400).json({
        ok: false,
        error: "production_payload_invalid",
        message: "Production dispatch payload is invalid",
        errors: dispatched.errors ?? [],
      });
      return;
    }
    res.status(202).json({ ok: true, data: dispatched });
  });

  router.get("/production/jobs/:id", context.guards.permission("campaign:list"), (req, res) => {
    const jobId = String(req.params.id ?? "").trim();
    if (!jobId) {
      res.status(400).json({ ok: false, error: "job_id_required", message: "job id is required" });
      return;
    }
    const job = store.getProductionJob(jobId);
    if (!job) {
      res.status(404).json({ ok: false, error: "production_job_not_found", message: "Production job not found" });
      return;
    }
    res.json({ ok: true, data: job });
  });

  router.post("/production/jobs/:id/execute", context.guards.permission("campaign:update"), (req, res) => {
    const jobId = String(req.params.id ?? "").trim();
    if (!jobId) {
      res.status(400).json({ ok: false, error: "job_id_required", message: "job id is required" });
      return;
    }
    const executed = store.executeProductionJob(jobId);
    if (!executed) {
      res.status(404).json({ ok: false, error: "production_job_not_found", message: "Production job not found" });
      return;
    }
    res.json({ ok: true, data: executed });
  });

  router.post("/briefs/:id/qa/review/create", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const productionJobId = asString(req.body?.productionJobId) ?? undefined;
    const created = store.createQaReview({ briefId, productionJobId });
    if ("error" in created) {
      if (created.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      if (created.error === "production_job_not_found") {
        res.status(404).json({ ok: false, error: "production_job_not_found", message: "Production job not found" });
        return;
      }
      res.status(409).json({
        ok: false,
        error: "production_not_ready",
        message: "Production job must be succeeded before QA review",
      });
      return;
    }
    res.status(201).json({ ok: true, data: created });
  });

  router.get("/briefs/:id/qa/review", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const review = store.getLatestQaReview(briefId);
    if (!review) {
      res.status(404).json({ ok: false, error: "qa_review_not_found", message: "QA review not found" });
      return;
    }
    res.json({ ok: true, data: review });
  });

  router.post("/briefs/:id/qa/review/decision", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const decision = asString(req.body?.decision);
    if (decision !== "approve" && decision !== "rework") {
      res.status(400).json({ ok: false, error: "decision_invalid", message: "decision must be approve or rework" });
      return;
    }
    const decided = store.decideQaReview({
      briefId,
      decision,
      notes: asString(req.body?.notes),
    });
    if ("error" in decided) {
      if (decided.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      res.status(404).json({ ok: false, error: "qa_review_not_found", message: "Pending QA review not found" });
      return;
    }
    res.json({ ok: true, data: decided });
  });

  router.post("/briefs/:id/distribution/publish", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const published = store.publishDistribution({
      briefId,
      provider: "canto",
    });
    if ("error" in published) {
      if (published.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      if (published.error === "qa_not_ready") {
        res.status(409).json({
          ok: false,
          error: "qa_not_ready",
          message: "QA must be approved before distribution publish",
        });
        return;
      }
      res.status(409).json({
        ok: false,
        error: "production_artifacts_missing",
        message: "Production artifacts are required before distribution publish",
      });
      return;
    }
    res.status(201).json({ ok: true, data: published });
  });

  router.get("/briefs/:id/distribution", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const distribution = store.getLatestDistribution(briefId);
    if (!distribution) {
      res.status(404).json({ ok: false, error: "distribution_not_found", message: "Distribution not found" });
      return;
    }
    res.json({ ok: true, data: distribution });
  });

  router.post("/briefs/:id/signals/evaluate", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const signalItems = Array.isArray(req.body?.signals) ? req.body.signals : [];
    const signals = signalItems.map((item: unknown) => {
      const row = asRecord(item) ?? {};
      return {
        type: String(row.type ?? ""),
        key: String(row.key ?? ""),
        value: String(row.value ?? ""),
      };
    });

    const evaluated = store.evaluateSignals({ briefId, signals });
    if (evaluated.reasonCode === "brief_not_found") {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }

    res.json({ ok: true, data: evaluated });
  });

  return router;
};

export const campaignPipelinesApiPlugin: ApiPluginDefinition = {
  id: "campaign-pipelines",
  mountPath: "/plugin/campaign-pipelines",
  register: (app, context) => {
    const router = buildRouter(context);
    app.use("/plugin/campaign-pipelines", router);

    const intervalRaw = Number(process.env.CAMPAIGN_PIPELINES_WORKER_INTERVAL_MS ?? "60000");
    const intervalMs = Number.isFinite(intervalRaw) ? Math.max(1000, intervalRaw) : 60000;
    const schedulerEnabled = asBoolean(process.env.CAMPAIGN_PIPELINES_WORKER_ENABLED) === true;
    if (schedulerEnabled) {
      const store = new CampaignPipelinesStore(context.sqlitePath);
      const timer = setInterval(() => {
        try {
          store.runWorkerIfDue();
        } catch {
          // Ignore scheduler errors in process timer loop.
        }
      }, intervalMs);
      timer.unref();
    }
  },
};
