import { useEffect, useMemo, useState } from "react";
import type { PluginCapabilityDescriptor } from "@shared";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";

type CampaignSection = "overview" | "settings" | "info";
type CampaignTimelineView = "cards" | "json";
type CampaignWorkflowStageId = "A" | "B" | "C" | "D" | "E" | "F";
type CampaignSettingsEditorMode = "cards" | "json";
type CampaignWorkerEditorMode = "cards" | "json";
type CampaignProductionEditorMode = "cards" | "json";
type CampaignBriefEditorMode = "cards" | "json";
type CampaignSignalEditorMode = "cards" | "json";
type CampaignTier = "bronze" | "silver" | "gold" | "platinum" | "diamond";
type CampaignSignalType = "label" | "checklist" | "custom_field" | "comment_command";

type CampaignProfile = {
  id: string;
  name: string;
  status: string;
  description: string | null;
};

type CampaignBriefResponse = {
  id: string;
  status: string;
  conceptMode: "automated" | "manual";
  nextStage: "stage_a_rework" | "stage_b_ready";
  validationErrors: string[];
  parsed: {
    assetTier: string;
    requiredFormats: string[];
    mandatoryFieldsMissing: string[];
    isConceptAutoEligible: boolean;
  };
};

type CampaignSignalResponse = {
  decision: "proceed" | "pause" | "ignore";
  reasonCode: string;
  nextStage: "stage_b_review" | "stage_c_ready";
  matchedApprovalSignals: Array<{ type: string; key: string; value: string }>;
  matchedRejectionSignals: Array<{ type: string; key: string; value: string }>;
  unsupportedSignals: Array<{ type: string; key: string; value: string }>;
};

type CampaignConceptGenerateResponse = {
  conceptId: string;
  briefId: string;
  conceptMode: "automated" | "manual";
  status: "draft";
  amendRound: number;
  maxAmendRounds: number;
  concept: Record<string, unknown>;
  nextStage: "stage_b_review";
};

type CampaignConceptDetailResponse = {
  id: string;
  briefId: string;
  status: "draft" | "approved" | "amend_requested" | "escalated_manual";
  concept: Record<string, unknown>;
  feedback: Array<Record<string, unknown>>;
  amendRound: number;
  maxAmendRounds: number;
  escalationRequired: boolean;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
};

type CampaignConceptFeedbackResponse = {
  conceptId: string;
  briefId: string;
  status: "approved" | "amend_requested" | "escalated_manual";
  escalationRequired: boolean;
  amendRound: number;
  maxAmendRounds: number;
  nextStage: "stage_c_ready" | "stage_b_review" | "manual_intervention_required";
};

type CampaignSettings = {
  profileId: string;
  config: Record<string, unknown>;
};

type CampaignProductionDispatchResponse = {
  jobId: string;
  status: "queued" | "running" | "succeeded" | "failed";
  nextStage: "production_in_progress";
};

type CampaignProductionJobResponse = {
  id: string;
  status: "queued" | "running" | "succeeded" | "failed";
  attempts: number;
  errorCode: string | null;
  errorDetail: string | null;
  result: Record<string, unknown> | null;
};

type CampaignQaReviewResponse = {
  reviewId: string;
  status: "pending_approval" | "approved" | "rework_required" | "escalated_manual";
  amendRound: number;
  maxAmendRounds: number;
  nextStage: "qa_review";
};

type CampaignQaDecisionResponse = {
  reviewId: string;
  status: "approved" | "rework_required" | "escalated_manual";
  escalationRequired: boolean;
  nextStage: "stage_e_ready" | "stage_c_rework" | "manual_intervention_required";
};

type CampaignDistributionResponse = {
  distributionId: string;
  status: "published";
  provider: "canto";
  folderPath: string;
  assetCount: number;
  nextStage: "stage_f_monitoring";
};

type CampaignDistributionDetailResponse = {
  id: string;
  briefId: string;
  provider: string;
  status: "published";
  folderPath: string;
  assets: Array<Record<string, unknown>>;
  metadata: Record<string, unknown>;
  trelloNotification: Record<string, unknown>;
};

type CampaignDashboardSummary = {
  totalCampaigns: number;
  completedCampaigns: number;
  failedCampaigns: number;
  campaignsByStatus: Array<{ status: string; total: number }>;
  productionJobs: { total: number; succeeded: number; failed: number };
  qa: { totalReviews: number; escalated: number };
  distributions: { published: number };
};

type CampaignSystemHealth = {
  checkedAt: string;
  connectors: Array<{ provider: string; status: "connected" | "degraded" | "disconnected"; ready: boolean }>;
  queue: { ready: boolean };
  productionExecutor: { mode: "desktop_bridge"; ready: boolean };
  rag: { ready: boolean; status: "connected" | "degraded" | "disconnected" };
};

type CampaignTrelloUpdate = {
  id: string;
  briefId: string;
  stage: string;
  status: "pending" | "sent";
  message: string;
  payload: Record<string, unknown>;
  createdAt: string;
  sentAt: string | null;
};

type CampaignTrelloSyncResponse = {
  syncedCount: number;
  updates: Array<{
    id: string;
    stage: string;
    message: string;
    payload: Record<string, unknown>;
    sentAt: string;
  }>;
};

type CampaignAutomationPlanResponse = {
  briefId: string;
  status: string;
  conceptMode: "automated" | "manual" | null;
  suggestedAction: string;
  pauseReason: string | null;
};

type CampaignAutomationRunResponse = {
  briefId: string;
  completed: boolean;
  pauseReason: string | null;
  steps: string[];
  finalStatus: string;
};

type CampaignAutomationRunHistoryItem = {
  id: string;
  briefId: string;
  triggerType: "manual_run" | "worker_tick";
  status: "completed" | "paused" | "failed";
  pauseReason: string | null;
  steps: string[];
  finalStatus: string;
  startedAt: string;
  finishedAt: string;
  createdAt: string;
};

type CampaignWorkerConfig = {
  id: string;
  profileId: string;
  enabled: boolean;
  intervalMs: number;
  autoConceptApprove: boolean;
  autoQaApprove: boolean;
  lastRunAt: string | null;
  updatedAt: string;
};

type CampaignWorkerRunDueResponse = {
  executed: boolean;
  reason: "disabled" | "not_due" | "ran";
  worker: CampaignWorkerConfig;
  run: {
    profileId: string;
    scannedCount: number;
    completedCount: number;
    pausedCount: number;
    failedCount: number;
    items: Array<{
      briefId: string;
      completed: boolean;
      pauseReason: string | null;
      finalStatus: string;
    }>;
  } | null;
  nextDueAt: string | null;
};

type CampaignWorkerConfigModel = {
  enabled: boolean;
  intervalMs: number;
  profileId: string;
  autoConceptApprove: boolean;
  autoQaApprove: boolean;
};

type CampaignProductionTargetModel = {
  formatKey: string;
  outputExt: string;
};

type CampaignProductionModel = {
  masterAsset: string;
  targets: CampaignProductionTargetModel[];
  includeRules: boolean;
  rulesJson: string;
  includeCampaignContext: boolean;
  campaignContextJson: string;
};

type CampaignBriefModel = {
  campaignName: string;
  campaignObjective: string;
  dates: "single" | "multi_date" | "range" | "ongoing";
  targetAudience: string;
  locationsCsv: string;
  keyMessaging: string;
  ctasCsv: string;
  assetTier: CampaignTier;
  requiredFormatsCsv: string;
  brandAssetsCantoRef: string;
  deadlines: string;
  sourceType: string;
  sourceRef: string;
};

type CampaignSignalModel = {
  type: CampaignSignalType;
  key: string;
  value: string;
};

type CampaignWorkflowStageCard = {
  id: CampaignWorkflowStageId;
  title: string;
  mode: "automatic" | "manual" | "hybrid";
  owner: string;
  dependencies: string[];
  stepHints: string[];
};

const workflowStageCards: CampaignWorkflowStageCard[] = [
  {
    id: "A",
    title: "Brief Submission & Validation",
    mode: "automatic",
    owner: "Marketing + AI Validator",
    dependencies: ["Trello (webhook/poller)", "Profile settings", "Validation rules"],
    stepHints: ["brief.validated", "signals.evaluated"],
  },
  {
    id: "B",
    title: "Design Concept Creation",
    mode: "hybrid",
    owner: "AI (Bronze/Silver) or Designer (Gold+)",
    dependencies: ["RAG retrieval", "Template library", "Brand assets", "Amend rules"],
    stepHints: ["concept.generated", "concept.reviewed"],
  },
  {
    id: "C",
    title: "Multi-Format Production",
    mode: "automatic",
    owner: "Automation + InDesign executor",
    dependencies: ["Approved concept", "Format rules", "Desktop bridge / InDesign server"],
    stepHints: ["production.dispatched", "production.executed"],
  },
  {
    id: "D",
    title: "Approval & QA",
    mode: "hybrid",
    owner: "Stakeholders + QA policy",
    dependencies: ["Contact sheet output", "QA sampling by tier", "Amend thresholds"],
    stepHints: ["qa.review.created", "qa.review.approved"],
  },
  {
    id: "E",
    title: "Asset Distribution & Storage",
    mode: "automatic",
    owner: "Distribution connector",
    dependencies: ["Canto connector", "Metadata tagging rules", "Trello write-back"],
    stepHints: ["distribution.published"],
  },
  {
    id: "F",
    title: "Monitoring & Dashboard",
    mode: "automatic",
    owner: "Ops and PM",
    dependencies: ["Health checks", "Run history", "Worker scheduler metrics"],
    stepHints: ["monitoring.complete"],
  },
];

const sectionClass = (active: boolean): string =>
  [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active
      ? "border-brand-400 bg-brand-50 text-brand-700"
      : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
  ].join(" ");

