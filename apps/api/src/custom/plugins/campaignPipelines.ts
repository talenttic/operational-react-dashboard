import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { getWorkflowRunTerminalEventType } from "@shared";
import type { PipelineProfileBinding, WorkflowDefinition, WorkflowRunEventType, WorkflowRunStatus } from "@shared";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import {
  asBoolean,
  asFiniteNumber,
  asRecord,
  asString,
  asStringArray,
  buildTrelloIngestPayload,
  isoNow,
} from "../services/campaignPipelinesPrimitives";
import {
  parseCampaignWorkflowInput,
  parseCampaignWorkflowStages,
} from "../services/campaignPipelineWorkflowParsing";
import {
  parseCampaignPipelineProfileConfig,
  validateCampaignPipelineProfileConfig,
} from "../services/campaignPipelineConfig";
import {
  buildDefaultCampaignFormatRule,
  parseCampaignProductionDispatchPayload,
} from "../services/campaignPipelineProduction";
import { emitCampaignWorkflowExecutionEvents } from "../services/campaignPipelineEvents";
import {
  listCampaignPipelineEventsByWorkflowId,
  recordCampaignPipelineEvent,
} from "../services/campaignPipelineEventStore";
import {
  getCampaignPipelineProfileSettings,
  listCampaignPipelineProfiles,
  updateCampaignPipelineProfileSettings,
  validateCampaignPipelineSettingsConfig,
} from "../services/campaignPipelineProfileStore";
import {
  applyCampaignPipelineConceptFeedbackFacade,
  createCampaignPipelineValidatedBriefFacade,
  dbInsertCampaignPipelineBrief,
  generateCampaignPipelineConceptFacade,
} from "../services/campaignPipelineBriefConceptFacade";
import {
  dispatchCampaignApprovalRequest,
  dispatchCampaignCron,
  dispatchCampaignNotification,
  dispatchCampaignWebhook,
} from "../services/campaignPipelineDispatchAdapters";
import {
  createCampaignPipelineWorkflow,
  deleteCampaignPipelineWorkflow,
  getCampaignPipelineWorkflowIntegrations,
  listCampaignPipelineWorkflows,
  updateCampaignPipelineWorkflow,
  updateCampaignPipelineWorkflowIntegrations,
} from "../services/campaignPipelineWorkflowStore";
import {
  getCampaignPipelineWorkflowExecution,
  insertCampaignPipelineWorkflowExecution,
  listCampaignPipelineSampleExecutions,
  listCampaignPipelineWorkflowExecutions,
} from "../services/campaignPipelineExecutionStore";
import { orchestrateCampaignWorkflowExecution } from "../services/campaignPipelineWorkflowExecutionOrchestration";
import {
  getCampaignPipelineDashboardSummary,
  getCampaignPipelineSystemHealth,
} from "../services/campaignPipelineDiagnosticsStore";
import {
  buildCampaignAutomationFallbackResult,
} from "../services/campaignPipelineAutomationResult";
import {
  executeCampaignPipelineAutomationAction,
  type CampaignAutomationActionExecutionResult,
} from "../services/campaignPipelineAutomationExecution";
import { finalizeCampaignAutomationRun } from "../services/campaignPipelineAutomationRunFinalize";
import {
  planCampaignPipelineAutomationForBrief,
  runCampaignPipelineAutomationForBrief,
} from "../services/campaignPipelineAutomationOrchestration";
import {
  insertCampaignPipelineAutomationRun,
  listCampaignPipelineAutomationRuns,
} from "../services/campaignPipelineAutomationStore";
import {
  getCampaignPipelineWorkerConfig,
  seedCampaignPipelineDefaultWorkerConfig,
  touchCampaignPipelineWorkerLastRun,
  updateCampaignPipelineWorkerConfig,
} from "../services/campaignPipelineWorkerStore";
import {
  listCampaignPipelineWorkerTickCandidateBriefIds,
} from "../services/campaignPipelineWorkerTickStore";
import { runCampaignPipelineWorkerTickExecution } from "../services/campaignPipelineWorkerTickExecution";
import { runCampaignPipelineWorkerIfDue } from "../services/campaignPipelineWorkerScheduler";
import { startCampaignPipelineWorkerScheduler } from "../services/campaignPipelineWorkerBootstrap";
import { runCampaignWorkflowExecutionWithQa } from "../services/campaignPipelineWorkflowExecutionQaOrchestration";
import { buildQaGeneratedTests, generateQaCasesFromPrompt, normalizeQaSelectedTestTypes } from "../services/qaRunnerGeneratedArtifacts";
import {
  getCampaignPipelineLatestConcept,
  insertCampaignPipelineDraftConcept,
  updateCampaignPipelineBriefStatus,
  updateCampaignPipelineConceptAmend,
  updateCampaignPipelineConceptApproved,
} from "../services/campaignPipelineConceptStore";
import {
  type CampaignPipelineQueueTrelloUpdateInput,
  insertCampaignPipelinePendingTrelloUpdate,
  listCampaignPipelineTrelloUpdates,
  syncPendingCampaignPipelineTrelloUpdates,
  type CampaignPipelineTrelloUpdatesListResult,
  type CampaignPipelineTrelloUpdatesSyncResult,
} from "../services/campaignPipelineTrelloStore";
import {
  buildCampaignTrelloDistributionPublishedUpdate,
  buildCampaignTrelloQaApprovedUpdate,
  buildCampaignTrelloQaReviewCreatedUpdate,
  buildCampaignTrelloQaReworkOrEscalatedUpdate,
  buildCampaignTrelloSignalUpdate,
} from "../services/campaignPipelineTrelloMessages";
import { CAMPAIGN_PIPELINE_EVENT_TYPES } from "../services/campaignPipelineEventTypes";
import {
  dispatchCampaignPipelineExternalOrchestratorRun,
  reconcileCampaignPipelineExternalOrchestratorCallback,
} from "../services/campaignPipelineInteropOrchestration";
import {
  getCampaignPipelineIngestEventByIdempotencyKey,
  getCampaignPipelineTrelloPollerState,
  insertCampaignPipelineIngestEvent,
  upsertCampaignPipelineTrelloIngestCursorState,
} from "../services/campaignPipelineIngestStore";
import {
  ingestCampaignPipelineTrelloBrief,
  pollCampaignPipelineTrelloIngest,
  type CampaignPipelineIngestTrelloBriefResult,
  type CampaignPipelinePollIngestResult,
} from "../services/campaignPipelineIngestOrchestration";
import {
  getCampaignPipelineLatestSucceededProductionJobId,
  getCampaignPipelineProductionJob,
  insertCampaignPipelineQueuedProductionJob,
  markCampaignPipelineProductionJobFailed,
  markCampaignPipelineProductionJobRunning,
  markCampaignPipelineProductionJobSucceeded,
} from "../services/campaignPipelineProductionStore";
import {
  dispatchCampaignPipelineProductionJob,
  executeCampaignPipelineProductionJob,
} from "../services/campaignPipelineProductionExecution";
import {
  getCampaignPipelineLatestQaReview,
  insertCampaignPipelinePendingQaReview,
  markCampaignPipelineQaReviewApproved,
  markCampaignPipelineQaReviewDecision,
} from "../services/campaignPipelineQaStore";
import {
  createCampaignPipelineQaReview,
  decideCampaignPipelineQaReview,
} from "../services/campaignPipelineQaOrchestration";
import {
  getCampaignPipelineLatestDistribution,
  insertCampaignPipelinePublishedDistribution,
} from "../services/campaignPipelineDistributionStore";
import { publishCampaignPipelineDistribution } from "../services/campaignPipelineDistributionOrchestration";
import {
  buildCampaignSignalRecommendation,
  buildCampaignSignalTrelloMessage,
  markCampaignPipelineBriefConceptApprovedFromSignal,
  resolveCampaignSignalNextStage,
} from "../services/campaignPipelineSignalEffects";
import { evaluateCampaignPipelineSignals } from "../services/campaignPipelineSignalEvaluation";
import { buildCampaignPipelineRouter } from "../services/campaignPipelineRouter";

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
type QaTestType = "ui_functional" | "visual_regression" | "accessibility" | "integration_e2e" | "security";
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

