import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
const workflowStageCards = [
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
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active
        ? "border-brand-400 bg-brand-50 text-brand-700"
        : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/campaign-pipelines/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/campaign-pipelines/info")) {
        return "info";
    }
    return "overview";
};
const parseJsonInput = (value) => {
    try {
        return { value: JSON.parse(value), error: null };
    }
    catch (error) {
        return {
            value: null,
            error: error instanceof Error ? error.message : "Invalid JSON input",
        };
    }
};
const tiers = ["bronze", "silver", "gold", "platinum", "diamond"];
const signals = ["label", "checklist", "custom_field", "comment_command"];
const defaultSettingsModel = {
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
const defaultWorkerConfigModel = {
    enabled: false,
    intervalMs: 60000,
    profileId: "arc_default",
    autoConceptApprove: true,
    autoQaApprove: false,
};
const defaultBriefModel = {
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
const defaultSignalModels = [{ type: "label", key: "status", value: "approved" }];
const defaultProductionModel = {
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
const toProductionPayload = (model) => {
    let parsedRules;
    let parsedCampaignContext;
    if (model.includeRules) {
        const parsed = parseJsonInput(model.rulesJson);
        if (parsed.error || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
            return { value: {}, error: parsed.error ?? "Rules must be a JSON object." };
        }
        parsedRules = parsed.value;
    }
    if (model.includeCampaignContext) {
        const parsed = parseJsonInput(model.campaignContextJson);
        if (parsed.error || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
            return { value: {}, error: parsed.error ?? "Campaign context must be a JSON object." };
        }
        parsedCampaignContext = parsed.value;
    }
    const payload = {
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
const toBriefPayload = (model) => ({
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
const toSignalsPayload = (models) => models
    .filter((item) => item.key.trim().length > 0 && item.value.trim().length > 0)
    .map((item) => ({
    type: item.type,
    key: item.key.trim(),
    value: item.value.trim(),
}));
const parseCsv = (value) => value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
const toSettingsConfig = (model) => ({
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
const toSettingsModel = (config) => {
    const triggerPolicy = (config.triggerPolicy ?? {});
    const acceptedSignalsRaw = Array.isArray(triggerPolicy.acceptedSignals) ? triggerPolicy.acceptedSignals : [];
    const acceptedSignalSet = new Set(acceptedSignalsRaw.map((value) => String(value)));
    const tierDefaults = (config.tierDefaults ?? {});
    const qa = (config.qa ?? {});
    const sampleRateByTier = (qa.sampleRateByTier ?? {});
    const amends = (config.amends ?? {});
    const maxRoundsByTier = (amends.maxRoundsByTier ?? {});
    const escalation = (config.escalation ?? {});
    const distribution = (config.distribution ?? {});
    const next = {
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
        manualTriggerEnabled: typeof amends.manualTriggerEnabled === "boolean"
            ? amends.manualTriggerEnabled
            : defaultSettingsModel.manualTriggerEnabled,
        escalationTargetMode: escalation.targetMode === "user_or_role_tag" ? "user_or_role_tag" : defaultSettingsModel.escalationTargetMode,
        cantoFolderPattern: typeof distribution.cantoFolderPattern === "string"
            ? distribution.cantoFolderPattern
            : defaultSettingsModel.cantoFolderPattern,
    };
    for (const tier of tiers) {
        const defaults = Array.isArray(tierDefaults[tier]) ? tierDefaults[tier].map((value) => String(value)) : [];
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
    const preferredProfileIdFromUrl = useMemo(() => new URLSearchParams(location.search).get("profileId")?.trim() ?? "", [location.search]);
    const canList = useCan({ resource: "campaign", action: "list" });
    const canCreate = useCan({ resource: "campaign", action: "create" });
    const canUpdate = useCan({ resource: "campaign", action: "update" });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [profiles, setProfiles] = useState([]);
    const [selectedProfileId, setSelectedProfileId] = useState("arc_default");
    const [briefEditorMode, setBriefEditorMode] = useState("cards");
    const [briefModel, setBriefModel] = useState(defaultBriefModel);
    const [briefPayloadInput, setBriefPayloadInput] = useState(JSON.stringify({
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
    }, null, 2));
    const [validatedBrief, setValidatedBrief] = useState(null);
    const [signalEditorMode, setSignalEditorMode] = useState("cards");
    const [signalModels, setSignalModels] = useState(defaultSignalModels);
    const [signalInput, setSignalInput] = useState(JSON.stringify([{ type: "label", key: "status", value: "approved" }], null, 2));
    const [signalResult, setSignalResult] = useState(null);
    const [conceptGenerateResult, setConceptGenerateResult] = useState(null);
    const [conceptDetail, setConceptDetail] = useState(null);
    const [conceptFeedbackResult, setConceptFeedbackResult] = useState(null);
    const [conceptFeedbackNotes, setConceptFeedbackNotes] = useState("Approved concept.");
    const [settingsInput, setSettingsInput] = useState("{}");
    const [settingsEditorMode, setSettingsEditorMode] = useState("cards");
    const [settingsModel, setSettingsModel] = useState(defaultSettingsModel);
    const [settingsSnapshot, setSettingsSnapshot] = useState(null);
    const [productionPayloadInput, setProductionPayloadInput] = useState(JSON.stringify({
        masterAsset: "canto://arc/spring-launch/master-a4.indd",
        targets: [
            { formatKey: "a4_poster", outputExt: "pdf" },
            { formatKey: "facebook_1200x628", outputExt: "jpg" },
        ],
    }, null, 2));
    const [productionEditorMode, setProductionEditorMode] = useState("cards");
    const [productionModel, setProductionModel] = useState(defaultProductionModel);
    const [productionDispatch, setProductionDispatch] = useState(null);
    const [productionJob, setProductionJob] = useState(null);
    const [qaReview, setQaReview] = useState(null);
    const [qaDecision, setQaDecision] = useState(null);
    const [qaNotes, setQaNotes] = useState("Looks good.");
    const [distributionPublish, setDistributionPublish] = useState(null);
    const [distributionDetail, setDistributionDetail] = useState(null);
    const [dashboardSummary, setDashboardSummary] = useState(null);
    const [systemHealth, setSystemHealth] = useState(null);
    const [connectorTestResult, setConnectorTestResult] = useState(null);
    const [trelloPreviewInput, setTrelloPreviewInput] = useState(JSON.stringify({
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
    }, null, 2));
    const [trelloPreviewResult, setTrelloPreviewResult] = useState(null);
    const [trelloUpdates, setTrelloUpdates] = useState([]);
    const [trelloSyncResult, setTrelloSyncResult] = useState(null);
    const [automationPlan, setAutomationPlan] = useState(null);
    const [automationRun, setAutomationRun] = useState(null);
    const [automationRuns, setAutomationRuns] = useState([]);
    const [workerConfig, setWorkerConfig] = useState(null);
    const [workerRunDueResult, setWorkerRunDueResult] = useState(null);
    const [timelineView, setTimelineView] = useState("json");
    const [campaignCapability, setCampaignCapability] = useState(null);
    const [workerEditorMode, setWorkerEditorMode] = useState("cards");
    const [workerConfigModel, setWorkerConfigModel] = useState(defaultWorkerConfigModel);
    const [workerConfigInput, setWorkerConfigInput] = useState(JSON.stringify({
        enabled: false,
        intervalMs: 60000,
        autoConceptApprove: true,
        autoQaApprove: false,
    }, null, 2));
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
            const json = (await response.json());
            setProfiles(json.data ?? []);
            if (json.data && json.data.length > 0) {
                if (preferredProfileIdFromUrl && json.data.some((item) => item.id === preferredProfileIdFromUrl)) {
                    setSelectedProfileId(preferredProfileIdFromUrl);
                }
                else if (!json.data.some((item) => item.id === selectedProfileId)) {
                    setSelectedProfileId(json.data[0].id);
                }
            }
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load campaign profiles");
        }
        finally {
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
            const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/settings?profileId=${encodeURIComponent(selectedProfileId)}`);
            if (!response.ok) {
                throw new Error(`Failed to load settings (${response.status})`);
            }
            const json = (await response.json());
            if (json.data) {
                setSettingsSnapshot(json.data);
                setSettingsInput(JSON.stringify(json.data.config, null, 2));
                setSettingsModel(toSettingsModel(json.data.config));
            }
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load settings");
        }
        finally {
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
            const json = (await response.json());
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
        const parsed = briefEditorMode === "cards"
            ? { value: toBriefPayload(briefModel), error: null }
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
        const json = (await response.json());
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
        const parsed = signalEditorMode === "cards"
            ? { value: toSignalsPayload(signalModels), error: null }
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/signals/evaluate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                signals: parsed.value,
            }),
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/concept/generate`, {
            method: "POST",
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/concept`);
        const json = (await response.json());
        if (!response.ok || !json.ok || !json.data) {
            setError(json.message ?? `Load concept failed (${response.status})`);
            return;
        }
        setConceptDetail(json.data);
    };
    const submitConceptFeedback = async (decision) => {
        if (!canUpdate.data?.can || !validatedBrief) {
            return;
        }
        setError("");
        setSuccess("");
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/concept/feedback`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                decision,
                notes: conceptFeedbackNotes,
            }),
        });
        const json = (await response.json());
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
        const parsed = productionEditorMode === "cards" ? toProductionPayload(productionModel) : parseJsonInput(productionPayloadInput);
        if (parsed.error) {
            setError(`Production JSON error: ${parsed.error}`);
            return;
        }
        if (productionEditorMode === "cards") {
            setProductionPayloadInput(JSON.stringify(parsed.value, null, 2));
        }
        setError("");
        setSuccess("");
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/production/dispatch`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                payload: parsed.value,
            }),
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/production/jobs/${encodeURIComponent(productionDispatch.jobId)}/execute`, {
            method: "POST",
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/qa/review/create`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                productionJobId: productionDispatch?.jobId,
            }),
        });
        const json = (await response.json());
        if (!response.ok || !json.ok || !json.data) {
            setError(json.message ?? `Create QA review failed (${response.status})`);
            return;
        }
        setQaReview(json.data);
        setQaDecision(null);
        setSuccess(`QA review '${json.data.reviewId}' created (round ${json.data.amendRound}/${json.data.maxAmendRounds}).`);
    };
    const submitQaDecision = async (decision) => {
        if (!canUpdate.data?.can || !validatedBrief) {
            return;
        }
        setError("");
        setSuccess("");
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/qa/review/decision`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                decision,
                notes: qaNotes,
            }),
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/distribution/publish`, {
            method: "POST",
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/distribution`);
        const json = (await response.json());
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
        const json = (await response.json());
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
        const json = (await response.json());
        if (!response.ok || !json.ok || !json.data) {
            setError(json.message ?? `Load health failed (${response.status})`);
            return;
        }
        setSystemHealth(json.data);
    };
    const testConnector = async (provider) => {
        if (!canUpdate.data?.can) {
            return;
        }
        setError("");
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/connectors/${encodeURIComponent(provider)}/test`, {
            method: "POST",
        });
        const json = (await response.json());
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
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/trello/updates`);
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validatedBrief.id)}/trello/sync`, {
            method: "POST",
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(validatedBrief.id)}/plan?autoConceptApprove=true&autoQaApprove=false`);
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(validatedBrief.id)}/run`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                autoConceptApprove: true,
                autoQaApprove: true,
            }),
        });
        const json = (await response.json());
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
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(validatedBrief.id)}/runs?limit=20`);
        const json = (await response.json());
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
        const json = (await response.json());
        if (!response.ok || !json.ok || !json.data) {
            setError(json.message ?? `Load worker config failed (${response.status})`);
            return;
        }
        setWorkerConfig(json.data);
        setWorkerConfigInput(JSON.stringify({
            enabled: json.data.enabled,
            intervalMs: json.data.intervalMs,
            profileId: json.data.profileId,
            autoConceptApprove: json.data.autoConceptApprove,
            autoQaApprove: json.data.autoQaApprove,
        }, null, 2));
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
        const parsed = workerEditorMode === "cards"
            ? {
                value: {
                    enabled: workerConfigModel.enabled,
                    intervalMs: Math.max(5000, Math.floor(workerConfigModel.intervalMs)),
                    profileId: workerConfigModel.profileId.trim() || "arc_default",
                    autoConceptApprove: workerConfigModel.autoConceptApprove,
                    autoQaApprove: workerConfigModel.autoQaApprove,
                },
                error: null,
            }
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
        const json = (await response.json());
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
    const runWorkerDue = async (force) => {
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
        const json = (await response.json());
        if (!response.ok || !json.ok || !json.data) {
            setError(json.message ?? `Worker run-due failed (${response.status})`);
            return;
        }
        setWorkerRunDueResult(json.data);
        setSuccess(json.data.executed
            ? `Worker tick ran (${json.data.run?.scannedCount ?? 0} briefs scanned).`
            : `Worker did not run (${json.data.reason}).`);
        await loadWorkerConfig();
        if (validatedBrief) {
            await loadAutomationRuns();
        }
    };
    const validateSettings = async () => {
        if (!canUpdate.data?.can) {
            return;
        }
        const parsed = settingsEditorMode === "cards"
            ? { value: toSettingsConfig(settingsModel), error: null }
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
        const json = (await response.json());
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
        const parsed = settingsEditorMode === "cards"
            ? { value: toSettingsConfig(settingsModel), error: null }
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
        const json = (await response.json());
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
    return (_jsxs("div", { className: "space-y-6", "data-testid": "campaign-page-root", children: [_jsx(SectionHeader, { title: "Campaign Pipelines", subtitle: "Low-code control plane for Stage A-F campaign pipeline configuration, validation, and progression." }), _jsxs("div", { className: "grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]", children: [_jsxs(SurfaceCard, { className: "space-y-2 self-start", children: [_jsx("button", { type: "button", "data-testid": "campaign-nav-overview", className: sectionClass(activeSection === "overview"), onClick: () => navigate("/plugins/campaign-pipelines"), children: "Overview" }), _jsx("button", { type: "button", "data-testid": "campaign-nav-settings", className: sectionClass(activeSection === "settings"), onClick: () => navigate("/plugins/campaign-pipelines/settings"), children: "Settings" }), _jsx("button", { type: "button", "data-testid": "campaign-nav-info", className: sectionClass(activeSection === "info"), onClick: () => navigate("/plugins/campaign-pipelines/info"), children: "Workflow" })] }), _jsxs("div", { className: "space-y-4", children: [error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", "data-testid": "campaign-error", children: error }) })) : null, success ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-emerald-600 dark:text-emerald-400", "data-testid": "campaign-success", children: success }) })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [_jsx(SurfaceCard, { children: _jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx("label", { className: "text-sm font-medium text-ink-700 dark:text-slate-200", htmlFor: "campaign-profile-select", children: "Profile" }), _jsx("select", { id: "campaign-profile-select", "data-testid": "campaign-profile-select", value: selectedProfileId, disabled: !canList.data?.can, onChange: (event) => setSelectedProfileId(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: profiles.map((profile) => (_jsxs("option", { value: profile.id, children: [profile.name, " (", profile.status, ")"] }, profile.id))) }), _jsx("button", { type: "button", "data-testid": "campaign-refresh-profiles", onClick: () => void loadOverview(), disabled: loading || !canList.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: loading ? "Refreshing..." : "Refresh" })] }) }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Connector Test Bench" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Test connector readiness independently and preview Trello payload mapping before ingestion." }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-connector-test-trello", onClick: () => void testConnector("trello"), disabled: !canUpdate.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Test Trello" }), _jsx("button", { type: "button", "data-testid": "campaign-connector-test-canto", onClick: () => void testConnector("canto"), disabled: !canUpdate.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Test Canto" }), _jsx("button", { type: "button", "data-testid": "campaign-connector-test-indesign", onClick: () => void testConnector("indesign"), disabled: !canUpdate.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Test InDesign" }), _jsx("button", { type: "button", "data-testid": "campaign-connector-test-rag", onClick: () => void testConnector("rag"), disabled: !canUpdate.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Test RAG" })] }), _jsx("textarea", { "data-testid": "campaign-trello-preview-json", value: trelloPreviewInput, onChange: (event) => setTrelloPreviewInput(event.target.value), className: "mt-3 h-40 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", "data-testid": "campaign-trello-preview-run", onClick: () => void previewTrelloPayload(), disabled: !canUpdate.data?.can, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Preview Trello Mapping" }) }), connectorTestResult ? (_jsx("pre", { "data-testid": "campaign-connector-test-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(connectorTestResult, null, 2) })) : null, trelloPreviewResult ? (_jsx("pre", { "data-testid": "campaign-trello-preview-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(trelloPreviewResult, null, 2) })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stage A: Brief Validation" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Submit Trello-shaped payload JSON to validate completeness, infer tier defaults, and produce next-stage decision." }), actionValidateBrief || triggerTrelloWebhook || triggerTrelloPoll ? (_jsxs("div", { "data-testid": "campaign-stage-a-schema-hint", className: "mt-2 rounded-md border border-surface-300 bg-slate-50 p-2 text-[11px] text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300", children: [actionValidateBrief ? (_jsxs("p", { children: ["action schema: ", actionValidateBrief.inputSchema.schema, " ", "->", " ", actionValidateBrief.outputSchema.schema] })) : null, triggerTrelloWebhook ? _jsxs("p", { children: ["trigger schema (webhook): ", triggerTrelloWebhook.inputSchema.schema] }) : null, triggerTrelloPoll ? _jsxs("p", { children: ["trigger schema (poll): ", triggerTrelloPoll.inputSchema.schema] }) : null] })) : null, _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-brief-mode-cards", onClick: () => setBriefEditorMode("cards"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            briefEditorMode === "cards"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "Cards" }), _jsx("button", { type: "button", "data-testid": "campaign-brief-mode-json", onClick: () => setBriefEditorMode("json"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            briefEditorMode === "json"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "JSON" })] }), briefEditorMode === "cards" ? (_jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", "data-testid": "campaign-brief-cards", children: [_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Campaign name", _jsx("input", { "data-testid": "campaign-brief-campaign-name", value: briefModel.campaignName, onChange: (event) => setBriefModel((prev) => ({ ...prev, campaignName: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Objective", _jsx("input", { value: briefModel.campaignObjective, onChange: (event) => setBriefModel((prev) => ({ ...prev, campaignObjective: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Tier", _jsx("select", { value: briefModel.assetTier, onChange: (event) => setBriefModel((prev) => ({ ...prev, assetTier: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", children: tiers.map((tier) => (_jsx("option", { value: tier, children: tier }, tier))) })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Dates mode", _jsxs("select", { value: briefModel.dates, onChange: (event) => setBriefModel((prev) => ({
                                                                    ...prev,
                                                                    dates: event.target.value,
                                                                })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "single", children: "single" }), _jsx("option", { value: "multi_date", children: "multi_date" }), _jsx("option", { value: "range", children: "range" }), _jsx("option", { value: "ongoing", children: "ongoing" })] })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Target audience", _jsx("input", { value: briefModel.targetAudience, onChange: (event) => setBriefModel((prev) => ({ ...prev, targetAudience: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Locations (CSV)", _jsx("input", { value: briefModel.locationsCsv, onChange: (event) => setBriefModel((prev) => ({ ...prev, locationsCsv: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300 md:col-span-2", children: ["Key messaging", _jsx("input", { value: briefModel.keyMessaging, onChange: (event) => setBriefModel((prev) => ({ ...prev, keyMessaging: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["CTAs (CSV)", _jsx("input", { value: briefModel.ctasCsv, onChange: (event) => setBriefModel((prev) => ({ ...prev, ctasCsv: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Required formats (CSV)", _jsx("input", { value: briefModel.requiredFormatsCsv, onChange: (event) => setBriefModel((prev) => ({ ...prev, requiredFormatsCsv: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Brand asset ref", _jsx("input", { value: briefModel.brandAssetsCantoRef, onChange: (event) => setBriefModel((prev) => ({ ...prev, brandAssetsCantoRef: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Deadline", _jsx("input", { value: briefModel.deadlines, onChange: (event) => setBriefModel((prev) => ({ ...prev, deadlines: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] })] })) : (_jsx("textarea", { "data-testid": "campaign-brief-json", value: briefPayloadInput, onChange: (event) => setBriefPayloadInput(event.target.value), className: "mt-3 h-64 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" })), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", "data-testid": "campaign-validate-brief", onClick: () => void runBriefValidation(), disabled: !canCreate.data?.can, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Validate Brief" }) })] }), validatedBrief ? (_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Validation Result" }), _jsx("pre", { "data-testid": "campaign-validation-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(validatedBrief, null, 2) })] })) : null, _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stage B Gate: Signal Evaluation" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Evaluate approval/rejection signals to return deterministic decision (`proceed`, `pause`, or `ignore`)." }), actionAutomationRun ? (_jsx("div", { "data-testid": "campaign-stage-b-schema-hint", className: "mt-2 rounded-md border border-surface-300 bg-slate-50 p-2 text-[11px] text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300", children: _jsxs("p", { children: ["action schema: ", actionAutomationRun.inputSchema.schema, " ", "->", " ", actionAutomationRun.outputSchema.schema] }) })) : null, _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-signals-mode-cards", onClick: () => setSignalEditorMode("cards"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            signalEditorMode === "cards"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "Cards" }), _jsx("button", { type: "button", "data-testid": "campaign-signals-mode-json", onClick: () => setSignalEditorMode("json"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            signalEditorMode === "json"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "JSON" })] }), signalEditorMode === "cards" ? (_jsxs("div", { className: "mt-3 space-y-2", "data-testid": "campaign-signals-cards", children: [signalModels.map((signal, index) => (_jsxs("div", { className: "grid grid-cols-1 gap-2 rounded-md border border-surface-300 p-2 md:grid-cols-4 dark:border-slate-700", children: [_jsx("select", { value: signal.type, onChange: (event) => setSignalModels((prev) => prev.map((item, itemIndex) => itemIndex === index
                                                                    ? { ...item, type: event.target.value }
                                                                    : item)), className: "rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", children: signals.map((signalType) => (_jsx("option", { value: signalType, children: signalType }, signalType))) }), _jsx("input", { value: signal.key, onChange: (event) => setSignalModels((prev) => prev.map((item, itemIndex) => itemIndex === index ? { ...item, key: event.target.value } : item)), className: "rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "key" }), _jsx("input", { value: signal.value, onChange: (event) => setSignalModels((prev) => prev.map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item)), className: "rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "value" }), _jsx("button", { type: "button", onClick: () => setSignalModels((prev) => prev.length <= 1 ? prev : prev.filter((_, itemIndex) => itemIndex !== index)), className: "rounded-md border border-rose-300 px-2 py-1.5 text-xs text-rose-700 dark:border-rose-800 dark:text-rose-300", children: "Remove" })] }, `signal-${index}`))), _jsx("button", { type: "button", "data-testid": "campaign-signals-add-row", onClick: () => setSignalModels((prev) => [...prev, { type: "label", key: "status", value: "approved" }]), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Add Signal" })] })) : (_jsx("textarea", { "data-testid": "campaign-signals-json", value: signalInput, onChange: (event) => setSignalInput(event.target.value), className: "mt-3 h-40 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" })), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", "data-testid": "campaign-evaluate-signals", onClick: () => void runSignalEvaluation(), disabled: !canUpdate.data?.can || !validatedBrief, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Evaluate Signals" }) }), signalResult ? (_jsx("pre", { "data-testid": "campaign-signal-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(signalResult, null, 2) })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stage B: Concept Generation and Feedback" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Generate concept draft from brief tier mode, then approve or request amends with configurable escalation thresholds." }), _jsx("textarea", { "data-testid": "campaign-concept-notes", value: conceptFeedbackNotes, onChange: (event) => setConceptFeedbackNotes(event.target.value), className: "mt-3 h-24 w-full rounded-md border border-ink-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-concept-generate", onClick: () => void generateConcept(), disabled: !canUpdate.data?.can || !validatedBrief, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Generate Concept" }), _jsx("button", { type: "button", "data-testid": "campaign-concept-load", onClick: () => void loadConcept(), disabled: !canList.data?.can || !validatedBrief, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Concept" }), _jsx("button", { type: "button", "data-testid": "campaign-concept-approve", onClick: () => void submitConceptFeedback("approve"), disabled: !canUpdate.data?.can || !conceptDetail || conceptDetail.status !== "draft", className: "rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Approve Concept" }), _jsx("button", { type: "button", "data-testid": "campaign-concept-amend", onClick: () => void submitConceptFeedback("amend"), disabled: !canUpdate.data?.can || !conceptDetail || conceptDetail.status !== "draft", className: "rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Request Amend" })] }), conceptGenerateResult ? (_jsx("pre", { "data-testid": "campaign-concept-generate-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(conceptGenerateResult, null, 2) })) : null, conceptDetail ? (_jsx("pre", { "data-testid": "campaign-concept-detail-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(conceptDetail, null, 2) })) : null, conceptFeedbackResult ? (_jsx("pre", { "data-testid": "campaign-concept-feedback-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(conceptFeedbackResult, null, 2) })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stage C: InDesign Dispatch (Desktop Bridge Stub)" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Submit production contract (`masterAsset`, `targets`, optional `rules` and `campaignContext`) and run desktop bridge execution." }), actionProductionDispatch ? (_jsx("div", { "data-testid": "campaign-stage-c-schema-hint", className: "mt-2 rounded-md border border-surface-300 bg-slate-50 p-2 text-[11px] text-ink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300", children: _jsxs("p", { children: ["action schema: ", actionProductionDispatch.inputSchema.schema, " ", "->", " ", actionProductionDispatch.outputSchema.schema] }) })) : null, _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-production-mode-cards", onClick: () => setProductionEditorMode("cards"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            productionEditorMode === "cards"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "Cards" }), _jsx("button", { type: "button", "data-testid": "campaign-production-mode-json", onClick: () => setProductionEditorMode("json"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            productionEditorMode === "json"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "JSON" })] }), productionEditorMode === "cards" ? (_jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", "data-testid": "campaign-production-cards", children: [_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300 md:col-span-2", children: ["Master asset", _jsx("input", { "data-testid": "campaign-production-master-asset", value: productionModel.masterAsset, onChange: (event) => setProductionModel((prev) => ({ ...prev, masterAsset: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Primary format", _jsx("input", { "data-testid": "campaign-production-target-1-format", value: productionModel.targets[0]?.formatKey ?? "", onChange: (event) => setProductionModel((prev) => ({
                                                                    ...prev,
                                                                    targets: [{ ...(prev.targets[0] ?? { formatKey: "", outputExt: "" }), formatKey: event.target.value }, prev.targets[1] ?? { formatKey: "", outputExt: "" }],
                                                                })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Primary output ext", _jsx("input", { value: productionModel.targets[0]?.outputExt ?? "", onChange: (event) => setProductionModel((prev) => ({
                                                                    ...prev,
                                                                    targets: [{ ...(prev.targets[0] ?? { formatKey: "", outputExt: "" }), outputExt: event.target.value }, prev.targets[1] ?? { formatKey: "", outputExt: "" }],
                                                                })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Secondary format", _jsx("input", { value: productionModel.targets[1]?.formatKey ?? "", onChange: (event) => setProductionModel((prev) => ({
                                                                    ...prev,
                                                                    targets: [prev.targets[0] ?? { formatKey: "", outputExt: "" }, { ...(prev.targets[1] ?? { formatKey: "", outputExt: "" }), formatKey: event.target.value }],
                                                                })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Secondary output ext", _jsx("input", { value: productionModel.targets[1]?.outputExt ?? "", onChange: (event) => setProductionModel((prev) => ({
                                                                    ...prev,
                                                                    targets: [prev.targets[0] ?? { formatKey: "", outputExt: "" }, { ...(prev.targets[1] ?? { formatKey: "", outputExt: "" }), outputExt: event.target.value }],
                                                                })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("input", { type: "checkbox", checked: productionModel.includeRules, onChange: (event) => setProductionModel((prev) => ({ ...prev, includeRules: event.target.checked })) }), "Include rules JSON"] }), productionModel.includeRules ? (_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300 md:col-span-2", children: ["Rules JSON", _jsx("textarea", { value: productionModel.rulesJson, onChange: (event) => setProductionModel((prev) => ({ ...prev, rulesJson: event.target.value })), className: "mt-1 h-20 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" })] })) : null, _jsxs("label", { className: "inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("input", { type: "checkbox", checked: productionModel.includeCampaignContext, onChange: (event) => setProductionModel((prev) => ({ ...prev, includeCampaignContext: event.target.checked })) }), "Include campaignContext JSON"] }), productionModel.includeCampaignContext ? (_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300 md:col-span-2", children: ["Campaign context JSON", _jsx("textarea", { value: productionModel.campaignContextJson, onChange: (event) => setProductionModel((prev) => ({ ...prev, campaignContextJson: event.target.value })), className: "mt-1 h-20 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" })] })) : null] })) : (_jsx("textarea", { "data-testid": "campaign-production-json", value: productionPayloadInput, onChange: (event) => setProductionPayloadInput(event.target.value), className: "mt-3 h-44 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" })), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-production-dispatch", onClick: () => void dispatchProduction(), disabled: !canUpdate.data?.can || !validatedBrief, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Dispatch Production" }), _jsx("button", { type: "button", "data-testid": "campaign-production-execute", onClick: () => void executeProduction(), disabled: !canUpdate.data?.can || !productionDispatch, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Execute Desktop Bridge" })] }), productionDispatch ? (_jsx("pre", { "data-testid": "campaign-production-dispatch-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(productionDispatch, null, 2) })) : null, productionJob ? (_jsx("pre", { "data-testid": "campaign-production-job-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(productionJob, null, 2) })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stage D: QA Review and Decision" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Create a QA review from succeeded production output, then approve or request rework." }), _jsx("textarea", { "data-testid": "campaign-qa-notes", value: qaNotes, onChange: (event) => setQaNotes(event.target.value), className: "mt-3 h-24 w-full rounded-md border border-ink-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-qa-create", onClick: () => void createQaReview(), disabled: !canUpdate.data?.can || !productionJob || productionJob.status !== "succeeded", className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Create QA Review" }), _jsx("button", { type: "button", "data-testid": "campaign-qa-approve", onClick: () => void submitQaDecision("approve"), disabled: !canUpdate.data?.can || !qaReview, className: "rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Approve" }), _jsx("button", { type: "button", "data-testid": "campaign-qa-rework", onClick: () => void submitQaDecision("rework"), disabled: !canUpdate.data?.can || !qaReview, className: "rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Request Rework" })] }), qaReview ? (_jsx("pre", { "data-testid": "campaign-qa-review-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(qaReview, null, 2) })) : null, qaDecision ? (_jsx("pre", { "data-testid": "campaign-qa-decision-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(qaDecision, null, 2) })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stage E: Distribution and Storage" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Publish approved assets to Canto-style storage, generate metadata tags, and produce Trello completion payload." }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-distribution-publish", onClick: () => void publishDistribution(), disabled: !canUpdate.data?.can || !qaDecision || qaDecision.status !== "approved", className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Publish Distribution" }), _jsx("button", { type: "button", "data-testid": "campaign-distribution-load", onClick: () => void loadDistribution(), disabled: !canList.data?.can || !validatedBrief, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Distribution" })] }), distributionPublish ? (_jsx("pre", { "data-testid": "campaign-distribution-publish-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(distributionPublish, null, 2) })) : null, distributionDetail ? (_jsx("pre", { "data-testid": "campaign-distribution-detail-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(distributionDetail, null, 2) })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stage F: Monitoring and Dashboard" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "View campaign pipeline summary metrics and connector/system readiness snapshots." }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-monitoring-summary", onClick: () => void loadDashboardSummary(), disabled: !canList.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Summary" }), _jsx("button", { type: "button", "data-testid": "campaign-monitoring-health", onClick: () => void loadSystemHealth(), disabled: !canList.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Health" })] }), dashboardSummary ? (_jsx("pre", { "data-testid": "campaign-monitoring-summary-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(dashboardSummary, null, 2) })) : null, systemHealth ? (_jsx("pre", { "data-testid": "campaign-monitoring-health-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(systemHealth, null, 2) })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Automation Runtime and Timeline" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Plan and run deterministic automation for a brief, manage worker scheduler config, and inspect run history timeline." }), _jsxs("div", { className: "mt-3 flex flex-wrap items-center gap-2", children: [_jsx("span", { className: "text-xs font-medium text-ink-600 dark:text-slate-300", children: "Timeline view:" }), _jsx("button", { type: "button", "data-testid": "campaign-automation-view-cards", onClick: () => setTimelineView("cards"), className: [
                                                            "rounded-lg border px-2 py-1 text-xs font-medium",
                                                            timelineView === "cards"
                                                                ? "border-brand-500 bg-brand-500 text-white"
                                                                : "border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "Cards/Steps" }), _jsx("button", { type: "button", "data-testid": "campaign-automation-view-json", onClick: () => setTimelineView("json"), className: [
                                                            "rounded-lg border px-2 py-1 text-xs font-medium",
                                                            timelineView === "json"
                                                                ? "border-brand-500 bg-brand-500 text-white"
                                                                : "border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "JSON" })] }), automationRuns.length > 40 ? (_jsx("p", { className: "mt-2 text-xs text-amber-700 dark:text-amber-300", "data-testid": "campaign-automation-runs-large-note", children: "Large run history detected. JSON view is enforced for readability and performance." })) : null, _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-automation-plan", onClick: () => void loadAutomationPlan(), disabled: !canList.data?.can || !validatedBrief, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Plan" }), _jsx("button", { type: "button", "data-testid": "campaign-automation-run", onClick: () => void runAutomation(), disabled: !canUpdate.data?.can || !validatedBrief, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Run Automation" }), _jsx("button", { type: "button", "data-testid": "campaign-automation-runs-load", onClick: () => void loadAutomationRuns(), disabled: !canList.data?.can || !validatedBrief, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Run History" }), _jsx("button", { type: "button", "data-testid": "campaign-worker-run-due", onClick: () => void runWorkerDue(false), disabled: !canUpdate.data?.can, className: "rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Run Worker If Due" }), _jsx("button", { type: "button", "data-testid": "campaign-worker-run-force", onClick: () => void runWorkerDue(true), disabled: !canUpdate.data?.can, className: "rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Force Worker Run" })] }), automationPlan ? (_jsx("pre", { "data-testid": "campaign-automation-plan-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(automationPlan, null, 2) })) : null, automationRun ? (_jsx("pre", { "data-testid": "campaign-automation-run-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(automationRun, null, 2) })) : null, workerRunDueResult ? (_jsx("pre", { "data-testid": "campaign-worker-run-due-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(workerRunDueResult, null, 2) })) : null, automationRuns.length > 0 && (timelineView === "json" || automationRuns.length > 40) ? (_jsx("pre", { "data-testid": "campaign-automation-runs-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(automationRuns, null, 2) })) : null, timelineView === "cards" && automationRuns.length <= 40 ? (_jsx("div", { className: "mt-3 space-y-3", "data-testid": "campaign-automation-runs-cards", children: automationRuns.map((run) => (_jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", "data-testid": "campaign-automation-run-card", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2 text-xs", children: [_jsx("span", { className: [
                                                                        "rounded px-2 py-0.5 font-semibold",
                                                                        run.status === "completed"
                                                                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                                                            : run.status === "paused"
                                                                                ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                                                                : "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
                                                                    ].join(" "), children: run.status }), _jsxs("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: ["trigger: ", run.triggerType] }), _jsxs("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: ["final: ", run.finalStatus] }), _jsx("span", { className: "text-ink-500 dark:text-slate-400", children: run.createdAt })] }), _jsxs("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: ["pauseReason: ", run.pauseReason ?? "none"] }), _jsx("div", { className: "mt-2 flex flex-wrap gap-1.5", "data-testid": "campaign-automation-run-steps", children: run.steps.length > 0 ? (run.steps.map((step) => (_jsx("span", { className: "rounded bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900/30 dark:text-brand-200", children: step }, `${run.id}-${step}`)))) : (_jsx("span", { className: "text-xs text-ink-500 dark:text-slate-400", children: "No recorded steps." })) })] }, run.id))) })) : null, automationRuns.length === 0 ? (_jsx("p", { className: "mt-3 text-xs text-ink-500 dark:text-slate-400", "data-testid": "campaign-automation-runs-empty", children: "No automation runs yet. Load run history after executing automation or worker ticks." })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Trello Write-Back" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Inspect queued Trello updates emitted by stage transitions and manually sync pending updates." }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-trello-load", onClick: () => void loadTrelloUpdates(), disabled: !canList.data?.can || !validatedBrief, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Trello Updates" }), _jsx("button", { type: "button", "data-testid": "campaign-trello-sync", onClick: () => void syncTrelloUpdates(), disabled: !canUpdate.data?.can || !validatedBrief, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Sync Pending Updates" })] }), trelloSyncResult ? (_jsx("pre", { "data-testid": "campaign-trello-sync-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(trelloSyncResult, null, 2) })) : null, trelloUpdates.length > 0 ? (_jsx("pre", { "data-testid": "campaign-trello-updates-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(trelloUpdates, null, 2) })) : null] })] })) : null, activeSection === "settings" ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Pipeline Profile Config" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Configure trigger policy, tier defaults, QA sampling, amend limits, escalation mode, and distribution pattern." }), _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-settings-mode-cards", onClick: () => setSettingsEditorMode("cards"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            settingsEditorMode === "cards"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "Cards" }), _jsx("button", { type: "button", "data-testid": "campaign-settings-mode-json", onClick: () => setSettingsEditorMode("json"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            settingsEditorMode === "json"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "JSON" })] }), settingsEditorMode === "cards" ? (_jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", "data-testid": "campaign-settings-cards", children: [_jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("p", { className: "text-xs font-semibold text-ink-900 dark:text-white", children: "Trigger Signals" }), _jsx("div", { className: "mt-2 grid grid-cols-2 gap-2 text-xs", children: signals.map((signal) => (_jsxs("label", { className: "inline-flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: settingsModel.acceptedSignals[signal], onChange: (event) => setSettingsModel((prev) => ({
                                                                                ...prev,
                                                                                acceptedSignals: {
                                                                                    ...prev.acceptedSignals,
                                                                                    [signal]: event.target.checked,
                                                                                },
                                                                            })) }), _jsx("span", { children: signal })] }, signal))) }), _jsxs("label", { className: "mt-3 block text-xs text-ink-600 dark:text-slate-300", children: ["Approval indicators (CSV)", _jsx("input", { "data-testid": "campaign-settings-approval-indicators", value: settingsModel.approvalIndicatorsCsv, onChange: (event) => setSettingsModel((prev) => ({ ...prev, approvalIndicatorsCsv: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "mt-2 block text-xs text-ink-600 dark:text-slate-300", children: ["Rejection indicators (CSV)", _jsx("input", { "data-testid": "campaign-settings-rejection-indicators", value: settingsModel.rejectionIndicatorsCsv, onChange: (event) => setSettingsModel((prev) => ({ ...prev, rejectionIndicatorsCsv: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] })] }), _jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("p", { className: "text-xs font-semibold text-ink-900 dark:text-white", children: "Tier Defaults and Guardrails" }), _jsx("div", { className: "mt-2 space-y-2", children: tiers.map((tier) => (_jsxs("div", { className: "rounded border border-surface-200 p-2 dark:border-slate-700", children: [_jsx("p", { className: "text-[11px] font-semibold uppercase text-ink-600 dark:text-slate-300", children: tier }), _jsxs("label", { className: "mt-1 block text-xs text-ink-600 dark:text-slate-300", children: ["Formats (CSV)", _jsx("input", { "data-testid": `campaign-settings-tier-defaults-${tier}`, value: settingsModel.tierDefaultsCsv[tier], onChange: (event) => setSettingsModel((prev) => ({
                                                                                        ...prev,
                                                                                        tierDefaultsCsv: {
                                                                                            ...prev.tierDefaultsCsv,
                                                                                            [tier]: event.target.value,
                                                                                        },
                                                                                    })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("div", { className: "mt-2 grid grid-cols-2 gap-2", children: [_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["QA sample rate", _jsx("input", { type: "number", step: "0.01", min: "0", max: "1", value: settingsModel.qaSampleRateByTier[tier], onChange: (event) => setSettingsModel((prev) => ({
                                                                                                ...prev,
                                                                                                qaSampleRateByTier: {
                                                                                                    ...prev.qaSampleRateByTier,
                                                                                                    [tier]: Number(event.target.value),
                                                                                                },
                                                                                            })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Max amend rounds", _jsx("input", { type: "number", min: "1", value: settingsModel.maxAmendRoundsByTier[tier], onChange: (event) => setSettingsModel((prev) => ({
                                                                                                ...prev,
                                                                                                maxAmendRoundsByTier: {
                                                                                                    ...prev.maxAmendRoundsByTier,
                                                                                                    [tier]: Math.max(1, Number(event.target.value)),
                                                                                                },
                                                                                            })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] })] })] }, tier))) })] }), _jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 md:col-span-2", children: [_jsx("p", { className: "text-xs font-semibold text-ink-900 dark:text-white", children: "Execution & Distribution" }), _jsxs("div", { className: "mt-2 grid grid-cols-1 gap-3 md:grid-cols-3", children: [_jsxs("label", { className: "inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("input", { type: "checkbox", checked: settingsModel.manualTriggerEnabled, onChange: (event) => setSettingsModel((prev) => ({ ...prev, manualTriggerEnabled: event.target.checked })) }), "Manual trigger enabled"] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Escalation mode", _jsx("select", { value: settingsModel.escalationTargetMode, onChange: (event) => setSettingsModel((prev) => ({
                                                                                    ...prev,
                                                                                    escalationTargetMode: event.target.value,
                                                                                })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", children: _jsx("option", { value: "user_or_role_tag", children: "user_or_role_tag" }) })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Canto folder pattern", _jsx("input", { "data-testid": "campaign-settings-canto-pattern", value: settingsModel.cantoFolderPattern, onChange: (event) => setSettingsModel((prev) => ({ ...prev, cantoFolderPattern: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] })] })] })] })) : (_jsx("textarea", { "data-testid": "campaign-settings-json", value: settingsInput, onChange: (event) => setSettingsInput(event.target.value), className: "mt-3 h-80 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" })), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-settings-validate", onClick: () => void validateSettings(), disabled: !canUpdate.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Validate Config" }), _jsx("button", { type: "button", "data-testid": "campaign-settings-save", onClick: () => void saveSettings(), disabled: !canUpdate.data?.can, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Save Version" })] }), settingsSnapshot ? (_jsxs("p", { className: "mt-3 text-xs text-ink-500 dark:text-slate-400", children: ["Loaded profile: ", _jsx("strong", { children: settingsSnapshot.profileId })] })) : null] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Automation Worker Config" }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "Configure scheduler behavior (`enabled`, `intervalMs`, auto approvals) used by the automation worker." }), _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-worker-mode-cards", onClick: () => setWorkerEditorMode("cards"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            workerEditorMode === "cards"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "Cards" }), _jsx("button", { type: "button", "data-testid": "campaign-worker-mode-json", onClick: () => setWorkerEditorMode("json"), className: [
                                                            "rounded-lg px-3 py-1.5 text-xs font-medium",
                                                            workerEditorMode === "json"
                                                                ? "bg-brand-500 text-white"
                                                                : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                                        ].join(" "), children: "JSON" })] }), workerEditorMode === "cards" ? (_jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", "data-testid": "campaign-worker-config-cards", children: [_jsxs("label", { className: "inline-flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("input", { type: "checkbox", checked: workerConfigModel.enabled, onChange: (event) => setWorkerConfigModel((prev) => ({ ...prev, enabled: event.target.checked })) }), "Worker enabled"] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Interval (ms)", _jsx("input", { "data-testid": "campaign-worker-interval", type: "number", min: "5000", step: "1000", value: workerConfigModel.intervalMs, onChange: (event) => setWorkerConfigModel((prev) => ({ ...prev, intervalMs: Number(event.target.value) })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Profile Id", _jsx("input", { "data-testid": "campaign-worker-profile-id", value: workerConfigModel.profileId, onChange: (event) => setWorkerConfigModel((prev) => ({ ...prev, profileId: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" })] }), _jsxs("div", { className: "rounded-md border border-surface-300 p-2 text-xs dark:border-slate-700", children: [_jsxs("label", { className: "inline-flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: workerConfigModel.autoConceptApprove, onChange: (event) => setWorkerConfigModel((prev) => ({ ...prev, autoConceptApprove: event.target.checked })) }), "Auto concept approve"] }), _jsxs("label", { className: "mt-2 inline-flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: workerConfigModel.autoQaApprove, onChange: (event) => setWorkerConfigModel((prev) => ({ ...prev, autoQaApprove: event.target.checked })) }), "Auto QA approve"] })] })] })) : (_jsx("textarea", { "data-testid": "campaign-worker-config-json", value: workerConfigInput, onChange: (event) => setWorkerConfigInput(event.target.value), className: "mt-3 h-48 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" })), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", "data-testid": "campaign-worker-config-load", onClick: () => void loadWorkerConfig(), disabled: !canList.data?.can, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Load Worker Config" }), _jsx("button", { type: "button", "data-testid": "campaign-worker-config-save", onClick: () => void saveWorkerConfig(), disabled: !canUpdate.data?.can, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60", children: "Save Worker Config" })] }), workerConfig ? (_jsx("pre", { "data-testid": "campaign-worker-config-result", className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", children: JSON.stringify(workerConfig, null, 2) })) : null] })] })) : null, activeSection === "info" ? (_jsxs(_Fragment, { children: [_jsxs(SurfaceCard, { "data-testid": "campaign-workflow-blueprint", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Workflow Blueprint (A-F)" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "The workflow below is the canonical stage model. Pipeline settings configure behavior, while runtime executes runs against this model." }), _jsx("div", { className: "mt-3 grid grid-cols-1 gap-2 md:grid-cols-2", "data-testid": "campaign-workflow-stage-cards", children: workflowStageCards.map((stage) => (_jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", "data-testid": "campaign-workflow-stage-card", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsxs("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: ["Stage ", stage.id, ": ", stage.title] }), _jsx("span", { className: [
                                                                        "rounded px-2 py-0.5 text-[11px] font-semibold",
                                                                        stage.mode === "automatic"
                                                                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                                                            : stage.mode === "manual"
                                                                                ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                                                                                : "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
                                                                    ].join(" "), children: stage.mode })] }), _jsxs("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: ["Owner: ", stage.owner] }), _jsx("p", { className: "mt-2 text-xs font-medium text-ink-700 dark:text-slate-200", children: "Dependencies" }), _jsx("div", { className: "mt-1 flex flex-wrap gap-1.5", children: stage.dependencies.map((dependency) => (_jsx("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: dependency }, `${stage.id}-${dependency}`))) })] }, stage.id))) })] }), _jsxs(SurfaceCard, { "data-testid": "campaign-workflow-dependencies", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Dependency Inventory" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "External and internal dependencies that must be available for end-to-end automation." }), _jsxs("ul", { className: "mt-3 list-disc space-y-1 pl-5 text-sm text-ink-700 dark:text-slate-200", children: [_jsx("li", { children: "Trello connector for ingest (webhook preferred, poller fallback)." }), _jsx("li", { children: "RAG retrieval for historical campaign/design context in Stage B." }), _jsx("li", { children: "Template and brand-asset sources (Canto + approved template sets)." }), _jsx("li", { children: "InDesign execution dependency (desktop bridge now, server later)." }), _jsx("li", { children: "Canto publish/tagging dependency for Stage E distribution." }), _jsx("li", { children: "Automation worker scheduler and persistent run-history tables." }), _jsx("li", { children: "RBAC permissions: `campaign:list`, `campaign:create`, `campaign:update`." })] })] }), campaignCapability ? (_jsxs(SurfaceCard, { "data-testid": "campaign-capability-contract", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Capability Contract" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Shared contract descriptor used by workflows to bind triggers, actions, and settings schema." }), _jsxs("div", { className: "mt-3 rounded-md border border-surface-300 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("p", { className: "font-semibold text-ink-900 dark:text-white", children: ["settings: ", campaignCapability.settingsSchema.schema, " v", campaignCapability.settingsSchema.version] }), _jsx("p", { className: "mt-2 font-medium text-ink-700 dark:text-slate-200", children: "Triggers" }), _jsx("div", { className: "mt-1 flex flex-wrap gap-1.5", children: campaignCapability.triggers.map((trigger) => (_jsx("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: trigger.key }, trigger.key))) }), _jsx("p", { className: "mt-2 font-medium text-ink-700 dark:text-slate-200", children: "Actions" }), _jsx("div", { className: "mt-1 flex flex-wrap gap-1.5", children: campaignCapability.actions.map((action) => (_jsx("span", { className: "rounded bg-brand-100 px-2 py-0.5 text-xs text-brand-700 dark:bg-brand-900/40 dark:text-brand-200", children: action.key }, action.key))) })] })] })) : null] })) : null] })] })] }));
};