const resolveSection = (pathname: string): CampaignSection => {
  if (pathname.includes("/plugins/campaign-pipelines/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/campaign-pipelines/info")) {
    return "info";
  }
  return "overview";
};

const parseJsonInput = (value: string): { value: unknown; error: string | null } => {
  try {
    return { value: JSON.parse(value) as unknown, error: null };
  } catch (error) {
    return {
      value: null,
      error: error instanceof Error ? error.message : "Invalid JSON input",
    };
  }
};

type CampaignSettingsModel = {
  acceptedSignals: Record<CampaignSignalType, boolean>;
  approvalIndicatorsCsv: string;
  rejectionIndicatorsCsv: string;
  tierDefaultsCsv: Record<CampaignTier, string>;
  qaSampleRateByTier: Record<CampaignTier, number>;
  maxAmendRoundsByTier: Record<CampaignTier, number>;
  manualTriggerEnabled: boolean;
  escalationTargetMode: "user_or_role_tag";
  cantoFolderPattern: string;
};

const tiers: CampaignTier[] = ["bronze", "silver", "gold", "platinum", "diamond"];
const signals: CampaignSignalType[] = ["label", "checklist", "custom_field", "comment_command"];

const defaultSettingsModel: CampaignSettingsModel = {
  acceptedSignals: {
    label: true,
    checklist: true,
    custom_field: true,
    comment_command: true,
  },
  approvalIndicatorsCsv: "approved,ready",
  rejectionIndicatorsCsv: "rejected,blocked",
  tierDefaultsCsv: {
    bronze: "a4_poster,facebook_1200x628",
    silver: "a4_poster,facebook_1200x628,instagram_1080x1080",
    gold: "a4_poster,social_set",
    platinum: "full_campaign_set",
    diamond: "full_campaign_set,bespoke",
  },
  qaSampleRateByTier: {
    bronze: 0.1,
    silver: 0.15,
    gold: 0.2,
    platinum: 0.2,
    diamond: 0.25,
  },
  maxAmendRoundsByTier: {
    bronze: 2,
    silver: 2,
    gold: 2,
    platinum: 2,
    diamond: 2,
  },
  manualTriggerEnabled: true,
  escalationTargetMode: "user_or_role_tag",
  cantoFolderPattern: "/Campaigns/{{campaignName}}",
};

const defaultWorkerConfigModel: CampaignWorkerConfigModel = {
  enabled: false,
  intervalMs: 60000,
  profileId: "arc_default",
  autoConceptApprove: true,
  autoQaApprove: false,
};

const defaultBriefModel: CampaignBriefModel = {
  campaignName: "Spring Launch",
  campaignObjective: "Drive event awareness",
  dates: "single",
  targetAudience: "Commuters",
  locationsCsv: "London",
  keyMessaging: "Book now",
  ctasCsv: "Book today",
  assetTier: "silver",
  requiredFormatsCsv: "a4_poster,facebook_1200x628",
  brandAssetsCantoRef: "canto://arc/spring-launch",
  deadlines: "2026-04-05",
  sourceType: "trello",
  sourceRef: "trello-card-123",
};

const defaultSignalModels: CampaignSignalModel[] = [{ type: "label", key: "status", value: "approved" }];

const defaultProductionModel: CampaignProductionModel = {
  masterAsset: "canto://arc/spring-launch/master-a4.indd",
  targets: [
    { formatKey: "a4_poster", outputExt: "pdf" },
    { formatKey: "facebook_1200x628", outputExt: "jpg" },
  ],
  includeRules: false,
  rulesJson: "{}",
  includeCampaignContext: false,
  campaignContextJson: "{}",
};

const toProductionPayload = (model: CampaignProductionModel): { value: Record<string, unknown>; error: string | null } => {
  let parsedRules: Record<string, unknown> | undefined;
  let parsedCampaignContext: Record<string, unknown> | undefined;
  if (model.includeRules) {
    const parsed = parseJsonInput(model.rulesJson);
    if (parsed.error || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
      return { value: {}, error: parsed.error ?? "Rules must be a JSON object." };
    }
    parsedRules = parsed.value as Record<string, unknown>;
  }
  if (model.includeCampaignContext) {
    const parsed = parseJsonInput(model.campaignContextJson);
    if (parsed.error || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
      return { value: {}, error: parsed.error ?? "Campaign context must be a JSON object." };
    }
    parsedCampaignContext = parsed.value as Record<string, unknown>;
  }
  const payload: Record<string, unknown> = {
    masterAsset: model.masterAsset.trim(),
    targets: model.targets
      .filter((target) => target.formatKey.trim().length > 0)
      .map((target) => ({
        formatKey: target.formatKey.trim(),
        outputExt: target.outputExt.trim() || undefined,
      })),
  };
  if (parsedRules) {
    payload.rules = parsedRules;
  }
  if (parsedCampaignContext) {
    payload.campaignContext = parsedCampaignContext;
  }
  return { value: payload, error: null };
};

const toBriefPayload = (model: CampaignBriefModel): Record<string, unknown> => ({
  brief: {
    campaignName: model.campaignName.trim(),
    campaignObjective: model.campaignObjective.trim(),
    dates: model.dates,
    targetAudience: model.targetAudience.trim(),
    locations: parseCsv(model.locationsCsv),
    keyMessaging: model.keyMessaging.trim(),
    ctas: parseCsv(model.ctasCsv),
    assetTier: model.assetTier,
    requiredFormats: parseCsv(model.requiredFormatsCsv),
    brandAssets: { cantoRef: model.brandAssetsCantoRef.trim() },
    deadlines: model.deadlines.trim(),
  },
  sourceType: model.sourceType.trim() || "trello",
  sourceRef: model.sourceRef.trim() || "trello-card-123",
});

const toSignalsPayload = (models: CampaignSignalModel[]): Array<{ type: string; key: string; value: string }> =>
  models
    .filter((item) => item.key.trim().length > 0 && item.value.trim().length > 0)
    .map((item) => ({
      type: item.type,
      key: item.key.trim(),
      value: item.value.trim(),
    }));

const parseCsv = (value: string): string[] =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

const toSettingsConfig = (model: CampaignSettingsModel): Record<string, unknown> => ({
  triggerPolicy: {
    acceptedSignals: signals.filter((signal) => model.acceptedSignals[signal]),
    approvalIndicators: parseCsv(model.approvalIndicatorsCsv),
    rejectionIndicators: parseCsv(model.rejectionIndicatorsCsv),
    validationMode: "ai_validated",
    onConflict: "pause_and_request_clarification",
  },
  tierDefaults: Object.fromEntries(tiers.map((tier) => [tier, parseCsv(model.tierDefaultsCsv[tier])])),
  qa: {
    sampleRateByTier: model.qaSampleRateByTier,
  },
  amends: {
    maxRoundsByTier: model.maxAmendRoundsByTier,
    manualTriggerEnabled: model.manualTriggerEnabled,
  },
  escalation: {
    targetMode: model.escalationTargetMode,
  },
  distribution: {
    cantoFolderPattern: model.cantoFolderPattern.trim() || "/Campaigns/{{campaignName}}",
  },
});

const toSettingsModel = (config: Record<string, unknown>): CampaignSettingsModel => {
  const triggerPolicy = (config.triggerPolicy ?? {}) as Record<string, unknown>;
  const acceptedSignalsRaw = Array.isArray(triggerPolicy.acceptedSignals) ? triggerPolicy.acceptedSignals : [];
  const acceptedSignalSet = new Set(acceptedSignalsRaw.map((value) => String(value)));
  const tierDefaults = (config.tierDefaults ?? {}) as Record<string, unknown>;
  const qa = (config.qa ?? {}) as Record<string, unknown>;
  const sampleRateByTier = (qa.sampleRateByTier ?? {}) as Record<string, unknown>;
  const amends = (config.amends ?? {}) as Record<string, unknown>;
  const maxRoundsByTier = (amends.maxRoundsByTier ?? {}) as Record<string, unknown>;
  const escalation = (config.escalation ?? {}) as Record<string, unknown>;
  const distribution = (config.distribution ?? {}) as Record<string, unknown>;

  const next: CampaignSettingsModel = {
    ...defaultSettingsModel,
    acceptedSignals: {
      label: acceptedSignalSet.has("label"),
      checklist: acceptedSignalSet.has("checklist"),
      custom_field: acceptedSignalSet.has("custom_field"),
      comment_command: acceptedSignalSet.has("comment_command"),
    },
    approvalIndicatorsCsv: Array.isArray(triggerPolicy.approvalIndicators)
      ? triggerPolicy.approvalIndicators.map((value) => String(value)).join(", ")
      : defaultSettingsModel.approvalIndicatorsCsv,
    rejectionIndicatorsCsv: Array.isArray(triggerPolicy.rejectionIndicators)
      ? triggerPolicy.rejectionIndicators.map((value) => String(value)).join(", ")
      : defaultSettingsModel.rejectionIndicatorsCsv,
    tierDefaultsCsv: { ...defaultSettingsModel.tierDefaultsCsv },
    qaSampleRateByTier: { ...defaultSettingsModel.qaSampleRateByTier },
    maxAmendRoundsByTier: { ...defaultSettingsModel.maxAmendRoundsByTier },
    manualTriggerEnabled:
      typeof amends.manualTriggerEnabled === "boolean"
        ? amends.manualTriggerEnabled
        : defaultSettingsModel.manualTriggerEnabled,
    escalationTargetMode:
      escalation.targetMode === "user_or_role_tag" ? "user_or_role_tag" : defaultSettingsModel.escalationTargetMode,
    cantoFolderPattern:
      typeof distribution.cantoFolderPattern === "string"
        ? distribution.cantoFolderPattern
        : defaultSettingsModel.cantoFolderPattern,
  };

  for (const tier of tiers) {
    const defaults = Array.isArray(tierDefaults[tier]) ? (tierDefaults[tier] as unknown[]).map((value) => String(value)) : [];
    if (defaults.length > 0) {
      next.tierDefaultsCsv[tier] = defaults.join(", ");
    }
    const sampleRate = Number(sampleRateByTier[tier]);
    if (Number.isFinite(sampleRate)) {
      next.qaSampleRateByTier[tier] = sampleRate;
    }
    const maxRounds = Number(maxRoundsByTier[tier]);
    if (Number.isFinite(maxRounds)) {
      next.maxAmendRoundsByTier[tier] = Math.max(1, Math.floor(maxRounds));
    }
  }

  return next;
};