type CampaignSampleExecution = CampaignWorkflowExecution & {
  workflowName: string;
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

const buildDefaultFormatRule = (formatKey: string): ProductionFormatRule =>
  buildDefaultCampaignFormatRule(formatKey);

const parseProductionDispatchPayload = (
  candidate: unknown,
  fallbackBrief: { id: string; parsed: ParsedCampaignBrief; tier: CampaignTier | null } | null,
): { payload: ProductionDispatchPayload | null; errors: string[] } =>
  parseCampaignProductionDispatchPayload(
    candidate,
    fallbackBrief
      ? {
          id: fallbackBrief.id,
          parsed: {
            campaignName: fallbackBrief.parsed.campaignName,
            requiredFormats: fallbackBrief.parsed.requiredFormats,
            assetTier: fallbackBrief.parsed.assetTier,
          },
          tier: fallbackBrief.tier,
        }
      : null,
    normalizeTier,
  );

const parseProfileConfig = (value: unknown): CampaignPipelineProfileConfig =>
  parseCampaignPipelineProfileConfig(value, defaultProfileConfig, normalizeSignalType);

const validateProfileConfig = (config: CampaignPipelineProfileConfig): string[] =>
  validateCampaignPipelineProfileConfig(config);

const parseWorkflowStages = (value: unknown): CampaignWorkflowStage[] =>
  parseCampaignWorkflowStages(value, defaultWorkflowStages);

const parseWorkflowInput = (input: unknown): {
  name: string | null;
  description: string | null;
  status: CampaignWorkflowStatus | null;
  profileId: string | null;
  stages: CampaignWorkflowStage[];
  dependencies: string[];
  hasStages: boolean;
  hasDependencies: boolean;
} => parseCampaignWorkflowInput(input, defaultWorkflowStages);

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
    seedCampaignPipelineDefaultWorkerConfig(this.db, { nowIso: isoNow });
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

  private queueTrelloUpdate(input: CampaignPipelineQueueTrelloUpdateInput) {
    insertCampaignPipelinePendingTrelloUpdate(this.db, {
      id: `campaign_trello_${randomUUID()}`,
      briefId: input.briefId,
      stage: input.stage,
      message: input.message,
      payload: input.payload,
      createdAt: isoNow(),
    });
  }

  listTrelloUpdates(briefId: string): CampaignPipelineTrelloUpdatesListResult {
    return listCampaignPipelineTrelloUpdates(this.db, briefId);
  }

  syncPendingTrelloUpdates(briefId: string): CampaignPipelineTrelloUpdatesSyncResult {
    return syncPendingCampaignPipelineTrelloUpdates(this.db, {
      briefId,
      sentAt: isoNow(),
    });
  }

  ingestTrelloBrief(input: {
    profileId: string;
    trelloEvent: unknown;
    idempotencyKey?: string | null;
    sourceRef?: string | null;
  }): CampaignPipelineIngestTrelloBriefResult<BriefStatus, ParsedCampaignBrief, ConceptMode> {
    return ingestCampaignPipelineTrelloBrief<BriefStatus, ParsedCampaignBrief, ConceptMode>({
      profileId: input.profileId,
      trelloEvent: input.trelloEvent,
      idempotencyKey: input.idempotencyKey ?? null,
      sourceRef: input.sourceRef ?? null,
      deps: {
        getProfile: (profileId) => this.getProfile(profileId),
        asString,
        asRecord,
        makeFallbackIdempotencyKey: () => `trello_ingest_${randomUUID()}`,
        getIngestEventByIdempotencyKey: (idempotencyKey) =>
          getCampaignPipelineIngestEventByIdempotencyKey(this.db, idempotencyKey),
        getBrief: (briefId) => this.getBrief(briefId),
        resolveConceptMode: ({ conceptMode, parsed }) => conceptMode ?? (parsed.isConceptAutoEligible ? "automated" : "manual"),
        buildTrelloIngestPayload,
        createValidatedBrief: (briefInput) => this.createValidatedBrief(briefInput),
        insertIngestEvent: (eventInput) => {
          insertCampaignPipelineIngestEvent(this.db, {
            id: `campaign_ingest_${randomUUID()}`,
            sourceType: "trello",
            idempotencyKey: eventInput.idempotencyKey,
            sourceRef: eventInput.sourceRef,
            briefId: eventInput.briefId,
            payload: eventInput.payload,
            createdAt: isoNow(),
          });
        },
        recordIngestReceivedEvent: (eventInput) => {
          this.recordEvent({
            briefId: eventInput.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.TRELLO_INGEST_RECEIVED,
            payload: {
              idempotencyKey: eventInput.idempotencyKey,
              sourceRef: eventInput.sourceRef,
            },
          });
        },
      },
    });
  }

  getTrelloPollerState(profileId: string): {
    profileId: string;
    cursor: string | null;
    lastPolledAt: string | null;
    totalIngested: number;
  } {
    return getCampaignPipelineTrelloPollerState(this.db, profileId);
  }

  pollTrelloIngest(input: {
    profileId: string;
    events: unknown[];
    cursor?: string | null;
  }): CampaignPipelinePollIngestResult<BriefStatus> {
    return pollCampaignPipelineTrelloIngest<BriefStatus>({
      profileId: input.profileId,
      events: input.events,
      cursor: input.cursor,
      deps: {
        getProfile: (profileId) => this.getProfile(profileId),
        buildTrelloIngestPayload,
        asString,
        asRecord,
        nowIso: isoNow,
        ingestTrelloBrief: (ingestInput) => this.ingestTrelloBrief(ingestInput),
        getTrelloPollerState: (profileId) => this.getTrelloPollerState(profileId),
        upsertTrelloPollerState: (cursorInput) => {
          upsertCampaignPipelineTrelloIngestCursorState(this.db, {
            id: `campaign_poll_cursor_${cursorInput.profileId}`,
            profileId: cursorInput.profileId,
            cursor: cursorInput.cursor,
            lastPolledAt: cursorInput.lastPolledAt,
            totalIngested: cursorInput.totalIngested,
            updatedAt: cursorInput.updatedAt,
          });
        },
        recordPollCompletedEvent: (eventInput) => {
          this.recordEvent({
            briefId: null,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.TRELLO_POLL_COMPLETED,
            payload: {
              profileId: eventInput.profileId,
              polledCount: eventInput.polledCount,
              createdCount: eventInput.createdCount,
              replayedCount: eventInput.replayedCount,
              cursor: eventInput.cursor,
            },
          });
        },
      },
    });
  }

  listProfiles(): Array<{ id: string; name: string; status: string; description: string | null }> {
    return listCampaignPipelineProfiles(this.db);
  }

  listWorkflows(profileId?: string | null): CampaignWorkflow[] {
    return listCampaignPipelineWorkflows(this.db, {
      profileId,
      normalizeProfileId: asString,
      parseStages: parseWorkflowStages,
      parseStringArray: asStringArray,
    });
  }

  createWorkflow(input: unknown): CampaignWorkflow | { error: "profile_not_found" | "name_required" } {
    return createCampaignPipelineWorkflow(this.db, {
      payload: parseWorkflowInput(input),
      getProfile: (profileId) => this.getProfile(profileId),
      defaultStages: defaultWorkflowStages,
      nowIso: isoNow,
      listWorkflows: () => this.listWorkflows(null),
      recordEvent: (eventType, payload) => {
        this.recordEvent({
          briefId: null,
          eventType: eventType as CampaignWorkflowEventType,
          payload,
        });
      },
    });
  }

  updateWorkflow(id: string, input: unknown): CampaignWorkflow | { error: "workflow_not_found" | "profile_not_found" | "name_required" } {
    return updateCampaignPipelineWorkflow(this.db, {
      workflowIdRaw: id,
      normalizeString: asString,
      payload: parseWorkflowInput(input),
      getProfile: (profileId) => this.getProfile(profileId),
      listWorkflows: () => this.listWorkflows(null),
      nowIso: isoNow,
      recordEvent: (eventType, payload) => {
        this.recordEvent({
          briefId: null,
          eventType: eventType as CampaignWorkflowEventType,
          payload,
        });
      },
    });
  }

  deleteWorkflow(id: string): boolean {
    return deleteCampaignPipelineWorkflow(this.db, {
      workflowIdRaw: id,
      normalizeString: asString,
      recordEvent: (eventType, payload) => {
        this.recordEvent({
          briefId: null,
          eventType: eventType as CampaignWorkflowEventType,
          payload,
        });
      },
    });
  }

  getWorkflowIntegrations(workflowId: string): CampaignWorkflowIntegrations | { error: "workflow_not_found" } {
    return getCampaignPipelineWorkflowIntegrations(this.db, {
      workflowId,
      listWorkflows: () => this.listWorkflows(null),
      nowIso: isoNow,
    });
  }

  updateWorkflowIntegrations(
    workflowId: string,
    input: unknown,
  ): CampaignWorkflowIntegrations | { error: "workflow_not_found" } {
    return updateCampaignPipelineWorkflowIntegrations(this.db, {
      workflowId,
      raw: input,
      asRecord,
      listWorkflows: () => this.listWorkflows(null),
      nowIso: isoNow,
      recordEvent: (eventType, payload) => {
        this.recordEvent({
          briefId: null,
          eventType: eventType as CampaignWorkflowEventType,
          payload,
        });
      },
    });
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
    const run = orchestrateCampaignWorkflowExecution({
      workflowId: input.workflowId,
      triggerType: input.triggerType,
      payload: input.payload,
      integrations,
      deps: {
        asRecord,
        asString,
        asBoolean,
        nowIso: isoNow,
        generateExecutionId: () => `campaign_workflow_exec_${randomUUID()}`,
        generateCorrelationId: () => `corr_${randomUUID()}`,
        dispatchApprovalRequest: (dispatchInput) =>
          dispatchCampaignApprovalRequest({
            db: this.db,
            hasTable: (tableName) => this.hasTable(tableName),
            asString,
            nowIso: isoNow,
            ...dispatchInput,
          }),
        dispatchWebhook: (dispatchInput) =>
          dispatchCampaignWebhook({
            db: this.db,
            hasTable: (tableName) => this.hasTable(tableName),
            asString,
            nowIso: isoNow,
            ...dispatchInput,
          }),
        dispatchNotification: (dispatchInput) =>
          dispatchCampaignNotification({
            db: this.db,
            hasTable: (tableName) => this.hasTable(tableName),
            asString,
            nowIso: isoNow,
            ...dispatchInput,
          }),
        dispatchCron: (dispatchInput) =>
          dispatchCampaignCron({
            db: this.db,
            hasTable: (tableName) => this.hasTable(tableName),
            asString,
            nowIso: isoNow,
            ...dispatchInput,
          }),
      },
    });
    const execution: CampaignWorkflowExecution = run.execution;
    insertCampaignPipelineWorkflowExecution(this.db, execution);
    emitCampaignWorkflowExecutionEvents({
      execution,
      correlationId: run.correlationId,
      sharedWorkflowDefinition: {
        id: sharedWorkflowDefinition.id,
        version: sharedWorkflowDefinition.version,
        initialStepId: sharedWorkflowDefinition.initialStepId,
      },
      sharedProfileBinding: {
        profileId: sharedProfileBinding.profileId,
        workflowVersion: sharedProfileBinding.workflowVersion,
        connectorBindings: sharedProfileBinding.connectorBindings,
      },
      pauseReason: run.pauseReason,
      rulesEnabled: run.rulesEnabled,
      recordEvent: (eventInput) => {
        this.recordEvent({
          briefId: eventInput.briefId,
          eventType: eventInput.eventType as CampaignWorkflowEventType,
          payload: eventInput.payload,
        });
      },
      resolveTerminalEventType: (status) => getWorkflowRunTerminalEventType(status),
    });
    return execution;
  }

  dispatchExternalOrchestratorRun(input: {
    executorId: string;
    workflowId: string;
    triggerType: CampaignWorkflowTriggerType;
    correlationId: string;
    payload: Record<string, unknown>;
    dispatchPayload: Record<string, unknown>;
    requestedByUserId: string;
  }):
    | {
        execution: CampaignWorkflowExecution;
        interopDispatch: {
          dispatchId: string;
          executorId: string;
          contractVersion: string;
          callback: { method: string; endpoint: string; requiredFields: string[] };
          run: { workflowId: string; executionId: string; correlationId: string; status: string };
          payload: Record<string, unknown>;
        };
      }
    | { error: "workflow_not_found" | "correlation_id_required" } {
    return dispatchCampaignPipelineExternalOrchestratorRun<CampaignWorkflowExecution, CampaignWorkflowTriggerType>({
      executorId: input.executorId,
      workflowId: input.workflowId,
      triggerType: input.triggerType,
      correlationId: input.correlationId,
      payload: input.payload,
      dispatchPayload: input.dispatchPayload,
      requestedByUserId: input.requestedByUserId,
      deps: {
        asString,
        runWorkflowExecution: (runInput) => this.runWorkflowExecution(runInput),
        createDispatchId: () => `interop_dispatch_${randomUUID()}`,
        nextTimelineIndexForExecution: (executionId) => this.nextTimelineIndexForExecution(executionId),
        recordEvent: (eventInput) =>
          this.recordEvent({
            briefId: eventInput.briefId,
            eventType: eventInput.eventType as CampaignWorkflowEventType,
            payload: eventInput.payload,
          }),
      },
    });
  }

  reconcileExternalOrchestratorCallback(input: {
    executorId: string;
    executionId: string;
    correlationId: string;
    callbackStatus: "acknowledged" | "succeeded" | "failed" | "paused";
    callbackEventType: string;
    callbackPayload: Record<string, unknown>;
    reconciledByUserId: string;
  }):
    | {
        executionId: string;
        workflowId: string;
        correlationId: string;
        callbackStatus: "acknowledged" | "succeeded" | "failed" | "paused";
        callbackEventType: string;
      }
    | { error: "execution_not_found" | "correlation_mismatch" } {
    return reconcileCampaignPipelineExternalOrchestratorCallback({
      executorId: input.executorId,
      executionId: input.executionId,
      correlationId: input.correlationId,
      callbackStatus: input.callbackStatus,
      callbackEventType: input.callbackEventType,
      callbackPayload: input.callbackPayload,
      reconciledByUserId: input.reconciledByUserId,
      deps: {
        getWorkflowExecutionRecordById: (executionId) => this.getWorkflowExecutionRecordById(executionId),
        nextTimelineIndexForExecution: (executionId) => this.nextTimelineIndexForExecution(executionId),
        recordEvent: (eventInput) =>
          this.recordEvent({
            briefId: eventInput.briefId,
            eventType: eventInput.eventType as CampaignWorkflowEventType,
            payload: eventInput.payload,
          }),
      },
    });
  }

  runWorkflowExecutionWithQa(input: {
    workflowId: string;
    triggerType: CampaignWorkflowTriggerType;
    payload: Record<string, unknown>;
    requestedByUserId: string;
    qa: {
      prompt?: string;
      selectedTestTypes?: QaTestType[];
      scopePluginIds?: string[];
      scopeRoutes?: string[];
    };
  }):
    | {
        execution: CampaignWorkflowExecution;
        qa: {
          generationJobId: string;
          loadedCount: number;
          loadedAt: string;
          selectedTestTypes: QaTestType[];
          suiteName: string;
        };
      }
    | { error: "workflow_not_found" | "qa_generation_unavailable" } {
    return runCampaignWorkflowExecutionWithQa<CampaignWorkflowExecution, CampaignWorkflowTriggerType, QaTestType>({
      workflowId: input.workflowId,
      triggerType: input.triggerType,
      payload: input.payload,
      requestedByUserId: input.requestedByUserId,
      qa: input.qa,
      deps: {
        hasTable: (tableName) => this.hasTable(tableName),
        runWorkflowExecution: (runInput) => this.runWorkflowExecution(runInput),
        generateQaCasesFromPrompt,
        normalizeSelectedTestTypes: normalizeQaSelectedTestTypes,
        buildGeneratedTests: buildQaGeneratedTests,
        defaultTestType: "ui_functional",
        baseTagByType: {
          ui_functional: "@ui",
          visual_regression: "@visual",
          accessibility: "@a11y",
          integration_e2e: "@e2e",
          security: "@security",
        },
        createId: () => randomUUID(),
        createGenerationJobId: () => `qa_gen_${randomUUID()}`,
        nowIso: isoNow,
        persistGenerationJob: (persistInput) => {
          this.db
            .prepare(
              `INSERT INTO qa_generation_jobs (
                id, requested_by_user_id, prompt, scope_json, status, result_json, error, created_at, updated_at
              ) VALUES (?, ?, ?, ?, 'completed', ?, NULL, ?, ?)`,
            )
            .run(
              persistInput.generationJobId,
              persistInput.requestedByUserId,
              persistInput.prompt,
              JSON.stringify(persistInput.scope),
              JSON.stringify({
                suiteName: persistInput.suiteName,
                cases: persistInput.cases,
                tests: persistInput.tests,
                selectedTestTypes: persistInput.selectedTestTypes,
              }),
              persistInput.now,
              persistInput.now,
            );
        },
      },
    });
  }

  getWorkflowExecution(
    workflowId: string,
    executionId: string,
  ): CampaignWorkflowExecution | { error: "workflow_not_found" | "execution_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const execution = getCampaignPipelineWorkflowExecution<CampaignWorkflowTriggerType, CampaignWorkflowExecutionStatus>(this.db, {
      workflowId,
      executionId,
    });
    if (!execution) {
      return { error: "execution_not_found" };
    }
    return execution;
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
    return listCampaignPipelineWorkflowExecutions<CampaignWorkflowTriggerType, CampaignWorkflowExecutionStatus>(this.db, {
      workflowId,
      limit,
    });
  }

  listSampleExecutions(limit: number, sampleId?: string | null): CampaignSampleExecution[] {
    return listCampaignPipelineSampleExecutions<CampaignWorkflowTriggerType, CampaignWorkflowExecutionStatus>(this.db, {
      limit,
      sampleId: asString(sampleId),
    });
  }

  listWorkflowEvents(workflowId: string, limit: number): CampaignWorkflowEvent[] | { error: "workflow_not_found" } {
    const workflow = this.listWorkflows(null).find((item) => item.id === workflowId);
    if (!workflow) {
      return { error: "workflow_not_found" };
    }
    const rows = listCampaignPipelineEventsByWorkflowId(this.db, workflowId, limit);
    return rows.map((row) => ({
      id: row.id,
      eventType: row.eventType as CampaignWorkflowEventType,
      payload: row.payload,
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
    return getCampaignPipelineProfileSettings(this.db, {
      profileId,
      defaultConfig: defaultProfileConfig,
      parseConfig: parseProfileConfig,
    });
  }

  validateSettingsConfig(rawConfig: unknown): { config: CampaignPipelineProfileConfig; errors: string[] } {
    return validateCampaignPipelineSettingsConfig(rawConfig, {
      parseConfig: parseProfileConfig,
      validateConfig: validateProfileConfig,
    });
  }

  updateProfileSettings(input: {
    profileId: string;
    config: unknown;
  }): {
    profileId: string;
    config: CampaignPipelineProfileConfig;
    errors: string[];
  } | null {
    return updateCampaignPipelineProfileSettings(this.db, {
      profileId: input.profileId,
      rawConfig: input.config,
      defaultConfig: defaultProfileConfig,
      parseConfig: parseProfileConfig,
      validateConfig: validateProfileConfig,
      nowIso: isoNow,
      recordEvent: (eventType, payload) => {
        this.recordEvent({
          briefId: null,
          eventType: eventType as CampaignWorkflowEventType,
          payload,
        });
      },
    });
  }

  createValidatedBrief(input: { profileId: string; payload: unknown }): {
    id: string;
    status: BriefStatus;
    parsed: ParsedCampaignBrief;
    validationErrors: string[];
    conceptMode: ConceptMode;
    nextStage: "stage_a_rework" | "stage_b_ready";
  } | null {
    return createCampaignPipelineValidatedBriefFacade<
      CampaignTier,
      CampaignPipelineProfileConfig,
      ParsedCampaignBrief,
      BriefStatus,
      ConceptMode
    >({
      profileId: input.profileId,
      payload: input.payload,
      deps: {
        getProfile: (profileId) => this.getProfile(profileId),
        dbInsertBrief: (payload) =>
          dbInsertCampaignPipelineBrief({
            db: this.db,
            ...payload,
          }),
        recordEvent: (eventInput) =>
          this.recordEvent({
            briefId: eventInput.briefId,
            eventType: eventInput.eventType as CampaignWorkflowEventType,
            payload: eventInput.payload,
          }),
        queueTrelloUpdate: (updateInput) => this.queueTrelloUpdate(updateInput),
        asRecord,
        asString,
        asStringArray,
        normalizeTier,
        normalizeDatesType: (value) => normalizeDatesType(value),
        defaultTier: "bronze",
        defaultDates: "single",
        nowIso: isoNow,
        createBriefId: () => `campaign_brief_${randomUUID()}`,
        resolveStatus: (validationErrors) => (validationErrors.length > 0 ? "validation_failed" : "validated"),
        resolveConceptMode: (parsed) => (parsed.isConceptAutoEligible ? "automated" : "manual"),
      },
    });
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
    return getCampaignPipelineLatestConcept<ConceptStatus>(this.db, briefId);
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
    return generateCampaignPipelineConceptFacade<CampaignTier, ConceptMode, ConceptStatus, BriefStatus>({
      briefId: input.briefId,
      deps: {
        getBrief: (briefId) => this.getBrief(briefId),
        getLatestConcept: (briefId) => this.getLatestConcept(briefId),
        getMaxAmendRounds: ({ profileId, tier }) => this.getProfile(profileId)?.config.amends.maxRoundsByTier[tier] ?? 2,
        nowIso: isoNow,
        createConceptId: () => `campaign_concept_${randomUUID()}`,
        db: {
          insertDraftConcept: (payload) =>
            insertCampaignPipelineDraftConcept(this.db, {
              conceptId: payload.conceptId,
              briefId: payload.briefId,
              concept: payload.concept,
              amendRound: payload.amendRound,
              maxAmendRounds: payload.maxAmendRounds,
              nowIso: payload.nowIso,
            }),
          updateBriefStatus: (payload) =>
            updateCampaignPipelineBriefStatus(this.db, {
              briefId: payload.briefId,
              status: payload.status as BriefStatus,
              nowIso: payload.nowIso,
            }),
        },
        recordEvent: (eventInput) =>
          this.recordEvent({
            briefId: eventInput.briefId,
            eventType: eventInput.eventType as CampaignWorkflowEventType,
            payload: eventInput.payload,
          }),
        queueTrelloUpdate: (updateInput) => this.queueTrelloUpdate(updateInput),
      },
    });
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
    return applyCampaignPipelineConceptFeedbackFacade<ConceptStatus, BriefStatus>({
      briefId: input.briefId,
      decision: input.decision,
      notes: input.notes,
      deps: {
        asString,
        getBrief: (briefId) => this.getBrief(briefId),
        getLatestConcept: (briefId) => this.getLatestConcept(briefId),
        isManualTriggerEnabled: (profileId) => this.getProfile(profileId)?.config.amends.manualTriggerEnabled ?? true,
        nowIso: isoNow,
        db: {
          updateConceptApproved: (payload) =>
            updateCampaignPipelineConceptApproved(this.db, {
              conceptId: payload.conceptId,
              feedback: payload.feedback,
              nowIso: payload.nowIso,
            }),
          updateConceptAmend: (payload) =>
            updateCampaignPipelineConceptAmend(this.db, {
              conceptId: payload.conceptId,
              status: payload.status,
              feedback: payload.feedback,
              escalationRequired: payload.escalationRequired,
              nowIso: payload.nowIso,
            }),
          updateBriefStatus: (payload) =>
            updateCampaignPipelineBriefStatus(this.db, {
              briefId: payload.briefId,
              status: payload.status as BriefStatus,
              nowIso: payload.nowIso,
            }),
        },
        recordEvent: (eventInput) =>
          this.recordEvent({
            briefId: eventInput.briefId,
            eventType: eventInput.eventType as CampaignWorkflowEventType,
            payload: eventInput.payload,
          }),
        queueTrelloUpdate: (updateInput) => this.queueTrelloUpdate(updateInput),
      },
    });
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
    return evaluateCampaignPipelineSignals<FormatClass, SignalType>({
      briefId: input.briefId,
      signals: input.signals,
      deps: {
        getBrief: (briefId) => this.getBrief(briefId),
        getProfileConfig: (profileId) => this.getProfile(profileId)?.config ?? null,
        defaultConfig: defaultProfileConfig,
        normalizeSignalType,
        resolveFormatClass,
        resolveNextStage: resolveCampaignSignalNextStage,
        buildRecommendation: buildCampaignSignalRecommendation,
        buildTrelloMessage: buildCampaignSignalTrelloMessage,
        markBriefConceptApproved: (briefId) =>
          markCampaignPipelineBriefConceptApprovedFromSignal(this.db, {
            briefId,
            nowIso: isoNow(),
          }),
        recordEvaluated: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.SIGNALS_EVALUATED,
            payload: {
              decision: payload.decision,
              reasonCode: payload.reasonCode,
              matchedApprovalSignals: payload.matchedApprovalSignals,
              matchedRejectionSignals: payload.matchedRejectionSignals,
              unsupportedSignals: payload.unsupportedSignals,
              escalationTarget: payload.escalationTarget,
              diagnostics: payload.diagnostics,
            },
          }),
        queueSignalUpdate: (payload) =>
          this.queueTrelloUpdate(
            buildCampaignTrelloSignalUpdate({
              briefId: payload.briefId,
              message: payload.message,
              decision: payload.decision,
              reasonCode: payload.reasonCode,
              escalationTarget: payload.escalationTarget,
              nextStage: payload.nextStage,
            }),
          ),
      },
    });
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
    return dispatchCampaignPipelineProductionJob({
      briefId: input.briefId,
      payload: input.payload,
      executorMode: input.executorMode,
      deps: {
        getBrief: (briefId) => this.getBrief(briefId),
        parsePayload: (candidate, brief) =>
          parseProductionDispatchPayload(
            candidate,
            brief
              ? {
                  id: brief.id,
                  parsed: brief.parsed,
                  tier: brief.tier,
                }
              : null,
          ),
        nowIso: isoNow,
        generateJobId: () => `campaign_prod_${randomUUID()}`,
        defaultExecutorMode: "desktop_bridge",
        insertQueuedProductionJob: (payload) =>
          insertCampaignPipelineQueuedProductionJob(this.db, {
            id: payload.id,
            briefId: payload.briefId,
            executorMode: payload.executorMode,
            payload: payload.payload,
            nowIso: payload.nowIso,
          }),
        updateBriefStatus: (payload) =>
          updateCampaignPipelineBriefStatus(this.db, {
            briefId: payload.briefId,
            status: payload.status as BriefStatus,
            nowIso: payload.nowIso,
          }),
        recordDispatched: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.PRODUCTION_DISPATCHED,
            payload: {
              jobId: payload.jobId,
              executorMode: payload.executorMode,
            },
          }),
      },
    });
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
    return getCampaignPipelineProductionJob<ProductionJobStatus, ProductionExecutorMode, ProductionDispatchPayload>(this.db, jobId);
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
    return executeCampaignPipelineProductionJob<ProductionJobStatus, ProductionExecutorMode, ProductionDispatchPayload>({
      jobId,
      deps: {
        getProductionJob: (id) => this.getProductionJob(id),
        nowIso: isoNow,
        markRunning: (payload) =>
          markCampaignPipelineProductionJobRunning(this.db, {
            id: payload.id,
            attempts: payload.attempts,
            nowIso: payload.nowIso,
          }),
        markFailed: (payload) =>
          markCampaignPipelineProductionJobFailed(this.db, {
            id: payload.id,
            errorCode: payload.errorCode,
            errorDetail: payload.errorDetail,
            nowIso: payload.nowIso,
          }),
        markSucceeded: (payload) =>
          markCampaignPipelineProductionJobSucceeded(this.db, {
            id: payload.id,
            result: payload.result,
            nowIso: payload.nowIso,
          }),
        recordFailed: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.PRODUCTION_FAILED,
            payload: {
              jobId: payload.jobId,
              errorCode: payload.errorCode,
            },
          }),
        recordSucceeded: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.PRODUCTION_SUCCEEDED,
            payload: {
              jobId: payload.jobId,
              artifactCount: payload.artifactCount,
            },
          }),
      },
    });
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
    return getCampaignPipelineLatestQaReview<QaReviewStatus>(this.db, briefId);
  }

  getLatestSucceededProductionJobId(briefId: string): string | null {
    return getCampaignPipelineLatestSucceededProductionJobId(this.db, briefId);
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
    return planCampaignPipelineAutomationForBrief<BriefStatus, ConceptMode>({
      briefId: input.briefId,
      autoConceptApprove: input.autoConceptApprove,
      autoQaApprove: input.autoQaApprove,
      deps: {
        getBrief: (briefId) => {
          const brief = this.getBrief(briefId);
          if (!brief) {
            return null;
          }
          return {
            id: brief.id,
            status: brief.status,
            conceptMode: brief.conceptMode,
          };
        },
        getLatestConcept: (briefId) => {
          const concept = this.getLatestConcept(briefId);
          return concept
            ? {
                status: concept.status,
              }
            : null;
        },
        getLatestQaReview: (briefId) => {
          const qa = this.getLatestQaReview(briefId);
          return qa
            ? {
                status: qa.status,
              }
            : null;
        },
      },
    });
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
    return runCampaignPipelineAutomationForBrief<AutomationPauseReason, BriefStatus>({
      briefId: input.briefId,
      autoConceptApprove: input.autoConceptApprove,
      autoQaApprove: input.autoQaApprove,
      triggerType: input.triggerType,
      deps: {
        nowIso: isoNow,
        planAutomationForBrief: (planInput) => this.planAutomationForBrief(planInput),
        executeAutomationAction: (executionInput) =>
          {
            const execution = executeCampaignPipelineAutomationAction({
              plan: executionInput.plan,
              steps: executionInput.steps,
              deps: {
                getBrief: (briefId) => this.getBrief(briefId),
                generateConcept: (briefId) => {
                  const generated = this.generateConcept({ briefId });
                  return !("error" in generated);
                },
                approveConcept: (briefId) => {
                  const feedback = this.applyConceptFeedback({
                    briefId,
                    decision: "approve",
                    notes: "Automation auto-approved concept.",
                  });
                  return !("error" in feedback);
                },
                dispatchProduction: (dispatchInput) => {
                  const dispatched = this.dispatchProductionJob({
                    briefId: dispatchInput.briefId,
                    executorMode: "desktop_bridge",
                    payload: dispatchInput.payload,
                  });
                  if ("error" in dispatched) {
                    return null;
                  }
                  return { jobId: dispatched.jobId };
                },
                executeProductionJob: (jobId) => this.executeProductionJob(jobId),
                getLatestSucceededProductionJobId: (briefId) => this.getLatestSucceededProductionJobId(briefId),
                createQaReview: (reviewInput) => {
                  const review = this.createQaReview(reviewInput);
                  return !("error" in review);
                },
                approveQa: (briefId) => {
                  const approved = this.decideQaReview({
                    briefId,
                    decision: "approve",
                    notes: "Automation auto-approved QA.",
                  });
                  return !("error" in approved);
                },
                publishDistribution: (briefId) => {
                  const published = this.publishDistribution({ briefId, provider: "canto" });
                  return !("error" in published);
                },
              },
            });
            if (execution.outcome === "terminal" && execution.mode === "failed" && execution.finalStatusForRecord) {
              return {
                ...execution,
                finalStatusForRecord: execution.finalStatusForRecord as BriefStatus,
              } as CampaignAutomationActionExecutionResult<BriefStatus>;
            }
            return execution as CampaignAutomationActionExecutionResult<BriefStatus>;
          },
        finalizeRun: (finalizeInput) =>
          finalizeCampaignAutomationRun<AutomationPauseReason, BriefStatus>({
            briefId: finalizeInput.briefId,
            mode: finalizeInput.mode,
            triggerType: finalizeInput.triggerType,
            steps: finalizeInput.steps,
            startedAt: finalizeInput.startedAt,
            finishedAt: finalizeInput.finishedAt,
            notFoundPauseReason: "brief_not_found",
            pauseReasonForPaused: finalizeInput.pauseReasonForPaused,
            failedPauseReason: "unknown_state",
            finalStatusForRecord: finalizeInput.finalStatusForRecord,
          }),
        recordRun: (runRecord) => this.recordAutomationRun(runRecord),
        getBriefStatus: (briefId) => this.getBrief(briefId)?.status ?? null,
        buildFallbackResult: (fallbackInput) =>
          buildCampaignAutomationFallbackResult<AutomationPauseReason, BriefStatus>({
            briefId: fallbackInput.briefId,
            briefStatus: fallbackInput.briefStatus,
            steps: fallbackInput.steps,
            failedPauseReason: "unknown_state",
          }),
      },
    });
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
    insertCampaignPipelineAutomationRun(this.db, input);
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
    return listCampaignPipelineAutomationRuns<AutomationRunStatus>(this.db, { briefId, limit });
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
    const row = getCampaignPipelineWorkerConfig(this.db);
    if (!row) {
      this.seedDefaultWorkerConfig();
      return this.getWorkerConfig();
    }
    return row;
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
    updateCampaignPipelineWorkerConfig(this.db, {
      profileId,
      enabled: input.enabled ?? current.enabled,
      intervalMs,
      autoConceptApprove: input.autoConceptApprove ?? current.autoConceptApprove,
      autoQaApprove: input.autoQaApprove ?? current.autoQaApprove,
      nowIso: isoNow,
    });

    this.recordEvent({
      briefId: null,
      eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.AUTOMATION_WORKER_CONFIG_UPDATED,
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
    return runCampaignPipelineWorkerIfDue({
      force: input?.force,
      deps: {
        getWorkerConfig: () => this.getWorkerConfig(),
        runAutomationWorkerTick: (payload) => this.runAutomationWorkerTick(payload),
        touchWorkerLastRun: () => touchCampaignPipelineWorkerLastRun(this.db, { nowIso: isoNow }),
        nowMs: () => Date.now(),
      },
    });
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
    return runCampaignPipelineWorkerTickExecution<AutomationPauseReason, BriefStatus>({
      profileId: input.profileId,
      limit: input.limit,
      autoConceptApprove: input.autoConceptApprove,
      autoQaApprove: input.autoQaApprove,
      deps: {
        resolveProfileId: (profileId) => this.getProfile(profileId)?.id ?? null,
        listCandidateBriefIds: (profileId, limit) =>
          listCampaignPipelineWorkerTickCandidateBriefIds(this.db, { profileId, limit }),
        runAutomationForBrief: (briefId, options) =>
          this.runAutomationForBrief({
            briefId,
            autoConceptApprove: options.autoConceptApprove,
            autoQaApprove: options.autoQaApprove,
            triggerType: "worker_tick",
          }),
      },
    });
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
    return createCampaignPipelineQaReview<CampaignTier, QaReviewStatus>({
      briefId: input.briefId,
      productionJobId: input.productionJobId,
      deps: {
        getBrief: (briefId) => this.getBrief(briefId),
        getLatestSucceededProductionJobId: (briefId) => this.getLatestSucceededProductionJobId(briefId),
        getProductionJob: (jobId) => this.getProductionJob(jobId),
        getMaxAmendRounds: ({ profileId, tier }) => this.getProfile(profileId)?.config.amends.maxRoundsByTier[tier] ?? 2,
        getLatestQaReviewAmendRound: (briefId) => this.getLatestQaReview(briefId)?.amendRound ?? null,
        nowIso: isoNow,
        generateReviewId: () => `campaign_qa_${randomUUID()}`,
        insertPendingQaReview: (payload) =>
          insertCampaignPipelinePendingQaReview(this.db, {
            id: payload.reviewId,
            briefId: payload.briefId,
            productionJobId: payload.productionJobId,
            amendRound: payload.amendRound,
            maxAmendRounds: payload.maxAmendRounds,
            contactSheet: payload.contactSheet,
            nowIso: payload.nowIso,
          }),
        updateBriefStatus: (payload) =>
          updateCampaignPipelineBriefStatus(this.db, {
            briefId: payload.briefId,
            status: payload.status as BriefStatus,
            nowIso: payload.nowIso,
          }),
        recordQaReviewCreated: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.QA_REVIEW_CREATED,
            payload: {
              reviewId: payload.reviewId,
              productionJobId: payload.productionJobId,
              amendRound: payload.amendRound,
            },
          }),
        queueQaReviewCreatedUpdate: (payload) =>
          this.queueTrelloUpdate(
            buildCampaignTrelloQaReviewCreatedUpdate({
              briefId: payload.briefId,
              reviewId: payload.reviewId,
              productionJobId: payload.productionJobId,
              amendRound: payload.amendRound,
              maxAmendRounds: payload.maxAmendRounds,
            }),
          ),
      },
    });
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
    return decideCampaignPipelineQaReview<QaReviewStatus>({
      briefId: input.briefId,
      decision: input.decision,
      notes: asString(input.notes) ?? null,
      deps: {
        getBrief: (briefId) => this.getBrief(briefId),
        getPendingQaReview: (briefId) => this.getLatestQaReview(briefId),
        isManualTriggerEnabled: (profileId) => this.getProfile(profileId)?.config.amends.manualTriggerEnabled ?? true,
        nowIso: isoNow,
        markQaReviewApproved: (payload) =>
          markCampaignPipelineQaReviewApproved(this.db, {
            reviewId: payload.reviewId,
            notes: payload.notes,
            nowIso: payload.nowIso,
          }),
        markQaReviewDecision: (payload) =>
          markCampaignPipelineQaReviewDecision(this.db, {
            reviewId: payload.reviewId,
            status: payload.status,
            notes: payload.notes,
            escalationRequired: payload.escalationRequired,
            nowIso: payload.nowIso,
          }),
        updateBriefStatus: (payload) =>
          updateCampaignPipelineBriefStatus(this.db, {
            briefId: payload.briefId,
            status: payload.status as BriefStatus,
            nowIso: payload.nowIso,
          }),
        recordQaApproved: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.QA_APPROVED,
            payload: {
              reviewId: payload.reviewId,
            },
          }),
        recordQaReworkOrEscalated: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: payload.escalated ? CAMPAIGN_PIPELINE_EVENT_TYPES.QA_ESCALATED_MANUAL : CAMPAIGN_PIPELINE_EVENT_TYPES.QA_REWORK_REQUIRED,
            payload: {
              reviewId: payload.reviewId,
              amendRound: payload.amendRound,
              maxAmendRounds: payload.maxAmendRounds,
            },
          }),
        queueQaApprovedUpdate: (payload) =>
          this.queueTrelloUpdate(
            buildCampaignTrelloQaApprovedUpdate({
              briefId: payload.briefId,
              reviewId: payload.reviewId,
            }),
          ),
        queueQaReworkOrEscalatedUpdate: (payload) =>
          this.queueTrelloUpdate(
            buildCampaignTrelloQaReworkOrEscalatedUpdate({
              briefId: payload.briefId,
              reviewId: payload.reviewId,
              escalated: payload.escalated,
              status: payload.status,
              nextStage: payload.nextStage,
              amendRound: payload.amendRound,
            }),
          ),
      },
    });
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
    return getCampaignPipelineLatestDistribution<DistributionStatus>(this.db, briefId);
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
    return publishCampaignPipelineDistribution<CampaignTier, DistributionStatus>({
      briefId: input.briefId,
      provider: input.provider,
      deps: {
        getBrief: (briefId) => this.getBrief(briefId),
        getApprovedQaReview: (briefId) => this.getLatestQaReview(briefId),
        getProductionArtifacts: (jobId) => {
          const productionJob = this.getProductionJob(jobId);
          if (!productionJob || !productionJob.result || !Array.isArray(productionJob.result.artifacts)) {
            return null;
          }
          return productionJob.result.artifacts as Array<Record<string, unknown>>;
        },
        getFolderPattern: (profileId) =>
          this.getProfile(profileId)?.config.distribution.cantoFolderPattern ?? "{campaignId}_{campaignName}",
        nowIso: isoNow,
        generateDistributionId: () => `campaign_dist_${randomUUID()}`,
        insertPublishedDistribution: (payload) =>
          insertCampaignPipelinePublishedDistribution(this.db, {
            id: payload.distributionId,
            briefId: payload.briefId,
            provider: payload.provider,
            folderPath: payload.folderPath,
            assets: payload.assets,
            metadata: payload.metadata,
            trelloNotification: payload.trelloNotification,
            nowIso: payload.nowIso,
          }),
        updateBriefStatus: (payload) =>
          updateCampaignPipelineBriefStatus(this.db, {
            briefId: payload.briefId,
            status: payload.status as BriefStatus,
            nowIso: payload.nowIso,
          }),
        recordDistributionPublished: (payload) =>
          this.recordEvent({
            briefId: payload.briefId,
            eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.DISTRIBUTION_PUBLISHED,
            payload: {
              distributionId: payload.distributionId,
              provider: payload.provider,
              folderPath: payload.folderPath,
              assetCount: payload.assetCount,
            },
          }),
        queueDistributionPublishedUpdate: (payload) =>
          this.queueTrelloUpdate(
            buildCampaignTrelloDistributionPublishedUpdate({
              briefId: payload.briefId,
              provider: payload.provider,
              distributionId: payload.distributionId,
              folderPath: payload.folderPath,
              assetCount: payload.assetCount,
            }),
          ),
      },
    });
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
    return getCampaignPipelineDashboardSummary(this.db);
  }

  getSystemHealth(): {
    checkedAt: string;
    connectors: Array<{ provider: string; status: "connected" | "degraded" | "disconnected"; ready: boolean }>;
    queue: { ready: boolean };
    productionExecutor: { mode: "desktop_bridge"; ready: boolean };
    rag: { ready: boolean; status: "connected" | "degraded" | "disconnected" };
  } {
    return getCampaignPipelineSystemHealth(this.db, {
      hasIntegrationConnectorsTable: this.hasTable("integration_connectors"),
      nowIso: isoNow,
      connectorProviders: ["trello", "canto", "indesign"],
    });
  }

  private recordEvent(input: {
    briefId: string | null;
    eventType: CampaignWorkflowEventType;
    payload: Record<string, unknown>;
  }) {
    recordCampaignPipelineEvent(this.db, input);
  }

  private getWorkflowExecutionRecordById(executionId: string): {
    executionId: string;
    workflowId: string;
    status: string;
    correlationId: string;
  } | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id AS executionId,
            workflow_id AS workflowId,
            status,
            payload_json AS payloadJson
          FROM campaign_pipeline_workflow_executions
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(executionId) as
      | {
          executionId: string;
          workflowId: string;
          status: string;
          payloadJson: string;
        }
      | undefined;
    if (!row) {
      return null;
    }
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(row.payloadJson) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    const correlationId = asString(payload.correlationId) ?? "";
    return {
      executionId: row.executionId,
      workflowId: row.workflowId,
      status: row.status,
      correlationId,
    };
  }

  private nextTimelineIndexForExecution(executionId: string): number {
    const rows = this.db
      .prepare(
        `
          SELECT payload_json AS payloadJson
          FROM campaign_pipeline_events
          WHERE payload_json LIKE ?
          ORDER BY created_at DESC
          LIMIT 500
        `,
      )
      .all(`%"executionId":"${executionId}"%`) as Array<{ payloadJson: string }>;
    let maxTimelineIndex = 0;
    for (const row of rows) {
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(row.payloadJson) as Record<string, unknown>;
      } catch {
        payload = {};
      }
      const timelineIndex = asFiniteNumber(payload.timelineIndex);
      if (timelineIndex && timelineIndex > maxTimelineIndex) {
        maxTimelineIndex = timelineIndex;
      }
    }
    return maxTimelineIndex + 1;
  }
}

export const campaignPipelinesApiPlugin: ApiPluginDefinition = {
  id: "campaign-pipelines",
  mountPath: "/plugin/campaign-pipelines",
  register: (app, context) => {
    const router = buildCampaignPipelineRouter({
      context,
      store: new CampaignPipelinesStore(context.sqlitePath),
    });
    app.use("/plugin/campaign-pipelines", router);
    startCampaignPipelineWorkerScheduler({
      env: process.env,
      createStore: () => new CampaignPipelinesStore(context.sqlitePath),
      deps: {
        asBoolean,
        setInterval: (fn, ms) => setInterval(fn, ms),
      },
    });
  },
};