export const CampaignPipelinesPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = useMemo(() => resolveSection(location.pathname), [location.pathname]);
  const preferredProfileIdFromUrl = useMemo(
    () => new URLSearchParams(location.search).get("profileId")?.trim() ?? "",
    [location.search],
  );

  const canList = useCan({ resource: "campaign", action: "list" });
  const canCreate = useCan({ resource: "campaign", action: "create" });
  const canUpdate = useCan({ resource: "campaign", action: "update" });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [profiles, setProfiles] = useState<CampaignProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("arc_default");
  const [briefEditorMode, setBriefEditorMode] = useState<CampaignBriefEditorMode>("cards");
  const [briefModel, setBriefModel] = useState<CampaignBriefModel>(defaultBriefModel);

  const [briefPayloadInput, setBriefPayloadInput] = useState<string>(
    JSON.stringify(
      {
        brief: {
          campaignName: "Spring Launch",
          campaignObjective: "Drive event awareness",
          dates: "single",
          targetAudience: "Commuters",
          locations: ["London"],
          keyMessaging: "Book now",
          ctas: ["Book today"],
          assetTier: "silver",
          requiredFormats: ["a4_poster", "facebook_1200x628"],
          brandAssets: { cantoRef: "canto://arc/spring-launch" },
          deadlines: "2026-04-05",
        },
        sourceType: "trello",
        sourceRef: "trello-card-123",
      },
      null,
      2,
    ),
  );
  const [validatedBrief, setValidatedBrief] = useState<CampaignBriefResponse | null>(null);
  const [signalEditorMode, setSignalEditorMode] = useState<CampaignSignalEditorMode>("cards");
  const [signalModels, setSignalModels] = useState<CampaignSignalModel[]>(defaultSignalModels);

  const [signalInput, setSignalInput] = useState<string>(
    JSON.stringify(
      [{ type: "label", key: "status", value: "approved" }],
      null,
      2,
    ),
  );
  const [signalResult, setSignalResult] = useState<CampaignSignalResponse | null>(null);
  const [conceptGenerateResult, setConceptGenerateResult] = useState<CampaignConceptGenerateResponse | null>(null);
  const [conceptDetail, setConceptDetail] = useState<CampaignConceptDetailResponse | null>(null);
  const [conceptFeedbackResult, setConceptFeedbackResult] = useState<CampaignConceptFeedbackResponse | null>(null);
  const [conceptFeedbackNotes, setConceptFeedbackNotes] = useState("Approved concept.");

  const [settingsInput, setSettingsInput] = useState("{}");
  const [settingsEditorMode, setSettingsEditorMode] = useState<CampaignSettingsEditorMode>("cards");
  const [settingsModel, setSettingsModel] = useState<CampaignSettingsModel>(defaultSettingsModel);
  const [settingsSnapshot, setSettingsSnapshot] = useState<CampaignSettings | null>(null);
  const [productionPayloadInput, setProductionPayloadInput] = useState<string>(
    JSON.stringify(
      {
        masterAsset: "canto://arc/spring-launch/master-a4.indd",
        targets: [
          { formatKey: "a4_poster", outputExt: "pdf" },
          { formatKey: "facebook_1200x628", outputExt: "jpg" },
        ],
      },
      null,
      2,
    ),
  );
  const [productionEditorMode, setProductionEditorMode] = useState<CampaignProductionEditorMode>("cards");
  const [productionModel, setProductionModel] = useState<CampaignProductionModel>(defaultProductionModel);
  const [productionDispatch, setProductionDispatch] = useState<CampaignProductionDispatchResponse | null>(null);
  const [productionJob, setProductionJob] = useState<CampaignProductionJobResponse | null>(null);
  const [qaReview, setQaReview] = useState<CampaignQaReviewResponse | null>(null);
  const [qaDecision, setQaDecision] = useState<CampaignQaDecisionResponse | null>(null);
  const [qaNotes, setQaNotes] = useState("Looks good.");
  const [distributionPublish, setDistributionPublish] = useState<CampaignDistributionResponse | null>(null);
  const [distributionDetail, setDistributionDetail] = useState<CampaignDistributionDetailResponse | null>(null);
  const [dashboardSummary, setDashboardSummary] = useState<CampaignDashboardSummary | null>(null);
  const [systemHealth, setSystemHealth] = useState<CampaignSystemHealth | null>(null);
  const [connectorTestResult, setConnectorTestResult] = useState<Record<string, unknown> | null>(null);
  const [trelloPreviewInput, setTrelloPreviewInput] = useState<string>(
    JSON.stringify(
      {
        id: "trello-preview-event-1",
        action: {
          id: "trello-action-1",
          data: {
            board: { id: "board-preview" },
            card: { id: "card-preview", name: "Preview Campaign", due: "2026-06-15" },
          },
        },
        brief: {
          campaignName: "Preview Campaign",
          campaignObjective: "Validate ingest mapping",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/preview" },
          deadlines: "2026-06-15",
        },
      },
      null,
      2,
    ),
  );
  const [trelloPreviewResult, setTrelloPreviewResult] = useState<Record<string, unknown> | null>(null);
  const [trelloUpdates, setTrelloUpdates] = useState<CampaignTrelloUpdate[]>([]);
  const [trelloSyncResult, setTrelloSyncResult] = useState<CampaignTrelloSyncResponse | null>(null);
  const [automationPlan, setAutomationPlan] = useState<CampaignAutomationPlanResponse | null>(null);
  const [automationRun, setAutomationRun] = useState<CampaignAutomationRunResponse | null>(null);
  const [automationRuns, setAutomationRuns] = useState<CampaignAutomationRunHistoryItem[]>([]);
  const [workerConfig, setWorkerConfig] = useState<CampaignWorkerConfig | null>(null);
  const [workerRunDueResult, setWorkerRunDueResult] = useState<CampaignWorkerRunDueResponse | null>(null);
  const [timelineView, setTimelineView] = useState<CampaignTimelineView>("json");
  const [campaignCapability, setCampaignCapability] = useState<PluginCapabilityDescriptor | null>(null);
  const [workerEditorMode, setWorkerEditorMode] = useState<CampaignWorkerEditorMode>("cards");
  const [workerConfigModel, setWorkerConfigModel] = useState<CampaignWorkerConfigModel>(defaultWorkerConfigModel);
  const [workerConfigInput, setWorkerConfigInput] = useState<string>(
    JSON.stringify(
      {
        enabled: false,
        intervalMs: 60000,
        autoConceptApprove: true,
        autoQaApprove: false,
      },
      null,
      2,
    ),
  );
  const actionValidateBrief = campaignCapability?.actions.find((item) => item.key === "briefs.validate") ?? null;
  const actionAutomationRun = campaignCapability?.actions.find((item) => item.key === "automation.run") ?? null;
  const actionProductionDispatch = campaignCapability?.actions.find((item) => item.key === "production.dispatch") ?? null;
  const triggerTrelloWebhook = campaignCapability?.triggers.find((item) => item.key === "trello.webhook") ?? null;
  const triggerTrelloPoll = campaignCapability?.triggers.find((item) => item.key === "trello.poll") ?? null;

  const loadOverview = async () => {
    if (!canList.data?.can) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/profiles`);
      if (!response.ok) {
        throw new Error(`Failed to load profiles (${response.status})`);
      }
      const json = (await response.json()) as { data?: CampaignProfile[] };
      setProfiles(json.data ?? []);
      if (json.data && json.data.length > 0) {
        if (preferredProfileIdFromUrl && json.data.some((item) => item.id === preferredProfileIdFromUrl)) {
          setSelectedProfileId(preferredProfileIdFromUrl);
        } else if (!json.data.some((item) => item.id === selectedProfileId)) {
          setSelectedProfileId(json.data[0].id);
        }
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load campaign profiles");
    } finally {
      setLoading(false);
    }
  };

  const loadSettings = async () => {
    if (!canList.data?.can) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/campaign-pipelines/settings?profileId=${encodeURIComponent(selectedProfileId)}`,
      );
      if (!response.ok) {
        throw new Error(`Failed to load settings (${response.status})`);
      }
      const json = (await response.json()) as { data?: CampaignSettings };
      if (json.data) {
        setSettingsSnapshot(json.data);
        setSettingsInput(JSON.stringify(json.data.config, null, 2));
        setSettingsModel(toSettingsModel(json.data.config));
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [canList.data?.can, preferredProfileIdFromUrl]);

  useEffect(() => {
    const loadCapability = async () => {
      const response = await apiFetch(`${API_URL}/plugin/capabilities/campaign-pipelines`);
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as { data?: PluginCapabilityDescriptor };
      setCampaignCapability(json.data ?? null);
    };
    void loadCapability();
  }, []);

  useEffect(() => {
    if (activeSection === "settings") {
      void loadSettings();
    }
  }, [activeSection, selectedProfileId, canList.data?.can]);

  const runBriefValidation = async () => {
    if (!canCreate.data?.can) {
      return;
    }
    const parsed =
      briefEditorMode === "cards"
        ? ({ value: toBriefPayload(briefModel), error: null } as const)
        : parseJsonInput(briefPayloadInput);
    if (parsed.error) {
      setError(`Brief payload JSON error: ${parsed.error}`);
      return;
    }
    if (briefEditorMode === "cards") {
      setBriefPayloadInput(JSON.stringify(parsed.value, null, 2));
    }
    setError("");
    setSuccess("");
    setSignalResult(null);
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profileId: selectedProfileId,
        payload: parsed.value,
      }),
    });
    const json = (await response.json()) as { ok: boolean; data?: CampaignBriefResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Validation failed (${response.status})`);
      return;
    }
    setValidatedBrief(json.data);
    setSuccess(`Brief validated with status '${json.data.status}' (${json.data.nextStage}).`);
  };

  const runSignalEvaluation = async () => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    const parsed =
      signalEditorMode === "cards"
        ? ({ value: toSignalsPayload(signalModels), error: null } as const)
        : parseJsonInput(signalInput);
    if (parsed.error) {
      setError(`Signal JSON error: ${parsed.error}`);
      return;
    }
    if (signalEditorMode === "cards") {
      setSignalInput(JSON.stringify(parsed.value, null, 2));
    }
    if (!Array.isArray(parsed.value)) {
      setError("Signals payload must be a JSON array");
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/signals/evaluate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signals: parsed.value,
        }),
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignSignalResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Signal evaluation failed (${response.status})`);
      return;
    }
    setSignalResult(json.data);
    setSuccess(`Signal decision: '${json.data.decision}' (${json.data.nextStage}).`);
  };

  const generateConcept = async () => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/concept/generate`,
      {
        method: "POST",
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignConceptGenerateResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Concept generation failed (${response.status})`);
      return;
    }
    setConceptGenerateResult(json.data);
    setConceptFeedbackResult(null);
    setSuccess(`Concept '${json.data.conceptId}' generated (${json.data.conceptMode}, round ${json.data.amendRound}/${json.data.maxAmendRounds}).`);
  };

  const loadConcept = async () => {
    if (!canList.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/concept`,
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignConceptDetailResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load concept failed (${response.status})`);
      return;
    }
    setConceptDetail(json.data);
  };

  const submitConceptFeedback = async (decision: "approve" | "amend") => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/concept/feedback`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          notes: conceptFeedbackNotes,
        }),
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignConceptFeedbackResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Concept feedback failed (${response.status})`);
      return;
    }
    setConceptFeedbackResult(json.data);
    setSuccess(`Concept feedback '${json.data.status}' applied (${json.data.nextStage}).`);
    await loadConcept();
  };

  const dispatchProduction = async () => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    const parsed =
      productionEditorMode === "cards" ? toProductionPayload(productionModel) : parseJsonInput(productionPayloadInput);
    if (parsed.error) {
      setError(`Production JSON error: ${parsed.error}`);
      return;
    }
    if (productionEditorMode === "cards") {
      setProductionPayloadInput(JSON.stringify(parsed.value, null, 2));
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/production/dispatch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: parsed.value,
        }),
      },
    );
    const json = (await response.json()) as {
      ok: boolean;
      data?: CampaignProductionDispatchResponse;
      message?: string;
      errors?: string[];
    };
    if (!response.ok || !json.ok || !json.data) {
      const details = json.errors?.join(", ");
      setError(details ? `Dispatch failed: ${details}` : json.message ?? `Dispatch failed (${response.status})`);
      return;
    }
    setProductionDispatch(json.data);
    setSuccess(`Production dispatched with job '${json.data.jobId}'.`);
  };

  const executeProduction = async () => {
    if (!canUpdate.data?.can || !productionDispatch) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/production/jobs/${encodeURIComponent(productionDispatch.jobId)}/execute`,
      {
        method: "POST",
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignProductionJobResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Execute failed (${response.status})`);
      return;
    }
    setProductionJob(json.data);
    setSuccess(`Production job '${json.data.id}' completed with status '${json.data.status}'.`);
  };

  const createQaReview = async () => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/qa/review/create`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productionJobId: productionDispatch?.jobId,
        }),
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignQaReviewResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Create QA review failed (${response.status})`);
      return;
    }
    setQaReview(json.data);
    setQaDecision(null);
    setSuccess(`QA review '${json.data.reviewId}' created (round ${json.data.amendRound}/${json.data.maxAmendRounds}).`);
  };

  const submitQaDecision = async (decision: "approve" | "rework") => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/qa/review/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          notes: qaNotes,
        }),
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignQaDecisionResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `QA decision failed (${response.status})`);
      return;
    }
    setQaDecision(json.data);
    setSuccess(`QA decision '${json.data.status}' applied (${json.data.nextStage}).`);
  };

  const publishDistribution = async () => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/distribution/publish`,
      {
        method: "POST",
      },
    );
    const json = (await response.json()) as {
      ok: boolean;
      data?: CampaignDistributionResponse;
      message?: string;
    };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Distribution publish failed (${response.status})`);
      return;
    }
    setDistributionPublish(json.data);
    setSuccess(`Distribution published to ${json.data.provider} at '${json.data.folderPath}'.`);
  };

  const loadDistribution = async () => {
    if (!canList.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/distribution`,
    );
    const json = (await response.json()) as {
      ok: boolean;
      data?: CampaignDistributionDetailResponse;
      message?: string;
    };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load distribution failed (${response.status})`);
      return;
    }
    setDistributionDetail(json.data);
  };

  const loadDashboardSummary = async () => {
    if (!canList.data?.can) {
      return;
    }
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/dashboard/summary`);
    const json = (await response.json()) as { ok: boolean; data?: CampaignDashboardSummary; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load summary failed (${response.status})`);
      return;
    }
    setDashboardSummary(json.data);
  };

  const loadSystemHealth = async () => {
    if (!canList.data?.can) {
      return;
    }
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/health`);
    const json = (await response.json()) as { ok: boolean; data?: CampaignSystemHealth; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load health failed (${response.status})`);
      return;
    }
    setSystemHealth(json.data);
  };

  const testConnector = async (provider: "trello" | "canto" | "indesign" | "rag") => {
    if (!canUpdate.data?.can) {
      return;
    }
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/connectors/${encodeURIComponent(provider)}/test`, {
      method: "POST",
    });
    const json = (await response.json()) as { ok: boolean; data?: Record<string, unknown>; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Connector test failed (${response.status})`);
      return;
    }
    setConnectorTestResult(json.data);
  };

  const previewTrelloPayload = async () => {
    if (!canUpdate.data?.can) {
      return;
    }
    const parsed = parseJsonInput(trelloPreviewInput);
    if (parsed.error) {
      setError(`Trello preview JSON error: ${parsed.error}`);
      return;
    }
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/connectors/trello/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trelloEvent: parsed.value,
      }),
    });
    const json = (await response.json()) as { ok: boolean; data?: { preview: Record<string, unknown> }; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Trello preview failed (${response.status})`);
      return;
    }
    setTrelloPreviewResult(json.data.preview);
  };

  const loadTrelloUpdates = async () => {
    if (!canList.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/trello/updates`,
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignTrelloUpdate[]; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load Trello updates failed (${response.status})`);
      return;
    }
    setTrelloUpdates(json.data);
  };

  const syncTrelloUpdates = async () => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/trello/sync`,
      {
        method: "POST",
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignTrelloSyncResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Sync Trello updates failed (${response.status})`);
      return;
    }
    setTrelloSyncResult(json.data);
    setSuccess(`Synced ${json.data.syncedCount} Trello update(s).`);
    await loadTrelloUpdates();
  };

  const loadAutomationPlan = async () => {
    if (!canList.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(validatedBrief.id)}/plan?autoConceptApprove=true&autoQaApprove=false`,
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignAutomationPlanResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load automation plan failed (${response.status})`);
      return;
    }
    setAutomationPlan(json.data);
  };

  const runAutomation = async () => {
    if (!canUpdate.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(validatedBrief.id)}/run`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoConceptApprove: true,
          autoQaApprove: true,
        }),
      },
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignAutomationRunResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Automation run failed (${response.status})`);
      return;
    }
    setAutomationRun(json.data);
    setSuccess(`Automation run finished. status='${json.data.finalStatus}' pause='${json.data.pauseReason ?? "none"}'.`);
    await loadAutomationRuns();
  };

  const loadAutomationRuns = async () => {
    if (!canList.data?.can || !validatedBrief) {
      return;
    }
    setError("");
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(validatedBrief.id)}/runs?limit=20`,
    );
    const json = (await response.json()) as { ok: boolean; data?: CampaignAutomationRunHistoryItem[]; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load automation runs failed (${response.status})`);
      return;
    }
    setAutomationRuns(json.data);
    if (json.data.length > 0 && timelineView === "json") {
      setTimelineView("cards");
    }
  };

  const loadWorkerConfig = async () => {
    if (!canList.data?.can) {
      return;
    }
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/automation/worker/config`);
    const json = (await response.json()) as { ok: boolean; data?: CampaignWorkerConfig; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Load worker config failed (${response.status})`);
      return;
    }
    setWorkerConfig(json.data);
    setWorkerConfigInput(
      JSON.stringify(
        {
          enabled: json.data.enabled,
          intervalMs: json.data.intervalMs,
          profileId: json.data.profileId,
          autoConceptApprove: json.data.autoConceptApprove,
          autoQaApprove: json.data.autoQaApprove,
        },
        null,
        2,
      ),
    );
    setWorkerConfigModel({
      enabled: json.data.enabled,
      intervalMs: json.data.intervalMs,
      profileId: json.data.profileId,
      autoConceptApprove: json.data.autoConceptApprove,
      autoQaApprove: json.data.autoQaApprove,
    });
  };

  const saveWorkerConfig = async () => {
    if (!canUpdate.data?.can) {
      return;
    }
    const parsed =
      workerEditorMode === "cards"
        ? ({
            value: {
              enabled: workerConfigModel.enabled,
              intervalMs: Math.max(5000, Math.floor(workerConfigModel.intervalMs)),
              profileId: workerConfigModel.profileId.trim() || "arc_default",
              autoConceptApprove: workerConfigModel.autoConceptApprove,
              autoQaApprove: workerConfigModel.autoQaApprove,
            },
            error: null,
          } as const)
        : parseJsonInput(workerConfigInput);
    if (parsed.error) {
      setError(`Worker config JSON error: ${parsed.error}`);
      return;
    }
    if (workerEditorMode === "cards") {
      setWorkerConfigInput(JSON.stringify(parsed.value, null, 2));
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/automation/worker/config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.value),
    });
    const json = (await response.json()) as { ok: boolean; data?: CampaignWorkerConfig; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Save worker config failed (${response.status})`);
      return;
    }
    setWorkerConfig(json.data);
    setWorkerConfigModel({
      enabled: json.data.enabled,
      intervalMs: json.data.intervalMs,
      profileId: json.data.profileId,
      autoConceptApprove: json.data.autoConceptApprove,
      autoQaApprove: json.data.autoQaApprove,
    });
    setSuccess("Worker config saved.");
  };

  const runWorkerDue = async (force: boolean) => {
    if (!canUpdate.data?.can) {
      return;
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/automation/worker/run-due`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force }),
    });
    const json = (await response.json()) as { ok: boolean; data?: CampaignWorkerRunDueResponse; message?: string };
    if (!response.ok || !json.ok || !json.data) {
      setError(json.message ?? `Worker run-due failed (${response.status})`);
      return;
    }
    setWorkerRunDueResult(json.data);
    setSuccess(
      json.data.executed
        ? `Worker tick ran (${json.data.run?.scannedCount ?? 0} briefs scanned).`
        : `Worker did not run (${json.data.reason}).`,
    );
    await loadWorkerConfig();
    if (validatedBrief) {
      await loadAutomationRuns();
    }
  };

  const validateSettings = async () => {
    if (!canUpdate.data?.can) {
      return;
    }
    const parsed =
      settingsEditorMode === "cards"
        ? ({ value: toSettingsConfig(settingsModel), error: null } as const)
        : parseJsonInput(settingsInput);
    if (parsed.error) {
      setError(`Settings JSON error: ${parsed.error}`);
      return;
    }
    if (settingsEditorMode === "cards") {
      setSettingsInput(JSON.stringify(parsed.value, null, 2));
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/settings/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profileId: selectedProfileId,
        config: parsed.value,
      }),
    });
    const json = (await response.json()) as { ok?: boolean; error?: string; errors?: string[] };
    if (!response.ok) {
      const details = json.errors?.join(", ");
      setError(details ? `Settings invalid: ${details}` : `Settings validation failed (${response.status})`);
      return;
    }
    setSuccess("Settings config is valid.");
  };

  const saveSettings = async () => {
    if (!canUpdate.data?.can) {
      return;
    }
    const parsed =
      settingsEditorMode === "cards"
        ? ({ value: toSettingsConfig(settingsModel), error: null } as const)
        : parseJsonInput(settingsInput);
    if (parsed.error) {
      setError(`Settings JSON error: ${parsed.error}`);
      return;
    }
    if (settingsEditorMode === "cards") {
      setSettingsInput(JSON.stringify(parsed.value, null, 2));
    }
    setError("");
    setSuccess("");
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profileId: selectedProfileId,
        config: parsed.value,
      }),
    });
    const json = (await response.json()) as {
      ok?: boolean;
      data?: CampaignSettings;
      errors?: string[];
      message?: string;
    };
    if (!response.ok || !json.ok || !json.data) {
      const details = json.errors?.join(", ");
      setError(details ? `Failed to save settings: ${details}` : json.message ?? `Save failed (${response.status})`);
      return;
    }
    setSettingsSnapshot(json.data);
    setSettingsInput(JSON.stringify(json.data.config, null, 2));
    setSettingsModel(toSettingsModel(json.data.config));
    setSuccess("Settings saved.");
  };

  return (
    <div className="space-y-6" data-testid="campaign-page-root">
      <SectionHeader
        title="Campaign Pipelines"
        subtitle="Low-code control plane for Stage A-F campaign pipeline configuration, validation, and progression."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
        <SurfaceCard className="space-y-2 self-start">
          <button
            type="button"
            data-testid="campaign-nav-overview"
            className={sectionClass(activeSection === "overview")}
            onClick={() => navigate("/plugins/campaign-pipelines")}
          >
            Overview
          </button>
          <button
            type="button"
            data-testid="campaign-nav-settings"
            className={sectionClass(activeSection === "settings")}
            onClick={() => navigate("/plugins/campaign-pipelines/settings")}
          >
            Settings
          </button>
          <button
            type="button"
            data-testid="campaign-nav-info"
            className={sectionClass(activeSection === "info")}
            onClick={() => navigate("/plugins/campaign-pipelines/info")}
          >
            Workflow
          </button>
        </SurfaceCard>

        <div className="space-y-4">
          {error ? (
            <SurfaceCard>
              <p className="text-sm text-rose-500" data-testid="campaign-error">
                {error}
              </p>
            </SurfaceCard>
          ) : null}
          {success ? (
            <SurfaceCard>
              <p className="text-sm text-emerald-600 dark:text-emerald-400" data-testid="campaign-success">
                {success}
              </p>
            </SurfaceCard>
          ) : null}

          {activeSection === "overview" ? (
            <>
              <SurfaceCard>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm font-medium text-ink-700 dark:text-slate-200" htmlFor="campaign-profile-select">
                    Profile
                  </label>
                  <select
                    id="campaign-profile-select"
                    data-testid="campaign-profile-select"
                    value={selectedProfileId}
                    disabled={!canList.data?.can}
                    onChange={(event) => setSelectedProfileId(event.target.value)}
                    className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    {profiles.map((profile) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.name} ({profile.status})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-testid="campaign-refresh-profiles"
                    onClick={() => void loadOverview()}
                    disabled={loading || !canList.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {loading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Connector Test Bench</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Test connector readiness independently and preview Trello payload mapping before ingestion.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-connector-test-trello"
                    onClick={() => void testConnector("trello")}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Test Trello
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-connector-test-canto"
                    onClick={() => void testConnector("canto")}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Test Canto
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-connector-test-indesign"
                    onClick={() => void testConnector("indesign")}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Test InDesign
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-connector-test-rag"
                    onClick={() => void testConnector("rag")}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Test RAG
                  </button>
                </div>
                <textarea
                  data-testid="campaign-trello-preview-json"
                  value={trelloPreviewInput}
                  onChange={(event) => setTrelloPreviewInput(event.target.value)}
                  className="mt-3 h-40 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="mt-3">
                  <button
                    type="button"
                    data-testid="campaign-trello-preview-run"
                    onClick={() => void previewTrelloPayload()}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Preview Trello Mapping
                  </button>
                </div>
                {connectorTestResult ? (
                  <pre
                    data-testid="campaign-connector-test-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(connectorTestResult, null, 2)}
                  </pre>
                ) : null}
                {trelloPreviewResult ? (
                  <pre
                    data-testid="campaign-trello-preview-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(trelloPreviewResult, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stage A: Brief Validation</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Submit Trello-shaped payload JSON to validate completeness, infer tier defaults, and produce next-stage decision.
                </p>
                {actionValidateBrief || triggerTrelloWebhook || triggerTrelloPoll ? (
                  <div
                    data-testid="campaign-stage-a-schema-hint"
                    className="mt-2 rounded-md border border-surface-300 bg-slate-50 p-2 text-[11px] text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {actionValidateBrief ? (
                      <p>
                        action schema: {actionValidateBrief.inputSchema.schema} {"->"} {actionValidateBrief.outputSchema.schema}
                      </p>
                    ) : null}
                    {triggerTrelloWebhook ? <p>trigger schema (webhook): {triggerTrelloWebhook.inputSchema.schema}</p> : null}
                    {triggerTrelloPoll ? <p>trigger schema (poll): {triggerTrelloPoll.inputSchema.schema}</p> : null}
                  </div>
                ) : null}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="campaign-brief-mode-cards"
                    onClick={() => setBriefEditorMode("cards")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      briefEditorMode === "cards"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-brief-mode-json"
                    onClick={() => setBriefEditorMode("json")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      briefEditorMode === "json"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    JSON
                  </button>
                </div>
                {briefEditorMode === "cards" ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="campaign-brief-cards">
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Campaign name
                      <input
                        data-testid="campaign-brief-campaign-name"
                        value={briefModel.campaignName}
                        onChange={(event) => setBriefModel((prev) => ({ ...prev, campaignName: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Objective
                      <input
                        value={briefModel.campaignObjective}
                        onChange={(event) => setBriefModel((prev) => ({ ...prev, campaignObjective: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Tier
                      <select
                        value={briefModel.assetTier}
                        onChange={(event) =>
                          setBriefModel((prev) => ({ ...prev, assetTier: event.target.value as CampaignTier }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        {tiers.map((tier) => (
                          <option key={tier} value={tier}>{tier}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Dates mode
                      <select
                        value={briefModel.dates}
                        onChange={(event) =>
                          setBriefModel((prev) => ({
                            ...prev,
                            dates: event.target.value as CampaignBriefModel["dates"],
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="single">single</option>
                        <option value="multi_date">multi_date</option>
                        <option value="range">range</option>
                        <option value="ongoing">ongoing</option>
                      </select>
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Target audience
                      <input
                        value={briefModel.targetAudience}
                        onChange={(event) => setBriefModel((prev) => ({ ...prev, targetAudience: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Locations (CSV)
                      <input
                        value={briefModel.locationsCsv}
                        onChange={(event) => setBriefModel((prev) => ({ ...prev, locationsCsv: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300 md:col-span-2">
                      Key messaging
                      <input
                        value={briefModel.keyMessaging}
                        onChange={(event) => setBriefModel((prev) => ({ ...prev, keyMessaging: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      CTAs (CSV)
                      <input
                        value={briefModel.ctasCsv}
                        onChange={(event) => setBriefModel((prev) => ({ ...prev, ctasCsv: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Required formats (CSV)
                      <input
                        value={briefModel.requiredFormatsCsv}
                        onChange={(event) =>
                          setBriefModel((prev) => ({ ...prev, requiredFormatsCsv: event.target.value }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Brand asset ref
                      <input
                        value={briefModel.brandAssetsCantoRef}
                        onChange={(event) =>
                          setBriefModel((prev) => ({ ...prev, brandAssetsCantoRef: event.target.value }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Deadline
                      <input
                        value={briefModel.deadlines}
                        onChange={(event) => setBriefModel((prev) => ({ ...prev, deadlines: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                  </div>
                ) : (
                  <textarea
                    data-testid="campaign-brief-json"
                    value={briefPayloadInput}
                    onChange={(event) => setBriefPayloadInput(event.target.value)}
                    className="mt-3 h-64 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
                <div className="mt-3">
                  <button
                    type="button"
                    data-testid="campaign-validate-brief"
                    onClick={() => void runBriefValidation()}
                    disabled={!canCreate.data?.can}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Validate Brief
                  </button>
                </div>
              </SurfaceCard>

              {validatedBrief ? (
                <SurfaceCard>
                  <h3 className="text-base font-semibold text-ink-900 dark:text-white">Validation Result</h3>
                  <pre
                    data-testid="campaign-validation-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(validatedBrief, null, 2)}
                  </pre>
                </SurfaceCard>
              ) : null}

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stage B Gate: Signal Evaluation</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Evaluate approval/rejection signals to return deterministic decision (`proceed`, `pause`, or `ignore`).
                </p>
                {actionAutomationRun ? (
                  <div
                    data-testid="campaign-stage-b-schema-hint"
                    className="mt-2 rounded-md border border-surface-300 bg-slate-50 p-2 text-[11px] text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <p>action schema: {actionAutomationRun.inputSchema.schema} {"->"} {actionAutomationRun.outputSchema.schema}</p>
                  </div>
                ) : null}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="campaign-signals-mode-cards"
                    onClick={() => setSignalEditorMode("cards")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      signalEditorMode === "cards"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-signals-mode-json"
                    onClick={() => setSignalEditorMode("json")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      signalEditorMode === "json"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    JSON
                  </button>
                </div>
                {signalEditorMode === "cards" ? (
                  <div className="mt-3 space-y-2" data-testid="campaign-signals-cards">
                    {signalModels.map((signal, index) => (
                      <div key={`signal-${index}`} className="grid grid-cols-1 gap-2 rounded-md border border-surface-300 p-2 md:grid-cols-4 dark:border-slate-700">
                        <select
                          value={signal.type}
                          onChange={(event) =>
                            setSignalModels((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, type: event.target.value as CampaignSignalType }
                                  : item,
                              ),
                            )
                          }
                          className="rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {signals.map((signalType) => (
                            <option key={signalType} value={signalType}>{signalType}</option>
                          ))}
                        </select>
                        <input
                          value={signal.key}
                          onChange={(event) =>
                            setSignalModels((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, key: event.target.value } : item,
                              ),
                            )
                          }
                          className="rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          placeholder="key"
                        />
                        <input
                          value={signal.value}
                          onChange={(event) =>
                            setSignalModels((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, value: event.target.value } : item,
                              ),
                            )
                          }
                          className="rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          placeholder="value"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSignalModels((prev) =>
                              prev.length <= 1 ? prev : prev.filter((_, itemIndex) => itemIndex !== index),
                            )
                          }
                          className="rounded-md border border-rose-300 px-2 py-1.5 text-xs text-rose-700 dark:border-rose-800 dark:text-rose-300"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      data-testid="campaign-signals-add-row"
                      onClick={() =>
                        setSignalModels((prev) => [...prev, { type: "label", key: "status", value: "approved" }])
                      }
                      className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      Add Signal
                    </button>
                  </div>
                ) : (
                  <textarea
                    data-testid="campaign-signals-json"
                    value={signalInput}
                    onChange={(event) => setSignalInput(event.target.value)}
                    className="mt-3 h-40 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
                <div className="mt-3">
                  <button
                    type="button"
                    data-testid="campaign-evaluate-signals"
                    onClick={() => void runSignalEvaluation()}
                    disabled={!canUpdate.data?.can || !validatedBrief}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Evaluate Signals
                  </button>
                </div>
                {signalResult ? (
                  <pre
                    data-testid="campaign-signal-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(signalResult, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stage B: Concept Generation and Feedback</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Generate concept draft from brief tier mode, then approve or request amends with configurable escalation thresholds.
                </p>
                <textarea
                  data-testid="campaign-concept-notes"
                  value={conceptFeedbackNotes}
                  onChange={(event) => setConceptFeedbackNotes(event.target.value)}
                  className="mt-3 h-24 w-full rounded-md border border-ink-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-concept-generate"
                    onClick={() => void generateConcept()}
                    disabled={!canUpdate.data?.can || !validatedBrief}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Generate Concept
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-concept-load"
                    onClick={() => void loadConcept()}
                    disabled={!canList.data?.can || !validatedBrief}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Concept
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-concept-approve"
                    onClick={() => void submitConceptFeedback("approve")}
                    disabled={!canUpdate.data?.can || !conceptDetail || conceptDetail.status !== "draft"}
                    className="rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Approve Concept
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-concept-amend"
                    onClick={() => void submitConceptFeedback("amend")}
                    disabled={!canUpdate.data?.can || !conceptDetail || conceptDetail.status !== "draft"}
                    className="rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Request Amend
                  </button>
                </div>
                {conceptGenerateResult ? (
                  <pre
                    data-testid="campaign-concept-generate-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(conceptGenerateResult, null, 2)}
                  </pre>
                ) : null}
                {conceptDetail ? (
                  <pre
                    data-testid="campaign-concept-detail-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(conceptDetail, null, 2)}
                  </pre>
                ) : null}
                {conceptFeedbackResult ? (
                  <pre
                    data-testid="campaign-concept-feedback-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(conceptFeedbackResult, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stage C: InDesign Dispatch (Desktop Bridge Stub)</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Submit production contract (`masterAsset`, `targets`, optional `rules` and `campaignContext`) and run desktop bridge execution.
                </p>
                {actionProductionDispatch ? (
                  <div
                    data-testid="campaign-stage-c-schema-hint"
                    className="mt-2 rounded-md border border-surface-300 bg-slate-50 p-2 text-[11px] text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <p>
                      action schema: {actionProductionDispatch.inputSchema.schema} {"->"} {actionProductionDispatch.outputSchema.schema}
                    </p>
                  </div>
                ) : null}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="campaign-production-mode-cards"
                    onClick={() => setProductionEditorMode("cards")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      productionEditorMode === "cards"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-production-mode-json"
                    onClick={() => setProductionEditorMode("json")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      productionEditorMode === "json"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    JSON
                  </button>
                </div>
                {productionEditorMode === "cards" ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="campaign-production-cards">
                    <label className="text-xs text-ink-600 dark:text-slate-300 md:col-span-2">
                      Master asset
                      <input
                        data-testid="campaign-production-master-asset"
                        value={productionModel.masterAsset}
                        onChange={(event) => setProductionModel((prev) => ({ ...prev, masterAsset: event.target.value }))}
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Primary format
                      <input
                        data-testid="campaign-production-target-1-format"
                        value={productionModel.targets[0]?.formatKey ?? ""}
                        onChange={(event) =>
                          setProductionModel((prev) => ({
                            ...prev,
                            targets: [{ ...(prev.targets[0] ?? { formatKey: "", outputExt: "" }), formatKey: event.target.value }, prev.targets[1] ?? { formatKey: "", outputExt: "" }],
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Primary output ext
                      <input
                        value={productionModel.targets[0]?.outputExt ?? ""}
                        onChange={(event) =>
                          setProductionModel((prev) => ({
                            ...prev,
                            targets: [{ ...(prev.targets[0] ?? { formatKey: "", outputExt: "" }), outputExt: event.target.value }, prev.targets[1] ?? { formatKey: "", outputExt: "" }],
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Secondary format
                      <input
                        value={productionModel.targets[1]?.formatKey ?? ""}
                        onChange={(event) =>
                          setProductionModel((prev) => ({
                            ...prev,
                            targets: [prev.targets[0] ?? { formatKey: "", outputExt: "" }, { ...(prev.targets[1] ?? { formatKey: "", outputExt: "" }), formatKey: event.target.value }],
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Secondary output ext
                      <input
                        value={productionModel.targets[1]?.outputExt ?? ""}
                        onChange={(event) =>
                          setProductionModel((prev) => ({
                            ...prev,
                            targets: [prev.targets[0] ?? { formatKey: "", outputExt: "" }, { ...(prev.targets[1] ?? { formatKey: "", outputExt: "" }), outputExt: event.target.value }],
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={productionModel.includeRules}
                        onChange={(event) => setProductionModel((prev) => ({ ...prev, includeRules: event.target.checked }))}
                      />
                      Include rules JSON
                    </label>
                    {productionModel.includeRules ? (
                      <label className="text-xs text-ink-600 dark:text-slate-300 md:col-span-2">
                        Rules JSON
                        <textarea
                          value={productionModel.rulesJson}
                          onChange={(event) => setProductionModel((prev) => ({ ...prev, rulesJson: event.target.value }))}
                          className="mt-1 h-20 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                    ) : null}
                    <label className="inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={productionModel.includeCampaignContext}
                        onChange={(event) =>
                          setProductionModel((prev) => ({ ...prev, includeCampaignContext: event.target.checked }))
                        }
                      />
                      Include campaignContext JSON
                    </label>
                    {productionModel.includeCampaignContext ? (
                      <label className="text-xs text-ink-600 dark:text-slate-300 md:col-span-2">
                        Campaign context JSON
                        <textarea
                          value={productionModel.campaignContextJson}
                          onChange={(event) =>
                            setProductionModel((prev) => ({ ...prev, campaignContextJson: event.target.value }))
                          }
                          className="mt-1 h-20 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                    ) : null}
                  </div>
                ) : (
                  <textarea
                    data-testid="campaign-production-json"
                    value={productionPayloadInput}
                    onChange={(event) => setProductionPayloadInput(event.target.value)}
                    className="mt-3 h-44 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-production-dispatch"
                    onClick={() => void dispatchProduction()}
                    disabled={!canUpdate.data?.can || !validatedBrief}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Dispatch Production
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-production-execute"
                    onClick={() => void executeProduction()}
                    disabled={!canUpdate.data?.can || !productionDispatch}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Execute Desktop Bridge
                  </button>
                </div>
                {productionDispatch ? (
                  <pre
                    data-testid="campaign-production-dispatch-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(productionDispatch, null, 2)}
                  </pre>
                ) : null}
                {productionJob ? (
                  <pre
                    data-testid="campaign-production-job-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(productionJob, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stage D: QA Review and Decision</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Create a QA review from succeeded production output, then approve or request rework.
                </p>
                <textarea
                  data-testid="campaign-qa-notes"
                  value={qaNotes}
                  onChange={(event) => setQaNotes(event.target.value)}
                  className="mt-3 h-24 w-full rounded-md border border-ink-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-qa-create"
                    onClick={() => void createQaReview()}
                    disabled={!canUpdate.data?.can || !productionJob || productionJob.status !== "succeeded"}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Create QA Review
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-qa-approve"
                    onClick={() => void submitQaDecision("approve")}
                    disabled={!canUpdate.data?.can || !qaReview}
                    className="rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-qa-rework"
                    onClick={() => void submitQaDecision("rework")}
                    disabled={!canUpdate.data?.can || !qaReview}
                    className="rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Request Rework
                  </button>
                </div>
                {qaReview ? (
                  <pre
                    data-testid="campaign-qa-review-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(qaReview, null, 2)}
                  </pre>
                ) : null}
                {qaDecision ? (
                  <pre
                    data-testid="campaign-qa-decision-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(qaDecision, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stage E: Distribution and Storage</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Publish approved assets to Canto-style storage, generate metadata tags, and produce Trello completion payload.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-distribution-publish"
                    onClick={() => void publishDistribution()}
                    disabled={!canUpdate.data?.can || !qaDecision || qaDecision.status !== "approved"}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Publish Distribution
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-distribution-load"
                    onClick={() => void loadDistribution()}
                    disabled={!canList.data?.can || !validatedBrief}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Distribution
                  </button>
                </div>
                {distributionPublish ? (
                  <pre
                    data-testid="campaign-distribution-publish-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(distributionPublish, null, 2)}
                  </pre>
                ) : null}
                {distributionDetail ? (
                  <pre
                    data-testid="campaign-distribution-detail-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(distributionDetail, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stage F: Monitoring and Dashboard</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  View campaign pipeline summary metrics and connector/system readiness snapshots.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-monitoring-summary"
                    onClick={() => void loadDashboardSummary()}
                    disabled={!canList.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Summary
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-monitoring-health"
                    onClick={() => void loadSystemHealth()}
                    disabled={!canList.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Health
                  </button>
                </div>
                {dashboardSummary ? (
                  <pre
                    data-testid="campaign-monitoring-summary-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(dashboardSummary, null, 2)}
                  </pre>
                ) : null}
                {systemHealth ? (
                  <pre
                    data-testid="campaign-monitoring-health-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(systemHealth, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Automation Runtime and Timeline</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Plan and run deterministic automation for a brief, manage worker scheduler config, and inspect run history timeline.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-ink-600 dark:text-slate-300">Timeline view:</span>
                  <button
                    type="button"
                    data-testid="campaign-automation-view-cards"
                    onClick={() => setTimelineView("cards")}
                    className={[
                      "rounded-lg border px-2 py-1 text-xs font-medium",
                      timelineView === "cards"
                        ? "border-brand-500 bg-brand-500 text-white"
                        : "border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    Cards/Steps
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-automation-view-json"
                    onClick={() => setTimelineView("json")}
                    className={[
                      "rounded-lg border px-2 py-1 text-xs font-medium",
                      timelineView === "json"
                        ? "border-brand-500 bg-brand-500 text-white"
                        : "border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    JSON
                  </button>
                </div>
                {automationRuns.length > 40 ? (
                  <p className="mt-2 text-xs text-amber-700 dark:text-amber-300" data-testid="campaign-automation-runs-large-note">
                    Large run history detected. JSON view is enforced for readability and performance.
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-automation-plan"
                    onClick={() => void loadAutomationPlan()}
                    disabled={!canList.data?.can || !validatedBrief}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Plan
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-automation-run"
                    onClick={() => void runAutomation()}
                    disabled={!canUpdate.data?.can || !validatedBrief}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Run Automation
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-automation-runs-load"
                    onClick={() => void loadAutomationRuns()}
                    disabled={!canList.data?.can || !validatedBrief}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Run History
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-worker-run-due"
                    onClick={() => void runWorkerDue(false)}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Run Worker If Due
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-worker-run-force"
                    onClick={() => void runWorkerDue(true)}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Force Worker Run
                  </button>
                </div>
                {automationPlan ? (
                  <pre
                    data-testid="campaign-automation-plan-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(automationPlan, null, 2)}
                  </pre>
                ) : null}
                {automationRun ? (
                  <pre
                    data-testid="campaign-automation-run-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(automationRun, null, 2)}
                  </pre>
                ) : null}
                {workerRunDueResult ? (
                  <pre
                    data-testid="campaign-worker-run-due-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(workerRunDueResult, null, 2)}
                  </pre>
                ) : null}
                {automationRuns.length > 0 && (timelineView === "json" || automationRuns.length > 40) ? (
                  <pre
                    data-testid="campaign-automation-runs-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(automationRuns, null, 2)}
                  </pre>
                ) : null}
                {timelineView === "cards" && automationRuns.length <= 40 ? (
                  <div className="mt-3 space-y-3" data-testid="campaign-automation-runs-cards">
                    {automationRuns.map((run) => (
                      <div
                        key={run.id}
                        className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                        data-testid="campaign-automation-run-card"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={[
                              "rounded px-2 py-0.5 font-semibold",
                              run.status === "completed"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : run.status === "paused"
                                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                  : "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
                            ].join(" ")}
                          >
                            {run.status}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            trigger: {run.triggerType}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            final: {run.finalStatus}
                          </span>
                          <span className="text-ink-500 dark:text-slate-400">{run.createdAt}</span>
                        </div>
                        <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">
                          pauseReason: {run.pauseReason ?? "none"}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5" data-testid="campaign-automation-run-steps">
                          {run.steps.length > 0 ? (
                            run.steps.map((step) => (
                              <span
                                key={`${run.id}-${step}`}
                                className="rounded bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900/30 dark:text-brand-200"
                              >
                                {step}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-ink-500 dark:text-slate-400">No recorded steps.</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
                {automationRuns.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-500 dark:text-slate-400" data-testid="campaign-automation-runs-empty">
                    No automation runs yet. Load run history after executing automation or worker ticks.
                  </p>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Trello Write-Back</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Inspect queued Trello updates emitted by stage transitions and manually sync pending updates.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-trello-load"
                    onClick={() => void loadTrelloUpdates()}
                    disabled={!canList.data?.can || !validatedBrief}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Trello Updates
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-trello-sync"
                    onClick={() => void syncTrelloUpdates()}
                    disabled={!canUpdate.data?.can || !validatedBrief}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Sync Pending Updates
                  </button>
                </div>
                {trelloSyncResult ? (
                  <pre
                    data-testid="campaign-trello-sync-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(trelloSyncResult, null, 2)}
                  </pre>
                ) : null}
                {trelloUpdates.length > 0 ? (
                  <pre
                    data-testid="campaign-trello-updates-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(trelloUpdates, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>
            </>
          ) : null}

          {activeSection === "settings" ? (
            <>
              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Pipeline Profile Config</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Configure trigger policy, tier defaults, QA sampling, amend limits, escalation mode, and distribution pattern.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="campaign-settings-mode-cards"
                    onClick={() => setSettingsEditorMode("cards")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      settingsEditorMode === "cards"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-settings-mode-json"
                    onClick={() => setSettingsEditorMode("json")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      settingsEditorMode === "json"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    JSON
                  </button>
                </div>
                {settingsEditorMode === "cards" ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="campaign-settings-cards">
                    <div className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                      <p className="text-xs font-semibold text-ink-900 dark:text-white">Trigger Signals</p>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                        {signals.map((signal) => (
                          <label key={signal} className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={settingsModel.acceptedSignals[signal]}
                              onChange={(event) =>
                                setSettingsModel((prev) => ({
                                  ...prev,
                                  acceptedSignals: {
                                    ...prev.acceptedSignals,
                                    [signal]: event.target.checked,
                                  },
                                }))
                              }
                            />
                            <span>{signal}</span>
                          </label>
                        ))}
                      </div>
                      <label className="mt-3 block text-xs text-ink-600 dark:text-slate-300">
                        Approval indicators (CSV)
                        <input
                          data-testid="campaign-settings-approval-indicators"
                          value={settingsModel.approvalIndicatorsCsv}
                          onChange={(event) =>
                            setSettingsModel((prev) => ({ ...prev, approvalIndicatorsCsv: event.target.value }))
                          }
                          className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      <label className="mt-2 block text-xs text-ink-600 dark:text-slate-300">
                        Rejection indicators (CSV)
                        <input
                          data-testid="campaign-settings-rejection-indicators"
                          value={settingsModel.rejectionIndicatorsCsv}
                          onChange={(event) =>
                            setSettingsModel((prev) => ({ ...prev, rejectionIndicatorsCsv: event.target.value }))
                          }
                          className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                    </div>
                    <div className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                      <p className="text-xs font-semibold text-ink-900 dark:text-white">Tier Defaults and Guardrails</p>
                      <div className="mt-2 space-y-2">
                        {tiers.map((tier) => (
                          <div key={tier} className="rounded border border-surface-200 p-2 dark:border-slate-700">
                            <p className="text-[11px] font-semibold uppercase text-ink-600 dark:text-slate-300">{tier}</p>
                            <label className="mt-1 block text-xs text-ink-600 dark:text-slate-300">
                              Formats (CSV)
                              <input
                                data-testid={`campaign-settings-tier-defaults-${tier}`}
                                value={settingsModel.tierDefaultsCsv[tier]}
                                onChange={(event) =>
                                  setSettingsModel((prev) => ({
                                    ...prev,
                                    tierDefaultsCsv: {
                                      ...prev.tierDefaultsCsv,
                                      [tier]: event.target.value,
                                    },
                                  }))
                                }
                                className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <label className="text-xs text-ink-600 dark:text-slate-300">
                                QA sample rate
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max="1"
                                  value={settingsModel.qaSampleRateByTier[tier]}
                                  onChange={(event) =>
                                    setSettingsModel((prev) => ({
                                      ...prev,
                                      qaSampleRateByTier: {
                                        ...prev.qaSampleRateByTier,
                                        [tier]: Number(event.target.value),
                                      },
                                    }))
                                  }
                                  className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                />
                              </label>
                              <label className="text-xs text-ink-600 dark:text-slate-300">
                                Max amend rounds
                                <input
                                  type="number"
                                  min="1"
                                  value={settingsModel.maxAmendRoundsByTier[tier]}
                                  onChange={(event) =>
                                    setSettingsModel((prev) => ({
                                      ...prev,
                                      maxAmendRoundsByTier: {
                                        ...prev.maxAmendRoundsByTier,
                                        [tier]: Math.max(1, Number(event.target.value)),
                                      },
                                    }))
                                  }
                                  className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 md:col-span-2">
                      <p className="text-xs font-semibold text-ink-900 dark:text-white">Execution & Distribution</p>
                      <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3">
                        <label className="inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={settingsModel.manualTriggerEnabled}
                            onChange={(event) =>
                              setSettingsModel((prev) => ({ ...prev, manualTriggerEnabled: event.target.checked }))
                            }
                          />
                          Manual trigger enabled
                        </label>
                        <label className="text-xs text-ink-600 dark:text-slate-300">
                          Escalation mode
                          <select
                            value={settingsModel.escalationTargetMode}
                            onChange={(event) =>
                              setSettingsModel((prev) => ({
                                ...prev,
                                escalationTargetMode: event.target.value as "user_or_role_tag",
                              }))
                            }
                            className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value="user_or_role_tag">user_or_role_tag</option>
                          </select>
                        </label>
                        <label className="text-xs text-ink-600 dark:text-slate-300">
                          Canto folder pattern
                          <input
                            data-testid="campaign-settings-canto-pattern"
                            value={settingsModel.cantoFolderPattern}
                            onChange={(event) =>
                              setSettingsModel((prev) => ({ ...prev, cantoFolderPattern: event.target.value }))
                            }
                            className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                ) : (
                  <textarea
                    data-testid="campaign-settings-json"
                    value={settingsInput}
                    onChange={(event) => setSettingsInput(event.target.value)}
                    className="mt-3 h-80 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-settings-validate"
                    onClick={() => void validateSettings()}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Validate Config
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-settings-save"
                    onClick={() => void saveSettings()}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Save Version
                  </button>
                </div>
                {settingsSnapshot ? (
                  <p className="mt-3 text-xs text-ink-500 dark:text-slate-400">
                    Loaded profile: <strong>{settingsSnapshot.profileId}</strong>
                  </p>
                ) : null}
              </SurfaceCard>

              <SurfaceCard>
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Automation Worker Config</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  Configure scheduler behavior (`enabled`, `intervalMs`, auto approvals) used by the automation worker.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="campaign-worker-mode-cards"
                    onClick={() => setWorkerEditorMode("cards")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      workerEditorMode === "cards"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-worker-mode-json"
                    onClick={() => setWorkerEditorMode("json")}
                    className={[
                      "rounded-lg px-3 py-1.5 text-xs font-medium",
                      workerEditorMode === "json"
                        ? "bg-brand-500 text-white"
                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                    ].join(" ")}
                  >
                    JSON
                  </button>
                </div>
                {workerEditorMode === "cards" ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="campaign-worker-config-cards">
                    <label className="inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={workerConfigModel.enabled}
                        onChange={(event) =>
                          setWorkerConfigModel((prev) => ({ ...prev, enabled: event.target.checked }))
                        }
                      />
                      Worker enabled
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Interval (ms)
                      <input
                        data-testid="campaign-worker-interval"
                        type="number"
                        min="5000"
                        step="1000"
                        value={workerConfigModel.intervalMs}
                        onChange={(event) =>
                          setWorkerConfigModel((prev) => ({ ...prev, intervalMs: Number(event.target.value) }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-xs text-ink-600 dark:text-slate-300">
                      Profile Id
                      <input
                        data-testid="campaign-worker-profile-id"
                        value={workerConfigModel.profileId}
                        onChange={(event) =>
                          setWorkerConfigModel((prev) => ({ ...prev, profileId: event.target.value }))
                        }
                        className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <div className="rounded-md border border-surface-300 p-2 text-xs dark:border-slate-700">
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={workerConfigModel.autoConceptApprove}
                          onChange={(event) =>
                            setWorkerConfigModel((prev) => ({ ...prev, autoConceptApprove: event.target.checked }))
                          }
                        />
                        Auto concept approve
                      </label>
                      <label className="mt-2 inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={workerConfigModel.autoQaApprove}
                          onChange={(event) =>
                            setWorkerConfigModel((prev) => ({ ...prev, autoQaApprove: event.target.checked }))
                          }
                        />
                        Auto QA approve
                      </label>
                    </div>
                  </div>
                ) : (
                  <textarea
                    data-testid="campaign-worker-config-json"
                    value={workerConfigInput}
                    onChange={(event) => setWorkerConfigInput(event.target.value)}
                    className="mt-3 h-48 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="campaign-worker-config-load"
                    onClick={() => void loadWorkerConfig()}
                    disabled={!canList.data?.can}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Load Worker Config
                  </button>
                  <button
                    type="button"
                    data-testid="campaign-worker-config-save"
                    onClick={() => void saveWorkerConfig()}
                    disabled={!canUpdate.data?.can}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Save Worker Config
                  </button>
                </div>
                {workerConfig ? (
                  <pre
                    data-testid="campaign-worker-config-result"
                    className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100"
                  >
                    {JSON.stringify(workerConfig, null, 2)}
                  </pre>
                ) : null}
              </SurfaceCard>
            </>
          ) : null}

          {activeSection === "info" ? (
            <>
              <SurfaceCard data-testid="campaign-workflow-blueprint">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Workflow Blueprint (A-F)</h3>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  The workflow below is the canonical stage model. Pipeline settings configure behavior, while runtime executes runs against this model.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2" data-testid="campaign-workflow-stage-cards">
                  {workflowStageCards.map((stage) => (
                    <div
                      key={stage.id}
                      className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                      data-testid="campaign-workflow-stage-card"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink-900 dark:text-white">
                          Stage {stage.id}: {stage.title}
                        </p>
                        <span
                          className={[
                            "rounded px-2 py-0.5 text-[11px] font-semibold",
                            stage.mode === "automatic"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : stage.mode === "manual"
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                                : "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
                          ].join(" ")}
                        >
                          {stage.mode}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">Owner: {stage.owner}</p>
                      <p className="mt-2 text-xs font-medium text-ink-700 dark:text-slate-200">Dependencies</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {stage.dependencies.map((dependency) => (
                          <span
                            key={`${stage.id}-${dependency}`}
                            className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {dependency}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </SurfaceCard>

              <SurfaceCard data-testid="campaign-workflow-dependencies">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Dependency Inventory</h3>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  External and internal dependencies that must be available for end-to-end automation.
                </p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-700 dark:text-slate-200">
                  <li>Trello connector for ingest (webhook preferred, poller fallback).</li>
                  <li>RAG retrieval for historical campaign/design context in Stage B.</li>
                  <li>Template and brand-asset sources (Canto + approved template sets).</li>
                  <li>InDesign execution dependency (desktop bridge now, server later).</li>
                  <li>Canto publish/tagging dependency for Stage E distribution.</li>
                  <li>Automation worker scheduler and persistent run-history tables.</li>
                  <li>RBAC permissions: `campaign:list`, `campaign:create`, `campaign:update`.</li>
                </ul>
              </SurfaceCard>

              {campaignCapability ? (
                <SurfaceCard data-testid="campaign-capability-contract">
                  <h3 className="text-base font-semibold text-ink-900 dark:text-white">Capability Contract</h3>
                  <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                    Shared contract descriptor used by workflows to bind triggers, actions, and settings schema.
                  </p>
                  <div className="mt-3 rounded-md border border-surface-300 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900">
                    <p className="font-semibold text-ink-900 dark:text-white">
                      settings: {campaignCapability.settingsSchema.schema} v{campaignCapability.settingsSchema.version}
                    </p>
                    <p className="mt-2 font-medium text-ink-700 dark:text-slate-200">Triggers</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {campaignCapability.triggers.map((trigger) => (
                        <span
                          key={trigger.key}
                          className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {trigger.key}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 font-medium text-ink-700 dark:text-slate-200">Actions</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {campaignCapability.actions.map((action) => (
                        <span
                          key={action.key}
                          className="rounded bg-brand-100 px-2 py-0.5 text-xs text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                        >
                          {action.key}
                        </span>
                      ))}
                    </div>
                  </div>
                </SurfaceCard>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
