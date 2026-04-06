import { useEffect, useMemo, useRef, useState } from "react";
import { useCan } from "@refinedev/core";
import { useNavigate } from "react-router-dom";
import type { PluginCapabilityDescriptor } from "@shared";
import { buildWorkflowProvider } from "../workflows/workflowProvider";
import { useLogStore } from "../logging/LogStore";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { WorkflowTimelinePanel, type WorkflowTimelineEventBase } from "../components/WorkflowTimelinePanel";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";

interface WorkflowRun {
  runId: string;
  workflowId: string;
  startedAt: string;
}

interface CampaignProfile {
  id: string;
  name: string;
  status: string;
  description: string | null;
}

interface WorkflowCatalogItem {
  id: string;
  name: string;
  kind: "core" | "campaign";
  description: string;
  profileId?: string;
  status?: string;
  dependencies: string[];
}

interface CampaignWorkflowItem {
  id: string;
  profileId: string;
  name: string;
  status: string;
  description: string | null;
  dependencies: string[];
}

interface CampaignWorkflowIntegrations {
  workflowId: string;
  webhook: Record<string, unknown> | null;
  notifications: Record<string, unknown> | null;
  cron: Record<string, unknown> | null;
  approval: Record<string, unknown> | null;
  rules: Record<string, unknown> | null;
  updatedAt: string;
}

interface CampaignWorkflowExecution {
  id: string;
  workflowId: string;
  workflowName?: string;
  triggerType: "manual" | "webhook" | "cron";
  status: "completed" | "paused" | "failed";
  pauseReason: string | null;
  steps: string[];
  actions: Array<Record<string, unknown>>;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface CampaignWorkflowEvent {
  id: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface CampaignPipelineSampleSummary {
  id: string;
  name: string;
  profileId: string;
  description: string;
  dependencies: string[];
  composition: {
    pluginRefs: string[];
    integrationRefs: string[];
    dataFlow: string[];
  };
  defaultTriggerType: "manual" | "webhook" | "cron";
}

interface CampaignPipelineSampleDetail extends CampaignPipelineSampleSummary {
  integrations: {
    webhook: Record<string, unknown> | null;
    notifications: Record<string, unknown> | null;
    cron: Record<string, unknown> | null;
    approval: Record<string, unknown> | null;
    rules: Record<string, unknown> | null;
  };
  execution: {
    triggerType: "manual" | "webhook" | "cron";
    payload: Record<string, unknown>;
  };
}

type WorkflowEventFilter = "all" | "step" | "action" | "created";
type WorkflowEditorMode = "cards" | "json";
type EventPayloadDiff = {
  added: string[];
  changed: string[];
  removed: string[];
};

type WorkflowTimelineRow = WorkflowTimelineEventBase & {
  payload: Record<string, unknown>;
  diff: EventPayloadDiff;
};

interface WorkflowIntegrationsModel {
  webhookEnabled: boolean;
  webhookPath: string;
  notificationsEnabled: boolean;
  notificationChannel: string;
  cronEnabled: boolean;
  cronExpression: string;
  approvalRequired: boolean;
  approvalWorkflowId: string;
  rulesEnabled: boolean;
  rulesPolicyId: string;
}

interface WorkflowExecutionModel {
  triggerType: "manual" | "webhook" | "cron";
  correlationId: string;
  payloadJson: string;
}

const computeEventPayloadDiff = (
  previous: Record<string, unknown> | null,
  current: Record<string, unknown>,
): EventPayloadDiff => {
  if (!previous) {
    return {
      added: Object.keys(current),
      changed: [],
      removed: [],
    };
  }
  const added: string[] = [];
  const changed: string[] = [];
  const removed: string[] = [];

  const currentKeys = new Set(Object.keys(current));
  const previousKeys = new Set(Object.keys(previous));

  for (const key of currentKeys) {
    if (!previousKeys.has(key)) {
      added.push(key);
      continue;
    }
    const previousValue = JSON.stringify(previous[key] ?? null);
    const currentValue = JSON.stringify(current[key] ?? null);
    if (previousValue !== currentValue) {
      changed.push(key);
    }
  }

  for (const key of previousKeys) {
    if (!currentKeys.has(key)) {
      removed.push(key);
    }
  }

  return { added, changed, removed };
};

const coreWorkflowCatalog: WorkflowCatalogItem[] = [
  {
    id: "summarize-contract",
    name: "Summarize Contract",
    kind: "core",
    description: "Core sample workflow for provider execution and run tracking.",
    dependencies: ["workflowProvider"],
  },
  {
    id: "change-release",
    name: "Change Release Workflow",
    kind: "core",
    description: "Validate risk, approval chain, and scheduled rollout with compliance logging.",
    dependencies: ["change-management", "approval-workflows", "policy-engine", "notifications", "cronjobs"],
  },
  {
    id: "incident-recovery",
    name: "Incident Recovery Workflow",
    kind: "core",
    description: "Classify incident, run on-call notifications, execute runbook, and capture postmortem trail.",
    dependencies: ["incident-management", "notifications", "approval-workflows", "policy-engine", "queue-ops"],
  },
  {
    id: "access-offboarding",
    name: "Access Offboarding Workflow",
    kind: "core",
    description: "Detect stale accounts, gate approvals, execute revocations, and generate compliance report.",
    dependencies: ["tenancy", "credentials-health", "approval-workflows", "compliance", "notifications"],
  },
  {
    id: "marketing-compliance-broadcast",
    name: "Marketing Compliance Broadcast",
    kind: "core",
    description: "Compliance-first campaign broadcast with regional policy checks and legal gates.",
    dependencies: ["campaign-pipelines", "compliance", "approval-workflows", "notifications", "integration-hub"],
  },
  {
    id: "vendor-asset-ingest-enrichment",
    name: "Vendor Asset Ingest & Enrichment",
    kind: "core",
    description: "Ingest vendor assets, classify + gate restricted content, and emit retrieval artifacts.",
    dependencies: ["integration-hub", "rag-knowledge", "policy-engine", "approval-workflows", "queue-ops", "notifications"],
  },
  {
    id: "creative-optimization-loop",
    name: "Creative Optimization Loop",
    kind: "core",
    description: "Analytics-driven optimization cycle with RAG retrieval, AI recommendations, and governed rollout.",
    dependencies: ["campaign-pipelines", "rag-knowledge", "ai-workflows", "policy-engine", "change-management", "notifications"],
  },
  {
    id: "campaign-stage-a-f",
    name: "Campaign Stage A-F",
    kind: "campaign",
    description: "Campaign orchestration workflow mapped to campaign pipeline profile settings.",
    dependencies: ["campaign-pipelines plugin", "trello ingest", "rag retrieval", "indesign executor", "canto publish"],
  },
];

const coreWorkflowInputById: Record<string, Record<string, unknown>> = {
  "summarize-contract": { prompt: "Summarize this document" },
  "change-release": { changeId: "chg-001", riskLevel: "high", environment: "production" },
  "incident-recovery": { incidentId: "inc-001", severity: "critical", runbook: "restore-service" },
  "access-offboarding": { batchId: "offboard-001", source: "hr_event" },
  "marketing-compliance-broadcast": { campaignId: "cmp-001", region: "uk", channel: "social" },
  "vendor-asset-ingest-enrichment": { sourceConnector: "canto", assetBatchId: "asset-001" },
  "creative-optimization-loop": { campaignId: "cmp-001", period: "weekly" },
};

const coreWorkflowToSampleId: Record<string, string> = {
  "summarize-contract": "sample-summarize-contract",
  "change-release": "sample-change-release",
  "incident-recovery": "sample-incident-recovery",
  "access-offboarding": "sample-access-offboarding",
  "marketing-compliance-broadcast": "sample-compliance-broadcast",
  "vendor-asset-ingest-enrichment": "sample-vendor-asset-ingest",
  "creative-optimization-loop": "sample-campaign-stage-af",
};

export const WorkflowPage = () => {
  const { pushLog } = useLogStore();
  const navigate = useNavigate();
  const canCampaignCreate = useCan({ resource: "campaign", action: "create" });
  const canCampaignList = useCan({ resource: "campaign", action: "list" });
  const workflowProvider = useMemo(() => buildWorkflowProvider(pushLog), [pushLog]);
  const workflowSimulationEnabled = String(import.meta.env.VITE_WORKFLOW_SIMULATION_ENABLED ?? "").toLowerCase() === "true";
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState("");
  const [catalogWorkflow, setCatalogWorkflow] = useState<WorkflowCatalogItem[]>(coreWorkflowCatalog);
  const [catalogWorkflowId, setCatalogWorkflowId] = useState<string>(coreWorkflowCatalog[0]?.id ?? "summarize-contract");
  const [profiles, setProfiles] = useState<CampaignProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>("");
  const [newWorkflowName, setNewWorkflowName] = useState<string>("ARC Campaign Workflow");
  const [isCreating, setIsCreating] = useState(false);
  const [integrationsMode, setIntegrationsMode] = useState<WorkflowEditorMode>("cards");
  const [executionMode, setExecutionMode] = useState<WorkflowEditorMode>("cards");
  const [integrationsInput, setIntegrationsInput] = useState<string>(
    JSON.stringify(
      {
        webhook: null,
        notifications: null,
        cron: null,
        approval: null,
        rules: null,
      },
      null,
      2,
    ),
  );
  const [integrationsModel, setIntegrationsModel] = useState<WorkflowIntegrationsModel>({
    webhookEnabled: false,
    webhookPath: "",
    notificationsEnabled: false,
    notificationChannel: "trello_comment",
    cronEnabled: false,
    cronExpression: "",
    approvalRequired: false,
    approvalWorkflowId: "",
    rulesEnabled: false,
    rulesPolicyId: "",
  });
  const [integrationsSnapshot, setIntegrationsSnapshot] = useState<CampaignWorkflowIntegrations | null>(null);
  const [isSavingIntegrations, setIsSavingIntegrations] = useState(false);
  const [executionInput, setExecutionInput] = useState<string>(
    JSON.stringify(
      {
        triggerType: "manual",
        payload: {},
      },
      null,
      2,
    ),
  );
  const [executionModel, setExecutionModel] = useState<WorkflowExecutionModel>({
    triggerType: "manual",
    correlationId: "",
    payloadJson: "{}",
  });
  const [executionResult, setExecutionResult] = useState<CampaignWorkflowExecution | null>(null);
  const [executionHistory, setExecutionHistory] = useState<CampaignWorkflowExecution[]>([]);
  const [workflowEvents, setWorkflowEvents] = useState<CampaignWorkflowEvent[]>([]);
  const [selectedExecutionId, setSelectedExecutionId] = useState<string>("all");
  const [eventFilter, setEventFilter] = useState<WorkflowEventFilter>("all");
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const [isRetryingExecution, setIsRetryingExecution] = useState(false);
  const [capabilityMap, setCapabilityMap] = useState<Record<string, PluginCapabilityDescriptor>>({});
  const [samples, setSamples] = useState<CampaignPipelineSampleSummary[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<string>("");
  const [selectedSampleDetail, setSelectedSampleDetail] = useState<CampaignPipelineSampleDetail | null>(null);
  const [sampleRunTriggerType, setSampleRunTriggerType] = useState<"manual" | "webhook" | "cron">("manual");
  const [sampleIntegrationsOverrideJson, setSampleIntegrationsOverrideJson] = useState<string>("{}");
  const [samplePayloadOverrideJson, setSamplePayloadOverrideJson] = useState<string>("{}");
  const [sampleExecutionHistory, setSampleExecutionHistory] = useState<CampaignWorkflowExecution[]>([]);
  const [isBootstrappingSample, setIsBootstrappingSample] = useState(false);
  const [isRunningSample, setIsRunningSample] = useState(false);
  const campaignBuilderRef = useRef<HTMLDivElement | null>(null);
  const createNameInputRef = useRef<HTMLInputElement | null>(null);
  const selectedWorkflow = catalogWorkflow.find((workflow) => workflow.id === catalogWorkflowId) ?? null;
  const campaignWorkflowCatalog = useMemo(
    () => catalogWorkflow.filter((workflow) => workflow.kind === "campaign"),
    [catalogWorkflow],
  );
  const selectedCampaignCapability = capabilityMap["campaign-pipelines"] ?? null;
  const selectedAiCapability = capabilityMap["ai-workflows"] ?? null;
  const campaignRunAction = selectedCampaignCapability?.actions.find((item) => item.key === "automation.run") ?? null;
  const campaignSettingsSchema = selectedCampaignCapability?.settingsSchema ?? null;
  const filteredWorkflowEvents = useMemo(() => {
    const byExecution = selectedExecutionId === "all"
      ? workflowEvents
      : workflowEvents.filter((event) => String(event.payload.executionId ?? "") === selectedExecutionId);
    const byType = byExecution.filter((event) => {
      if (eventFilter === "all") {
        return true;
      }
      if (eventFilter === "step") {
        return event.eventType === "workflow.execution.step" || event.eventType.startsWith("workflow.step.");
      }
      if (eventFilter === "action") {
        return event.eventType === "workflow.execution.action" || event.eventType === "workflow.action.dispatched";
      }
      return (
        event.eventType === "workflow.execution.created" ||
        event.eventType === "trigger.received" ||
        event.eventType.startsWith("workflow.run.")
      );
    });
    return [...byType].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [workflowEvents, selectedExecutionId, eventFilter]);
  const selectedExecution =
    selectedExecutionId === "all"
      ? executionHistory[0] ?? null
      : executionHistory.find((execution) => execution.id === selectedExecutionId) ?? null;
  const selectedExecutionEvents = useMemo(() => {
    if (!selectedExecution) {
      return [] as CampaignWorkflowEvent[];
    }
    return filteredWorkflowEvents.filter(
      (event) => String(event.payload.executionId ?? "") === selectedExecution.id,
    );
  }, [filteredWorkflowEvents, selectedExecution]);
  const selectedExecutionTrace = useMemo(() => {
    if (!selectedExecution || !selectedWorkflow) {
      return null;
    }
    return {
      workflowId: selectedWorkflow.id,
      execution: selectedExecution,
      events: selectedExecutionEvents,
      generatedAt: new Date().toISOString(),
    };
  }, [selectedExecution, selectedExecutionEvents, selectedWorkflow]);
  const timelineWithDiff = useMemo(() => {
    const previousByExecution = new Map<string, Record<string, unknown>>();
    return filteredWorkflowEvents.map((event) => {
      const executionId = String(event.payload.executionId ?? "");
      const previousPayload = executionId ? previousByExecution.get(executionId) ?? null : null;
      const diff = computeEventPayloadDiff(previousPayload, event.payload);
      if (executionId) {
        previousByExecution.set(executionId, event.payload);
      }
      return { event, executionId, diff };
    });
  }, [filteredWorkflowEvents]);
  const workflowTimelineEvents = useMemo<WorkflowTimelineRow[]>(
    () =>
      timelineWithDiff.map(({ event, diff }) => ({
        id: event.id,
        eventType: event.eventType,
        createdAt: event.createdAt,
        stepId: event.payload.step == null ? null : String(event.payload.step),
        correlationId: event.payload.correlationId == null ? null : String(event.payload.correlationId),
        payload: event.payload,
        diff,
      })),
    [timelineWithDiff],
  );

  const buildIntegrationsPayloadFromModel = (model: WorkflowIntegrationsModel): Record<string, unknown> => ({
    webhook: model.webhookEnabled
      ? {
          provider: "trello",
          path: model.webhookPath.trim() || "/hooks/trello",
          enabled: true,
        }
      : null,
    notifications: model.notificationsEnabled
      ? {
          channel: model.notificationChannel.trim() || "trello_comment",
          enabled: true,
        }
      : null,
    cron: model.cronEnabled
      ? {
          expression: model.cronExpression.trim() || "*/10 * * * *",
          enabled: true,
        }
      : null,
    approval: model.approvalRequired
      ? {
          required: true,
          workflowId: model.approvalWorkflowId.trim() || "default",
        }
      : null,
    rules: model.rulesEnabled
      ? {
          policyId: model.rulesPolicyId.trim() || "default",
          enabled: true,
        }
      : null,
  });

  useEffect(() => {
    const loadProfiles = async () => {
      const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/profiles`);
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as { data?: CampaignProfile[] };
      const loadedProfiles = json.data ?? [];
      setProfiles(loadedProfiles);
      if (!selectedProfileId && loadedProfiles.length > 0) {
        setSelectedProfileId(loadedProfiles[0].id);
      }
    };

    void loadProfiles();
  }, []);

  useEffect(() => {
    const loadSamples = async () => {
      const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/samples`);
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as { data?: CampaignPipelineSampleSummary[] };
      const nextSamples = json.data ?? [];
      setSamples(nextSamples);
      if (!selectedSampleId && nextSamples.length > 0) {
        setSelectedSampleId(nextSamples[0].id);
      }
    };

    void loadSamples();
  }, []);

  useEffect(() => {
    const loadSampleDetail = async () => {
      const sampleId = selectedSampleId.trim();
      if (!sampleId) {
        setSelectedSampleDetail(null);
        return;
      }
      setSampleIntegrationsOverrideJson("{}");
      setSamplePayloadOverrideJson("{}");
      const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/samples/${encodeURIComponent(sampleId)}`);
      if (!response.ok) {
        setSelectedSampleDetail(null);
        return;
      }
      const json = (await response.json()) as { data?: CampaignPipelineSampleDetail };
      setSelectedSampleDetail(json.data ?? null);
      if (json.data?.execution?.triggerType) {
        setSampleRunTriggerType(json.data.execution.triggerType);
      }
    };
    void loadSampleDetail();
  }, [selectedSampleId]);

  useEffect(() => {
    void loadSampleExecutions();
  }, [selectedSampleId]);

  useEffect(() => {
    const loadCapabilities = async () => {
      const response = await apiFetch(`${API_URL}/plugin/capabilities`);
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as { data?: PluginCapabilityDescriptor[] };
      const nextMap: Record<string, PluginCapabilityDescriptor> = {};
      for (const descriptor of json.data ?? []) {
        nextMap[descriptor.pluginId] = descriptor;
      }
      setCapabilityMap(nextMap);
    };
    void loadCapabilities();
  }, []);

  useEffect(() => {
    const loadWorkflows = async () => {
      const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows`);
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as { data?: CampaignWorkflowItem[] };
      const campaignCatalog: WorkflowCatalogItem[] = (json.data ?? []).map((workflow) => ({
        id: workflow.id,
        name: workflow.name,
        kind: "campaign",
        profileId: workflow.profileId,
        status: workflow.status,
        description: workflow.description ?? "Campaign workflow linked to campaign pipeline profile settings.",
        dependencies: workflow.dependencies,
      }));
      const merged = [...coreWorkflowCatalog, ...campaignCatalog];
      setCatalogWorkflow(merged);
      if (!merged.some((item) => item.id === catalogWorkflowId)) {
        setCatalogWorkflowId(merged[0]?.id ?? "summarize-contract");
      }
    };

    void loadWorkflows();
  }, [catalogWorkflowId]);

  useEffect(() => {
    if (selectedWorkflow?.kind === "campaign" && selectedWorkflow.profileId) {
      setSelectedProfileId(selectedWorkflow.profileId);
    }
  }, [selectedWorkflow?.id, selectedWorkflow?.kind, selectedWorkflow?.profileId]);

  useEffect(() => {
    setSelectedExecutionId("all");
    setEventFilter("all");
    setWorkflowEvents([]);
    setExecutionHistory([]);
    setExecutionResult(null);
  }, [selectedWorkflow?.id]);

  useEffect(() => {
    const loadIntegrations = async () => {
      if (selectedWorkflow?.kind !== "campaign") {
        setIntegrationsSnapshot(null);
        return;
      }
      const response = await apiFetch(
        `${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/integrations`,
      );
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as { data?: CampaignWorkflowIntegrations };
      if (!json.data) {
        return;
      }
      setIntegrationsSnapshot(json.data);
      const normalized = {
        webhook: json.data.webhook,
        notifications: json.data.notifications,
        cron: json.data.cron,
        approval: json.data.approval,
        rules: json.data.rules,
      };
      setIntegrationsInput(JSON.stringify(normalized, null, 2));
      setIntegrationsModel({
        webhookEnabled: Boolean(normalized.webhook),
        webhookPath: String((normalized.webhook as Record<string, unknown> | null)?.path ?? ""),
        notificationsEnabled: Boolean(normalized.notifications),
        notificationChannel: String((normalized.notifications as Record<string, unknown> | null)?.channel ?? "trello_comment"),
        cronEnabled: Boolean(normalized.cron),
        cronExpression: String((normalized.cron as Record<string, unknown> | null)?.expression ?? ""),
        approvalRequired: Boolean((normalized.approval as Record<string, unknown> | null)?.required),
        approvalWorkflowId: String((normalized.approval as Record<string, unknown> | null)?.workflowId ?? ""),
        rulesEnabled: Boolean(normalized.rules),
        rulesPolicyId: String((normalized.rules as Record<string, unknown> | null)?.policyId ?? ""),
      });
    };

    void loadIntegrations();
  }, [selectedWorkflow?.id, selectedWorkflow?.kind]);

  const createWorkflow = async () => {
    if (!canCampaignCreate.data?.can) {
      setError("You do not have permission to create campaign workflows (campaign:create).");
      return;
    }
    if (profiles.length === 0) {
      setError("No campaign profiles available. Ensure campaign-pipelines plugin is active.");
      return;
    }
    if (!newWorkflowName.trim()) {
      setError("Workflow name is required.");
      return;
    }
    setIsCreating(true);
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: selectedProfileId || "arc_default",
          name: newWorkflowName.trim(),
          description: "Campaign workflow linked from /workflows page.",
          status: "active",
        }),
      });
      if (!response.ok) {
        setError(`Failed to create workflow (${response.status}).`);
        return;
      }
      const json = (await response.json()) as { data?: { id?: string } };
      if (json.data?.id) {
        setCatalogWorkflowId(json.data.id);
      }
      const reload = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows`);
      if (reload.ok) {
        const listJson = (await reload.json()) as { data?: CampaignWorkflowItem[] };
        const campaignCatalog: WorkflowCatalogItem[] = (listJson.data ?? []).map((workflow) => ({
          id: workflow.id,
          name: workflow.name,
          kind: "campaign",
          profileId: workflow.profileId,
          status: workflow.status,
          description: workflow.description ?? "Campaign workflow linked to campaign pipeline profile settings.",
          dependencies: workflow.dependencies,
        }));
        setCatalogWorkflow([...coreWorkflowCatalog, ...campaignCatalog]);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const saveIntegrations = async () => {
    if (selectedWorkflow?.kind !== "campaign") {
      return;
    }
    let parsed: unknown;
    if (integrationsMode === "cards") {
      parsed = buildIntegrationsPayloadFromModel(integrationsModel);
      setIntegrationsInput(JSON.stringify(parsed, null, 2));
    } else {
      try {
        parsed = JSON.parse(integrationsInput) as unknown;
      } catch {
        setError("Integrations JSON is invalid.");
        return;
      }
    }
    setIsSavingIntegrations(true);
    setError("");
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/integrations`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        },
      );
      if (!response.ok) {
        setError(`Failed to save integrations (${response.status}).`);
        return;
      }
      const json = (await response.json()) as { data?: CampaignWorkflowIntegrations };
      if (json.data) {
        setIntegrationsSnapshot(json.data);
      }
    } finally {
      setIsSavingIntegrations(false);
    }
  };

  const runExecution = async () => {
    if (selectedWorkflow?.kind !== "campaign") {
      return;
    }
    let parsed: unknown;
    if (executionMode === "cards") {
      let parsedPayload: Record<string, unknown> = {};
      try {
        parsedPayload = JSON.parse(executionModel.payloadJson) as Record<string, unknown>;
      } catch {
        setError("Execution payload JSON is invalid.");
        return;
      }
      parsed = {
        triggerType: executionModel.triggerType,
        payload: {
          ...parsedPayload,
          correlationId: executionModel.correlationId.trim() || undefined,
        },
      };
      setExecutionInput(JSON.stringify(parsed, null, 2));
    } else {
      try {
        parsed = JSON.parse(executionInput) as unknown;
      } catch {
        setError("Execution JSON is invalid.");
        return;
      }
    }
    const payload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/executions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    if (!response.ok) {
      setError(`Failed to run workflow execution (${response.status}).`);
      return;
    }
    const json = (await response.json()) as { data?: CampaignWorkflowExecution };
    if (json.data) {
      setExecutionResult(json.data);
      setRuns((prev) => [
        {
          runId: json.data?.id ?? crypto.randomUUID(),
          workflowId: selectedWorkflow.id,
          startedAt: json.data?.createdAt ?? new Date().toISOString(),
        },
        ...prev,
      ]);
      await loadExecutionHistory();
      await loadWorkflowEvents();
    }
  };

  const bootstrapSample = async () => {
    const sampleId = selectedSampleId.trim();
    if (!sampleId) {
      setError("Select a sample pipeline first.");
      return;
    }
    setIsBootstrappingSample(true);
    setError("");
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/campaign-pipelines/samples/${encodeURIComponent(sampleId)}/bootstrap`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      if (!response.ok) {
        setError(`Failed to bootstrap sample (${response.status}).`);
        return;
      }
      const json = (await response.json()) as { data?: { workflow?: { id?: string } } };
      const workflowId = json.data?.workflow?.id;
      if (workflowId) {
        setCatalogWorkflowId(workflowId);
      }
      const reload = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows`);
      if (reload.ok) {
        const listJson = (await reload.json()) as { data?: CampaignWorkflowItem[] };
        const campaignCatalog: WorkflowCatalogItem[] = (listJson.data ?? []).map((workflow) => ({
          id: workflow.id,
          name: workflow.name,
          kind: "campaign",
          profileId: workflow.profileId,
          status: workflow.status,
          description: workflow.description ?? "Campaign workflow linked to campaign pipeline profile settings.",
          dependencies: workflow.dependencies,
        }));
        setCatalogWorkflow([...coreWorkflowCatalog, ...campaignCatalog]);
      }
      await loadExecutionHistory();
      await loadWorkflowEvents();
      await loadSampleExecutions();
    } finally {
      setIsBootstrappingSample(false);
    }
  };

  const runSample = async () => {
    const sampleId = selectedSampleId.trim();
    if (!sampleId) {
      setError("Select a sample pipeline first.");
      return;
    }
    setIsRunningSample(true);
    setError("");
    try {
      let parsedIntegrationOverrides: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(sampleIntegrationsOverrideJson) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          parsedIntegrationOverrides = parsed as Record<string, unknown>;
        }
      } catch {
        setError("Sample integration overrides JSON is invalid.");
        return;
      }

      let parsedPayloadOverrides: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(samplePayloadOverrideJson) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          parsedPayloadOverrides = parsed as Record<string, unknown>;
        }
      } catch {
        setError("Sample payload overrides JSON is invalid.");
        return;
      }

      const response = await apiFetch(
        `${API_URL}/plugin/campaign-pipelines/samples/${encodeURIComponent(sampleId)}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            triggerType: sampleRunTriggerType,
            integrations: parsedIntegrationOverrides,
            payload: parsedPayloadOverrides,
          }),
        },
      );
      if (!response.ok) {
        setError(`Failed to run sample (${response.status}).`);
        return;
      }
      const json = (await response.json()) as {
        data?: {
          workflow?: { id?: string };
          execution?: CampaignWorkflowExecution;
        };
      };
      const workflowId = json.data?.workflow?.id;
      if (workflowId) {
        setCatalogWorkflowId(workflowId);
      }
      const execution = json.data?.execution;
      if (execution) {
        setExecutionResult(execution);
        setRuns((prev) => [
          {
            runId: execution.id,
            workflowId: execution.workflowId,
            startedAt: execution.createdAt,
          },
          ...prev,
        ]);
      }
      await loadExecutionHistory();
      await loadWorkflowEvents();
      await loadSampleExecutions();
    } finally {
      setIsRunningSample(false);
    }
  };

  const retryExecution = async (mode: "retry" | "resume") => {
    if (selectedWorkflow?.kind !== "campaign" || !selectedExecution) {
      return;
    }
    setIsRetryingExecution(true);
    setError("");
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/executions/${encodeURIComponent(selectedExecution.id)}/retry`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode }),
        },
      );
      if (!response.ok) {
        setError(`Failed to ${mode} execution (${response.status}).`);
        return;
      }
      const json = (await response.json()) as { data?: CampaignWorkflowExecution };
      if (json.data) {
        setExecutionResult(json.data);
      }
      await loadExecutionHistory();
      await loadWorkflowEvents();
    } finally {
      setIsRetryingExecution(false);
    }
  };

  const copyExecutionTrace = async () => {
    if (!selectedExecutionTrace) {
      return;
    }
    try {
      await navigator.clipboard.writeText(JSON.stringify(selectedExecutionTrace, null, 2));
      setError("");
    } catch {
      setError("Failed to copy execution trace.");
    }
  };

  const exportExecutionTrace = () => {
    if (!selectedExecutionTrace || !selectedExecution) {
      return;
    }
    try {
      const blob = new Blob([JSON.stringify(selectedExecutionTrace, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `workflow-trace-${selectedExecution.id}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setError("");
    } catch {
      setError("Failed to export execution trace.");
    }
  };

  const loadExecutionHistory = async () => {
    if (selectedWorkflow?.kind !== "campaign") {
      return;
    }
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/executions?limit=20`,
    );
    if (!response.ok) {
      return;
    }
    const json = (await response.json()) as { data?: CampaignWorkflowExecution[] };
    setExecutionHistory(json.data ?? []);
    if (json.data && json.data.length > 0 && selectedExecutionId === "all") {
      setSelectedExecutionId(json.data[0].id);
    }
  };

  const loadSampleExecutions = async () => {
    const sampleId = selectedSampleId.trim();
    const query = sampleId
      ? `?limit=20&sampleId=${encodeURIComponent(sampleId)}`
      : "?limit=20";
    const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/samples/runs${query}`);
    if (!response.ok) {
      return;
    }
    const json = (await response.json()) as { data?: CampaignWorkflowExecution[] };
    setSampleExecutionHistory(json.data ?? []);
  };

  const loadWorkflowEvents = async () => {
    if (selectedWorkflow?.kind !== "campaign") {
      return;
    }
    const response = await apiFetch(
      `${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/events?limit=50`,
    );
    if (!response.ok) {
      return;
    }
    const json = (await response.json()) as { data?: CampaignWorkflowEvent[] };
    setWorkflowEvents(json.data ?? []);
  };

  const runWorkflow = async () => {
    setIsRunning(true);
    setError("");

    try {
      if (selectedWorkflow?.kind === "campaign") {
        await runExecution();
      } else {
        if (workflowSimulationEnabled) {
          const result = await workflowProvider.execute({
            workflowId: catalogWorkflowId,
            input: coreWorkflowInputById[catalogWorkflowId] ?? { prompt: "Summarize this document" },
          });
          setRuns((prev) => [
            {
              runId: result.runId,
              workflowId: catalogWorkflowId,
              startedAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          return;
        }

        const sampleId = coreWorkflowToSampleId[catalogWorkflowId];
        if (!sampleId) {
          setError(
            "API-backed execution is the default. This core workflow has no sample binding yet. Choose a campaign workflow or enable simulation with VITE_WORKFLOW_SIMULATION_ENABLED=true.",
          );
          return;
        }

        const response = await apiFetch(
          `${API_URL}/plugin/campaign-pipelines/samples/${encodeURIComponent(sampleId)}/run`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              triggerType: "manual",
              payload: coreWorkflowInputById[catalogWorkflowId] ?? { prompt: "Summarize this document" },
            }),
          },
        );
        if (!response.ok) {
          setError(`Failed to run API-backed sample (${response.status}).`);
          return;
        }
        const json = (await response.json()) as {
          data?: {
            execution?: CampaignWorkflowExecution;
            workflow?: { id?: string };
          };
        };
        const execution = json.data?.execution;
        const workflowId = json.data?.workflow?.id ?? catalogWorkflowId;
        setRuns((prev) => [
          {
            runId: execution?.id ?? crypto.randomUUID(),
            workflowId,
            startedAt: execution?.createdAt ?? new Date().toISOString(),
          },
          ...prev,
        ]);
        await loadSampleExecutions();
      }
    } catch {
      setError("Failed to execute workflow.");
    } finally {
      setIsRunning(false);
    }
  };

  const openCampaignWorkflowBuilder = () => {
    if (selectedWorkflow?.kind !== "campaign" && campaignWorkflowCatalog.length > 0) {
      setCatalogWorkflowId(campaignWorkflowCatalog[0].id);
    }
    window.requestAnimationFrame(() => {
      campaignBuilderRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      window.setTimeout(() => {
        createNameInputRef.current?.focus();
        createNameInputRef.current?.select();
      }, 200);
    });
  };

  useEffect(() => {
    if (!autoRefresh || selectedWorkflow?.kind !== "campaign") {
      return;
    }
    const timer = setInterval(() => {
      void loadExecutionHistory();
      void loadWorkflowEvents();
    }, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, selectedWorkflow?.id, selectedWorkflow?.kind]);

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Workflow Runs"
        subtitle="Workflow catalog with API-backed execution, pipeline-connected orchestration, and manual run tracking."
        right={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={openCampaignWorkflowBuilder}
              className="rounded-2xl border border-brand-500 bg-white px-4 py-2 text-sm font-semibold text-brand-700 shadow-float dark:bg-slate-900 dark:text-brand-300"
            >
              Create Campaign Workflow
            </button>
            <button
              type="button"
              onClick={runWorkflow}
              disabled={isRunning}
              className="rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-60"
            >
              {isRunning ? "Running..." : "Run Workflow"}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Selected Workflow</h3>
          <select
            value={catalogWorkflowId}
            onChange={(event) => setCatalogWorkflowId(event.target.value)}
            className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            data-testid="workflow-catalog-select"
          >
            {catalogWorkflow.map((workflow) => (
              <option key={workflow.id} value={workflow.id}>
                {workflow.name}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">
          {selectedWorkflow?.description}
          </p>
          {selectedWorkflow?.kind === "campaign" && selectedCampaignCapability ? (
            <div className="mt-3 rounded-lg border border-surface-300 bg-white/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/60">
              <p className="font-semibold text-ink-900 dark:text-white">Campaign Capability Contract</p>
              <p className="mt-1 text-ink-600 dark:text-slate-300">
                settings: {selectedCampaignCapability.settingsSchema.schema} v{selectedCampaignCapability.settingsSchema.version}
              </p>
              <p className="mt-1 text-ink-600 dark:text-slate-300">
                triggers: {selectedCampaignCapability.triggers.length} • actions: {selectedCampaignCapability.actions.length} • health checks: {selectedCampaignCapability.healthChecks.length}
              </p>
            </div>
          ) : null}
          {selectedWorkflow?.kind === "core" && selectedAiCapability ? (
            <div className="mt-3 rounded-lg border border-surface-300 bg-white/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/60">
              <p className="font-semibold text-ink-900 dark:text-white">AI Capability Contract</p>
              <p className="mt-1 text-ink-600 dark:text-slate-300">
                settings: {selectedAiCapability.settingsSchema.schema} v{selectedAiCapability.settingsSchema.version}
              </p>
              <p className="mt-1 text-ink-600 dark:text-slate-300">
                triggers: {selectedAiCapability.triggers.length} • actions: {selectedAiCapability.actions.length}
              </p>
            </div>
          ) : null}
          {selectedWorkflow?.kind === "core" ? (
            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-900/20 dark:text-amber-200">
              <p>You are viewing a core workflow. Use Campaign Workflow Builder to create new workflows.</p>
              {campaignWorkflowCatalog.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setCatalogWorkflowId(campaignWorkflowCatalog[0].id)}
                  className="mt-2 rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Switch to Campaign Workflow
                </button>
              ) : null}
              <p className="mt-2 text-[11px]">
                Execution mode: {workflowSimulationEnabled ? "simulation (dev flag enabled)" : "API-backed (default)"}.
              </p>
            </div>
          ) : null}
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Total Runs</h3>
          <p className="mt-2 text-3xl font-bold text-ink-900 dark:text-white">{runs.length}</p>
        </SurfaceCard>

        <div ref={campaignBuilderRef}>
          <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Campaign Workflow Builder</h3>
          <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">
            Create campaign workflows here. Core workflows are predefined and cannot be created from this page.
          </p>
          <>
              <select
                value={selectedProfileId}
                onChange={(event) => setSelectedProfileId(event.target.value)}
                className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                data-testid="workflow-profile-select"
                disabled={!canCampaignList.data?.can}
              >
                {profiles.length === 0 ? <option value="">No profiles loaded</option> : null}
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name} ({profile.status})
                  </option>
                ))}
              </select>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  ref={createNameInputRef}
                  value={newWorkflowName}
                  onChange={(event) => setNewWorkflowName(event.target.value)}
                  className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="New workflow name"
                  data-testid="workflow-create-name"
                />
                <button
                  type="button"
                  onClick={() => void createWorkflow()}
                  disabled={isCreating || !canCampaignCreate.data?.can || profiles.length === 0}
                  className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                  data-testid="workflow-create"
                >
                  {isCreating ? "Creating..." : "Create Workflow"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/plugins/campaign-pipelines?profileId=${encodeURIComponent(selectedProfileId || "arc_default")}`)
                  }
                  className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Open Pipeline
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/plugins/campaign-pipelines/settings?profileId=${encodeURIComponent(selectedProfileId || "arc_default")}`)
                  }
                  className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Open Settings
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/plugins/webhooks")}
                  className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Webhooks
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/plugins/notifications")}
                  className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Notifications
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/plugins/cronjobs")}
                  className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cronjobs
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/plugins/approval-workflows")}
                  className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Approval
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/plugins/policy-engine")}
                  className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Rules
                </button>
              </div>
              {!canCampaignCreate.data?.can ? (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                  Missing permission: <code>campaign:create</code>
                </p>
              ) : null}
              {profiles.length === 0 ? (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                  No campaign profiles found. Activate campaign-pipelines plugin and verify access.
                </p>
              ) : null}
              {selectedWorkflow?.kind !== "campaign" ? (
                <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
                  Tip: select a campaign workflow in the top selector to edit integrations and run campaign executions.
                </p>
              ) : null}
              {selectedWorkflow?.kind === "campaign" ? (
              <div className="mt-3 rounded-lg border border-surface-300 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/70">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                  Sample Pipelines
                </p>
                <select
                  value={selectedSampleId}
                  onChange={(event) => setSelectedSampleId(event.target.value)}
                  className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  data-testid="workflow-sample-select"
                >
                  {samples.length === 0 ? <option value="">No samples loaded</option> : null}
                  {samples.map((sample) => (
                    <option key={sample.id} value={sample.id}>
                      {sample.name}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">
                  {(samples.find((sample) => sample.id === selectedSampleId)?.description ?? "Select a sample to bootstrap and run.")} 
                </p>
                {selectedSampleDetail ? (
                  <div className="mt-2 rounded-md border border-surface-200 bg-white/70 p-2 dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                      Composition
                    </p>
                    <p className="mt-1 text-[11px] text-ink-600 dark:text-slate-300">
                      plugins: {selectedSampleDetail.composition.pluginRefs.join(", ") || "none"}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-600 dark:text-slate-300">
                      integrations: {selectedSampleDetail.composition.integrationRefs.join(", ") || "none"}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-600 dark:text-slate-300">
                      trigger: {selectedSampleDetail.execution.triggerType}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {selectedSampleDetail.composition.dataFlow.slice(0, 3).map((edge) => (
                        <span
                          key={`sample-edge-${edge}`}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {edge}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2">
                      <label className="text-[11px] text-ink-600 dark:text-slate-300" htmlFor="workflow-sample-trigger">
                        Run trigger
                      </label>
                      <select
                        id="workflow-sample-trigger"
                        value={sampleRunTriggerType}
                        onChange={(event) => {
                          const next = event.target.value;
                          if (next === "manual" || next === "webhook" || next === "cron") {
                            setSampleRunTriggerType(next);
                          }
                        }}
                        className="w-full rounded-md border border-ink-200 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                        data-testid="workflow-sample-trigger"
                      >
                        <option value="manual">manual</option>
                        <option value="webhook">webhook</option>
                        <option value="cron">cron</option>
                      </select>
                      <label className="text-[11px] text-ink-600 dark:text-slate-300" htmlFor="workflow-sample-integrations-json">
                        Integration overrides (JSON)
                      </label>
                      <textarea
                        id="workflow-sample-integrations-json"
                        value={sampleIntegrationsOverrideJson}
                        onChange={(event) => setSampleIntegrationsOverrideJson(event.target.value)}
                        rows={3}
                        className="w-full rounded-md border border-ink-200 px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                        data-testid="workflow-sample-integrations-json"
                      />
                      <label className="text-[11px] text-ink-600 dark:text-slate-300" htmlFor="workflow-sample-payload-json">
                        Payload overrides (JSON)
                      </label>
                      <textarea
                        id="workflow-sample-payload-json"
                        value={samplePayloadOverrideJson}
                        onChange={(event) => setSamplePayloadOverrideJson(event.target.value)}
                        rows={3}
                        className="w-full rounded-md border border-ink-200 px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                        data-testid="workflow-sample-payload-json"
                      />
                    </div>
                  </div>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void bootstrapSample()}
                    disabled={isBootstrappingSample || !selectedSampleId}
                    className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    data-testid="workflow-sample-bootstrap"
                  >
                    {isBootstrappingSample ? "Bootstrapping..." : "Bootstrap Sample"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void runSample()}
                    disabled={isRunningSample || !selectedSampleId}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                    data-testid="workflow-sample-run"
                  >
                    {isRunningSample ? "Running Sample..." : "Run Sample"}
                  </button>
                </div>
              </div>
              ) : null}
          </>
          <h4 className="mt-3 text-sm font-semibold text-ink-900 dark:text-white">Last Run</h4>
          <p className="mt-2 break-all text-sm text-ink-700 dark:text-slate-200">
            {runs[0]?.runId ?? "No runs yet"}
          </p>
          </SurfaceCard>
        </div>
      </div>

      <SurfaceCard className="p-6">
        <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Workflow Catalog</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {catalogWorkflow.map((workflow) => (
            <div
              key={workflow.id}
              className="rounded-xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-900/40"
              data-testid="workflow-catalog-card"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">{workflow.name}</h3>
                <span
                  className={[
                    "rounded px-2 py-0.5 text-xs font-semibold",
                    workflow.kind === "campaign"
                      ? "bg-brand-100 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
                  ].join(" ")}
                >
                  {workflow.kind}
                </span>
              </div>
              {workflow.kind === "campaign" ? (
                <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">
                  profile: {workflow.profileId ?? "n/a"} • status: {workflow.status ?? "active"}
                </p>
              ) : null}
              <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">{workflow.description}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {workflow.dependencies.map((dependency) => (
                  <span
                    key={`${workflow.id}-${dependency}`}
                    className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {dependency}
                  </span>
                ))}
              </div>
              {workflow.kind === "campaign" && selectedCampaignCapability ? (
                <div className="mt-3 rounded-md border border-surface-200 bg-slate-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-900/70">
                  <p className="font-semibold text-ink-800 dark:text-slate-100">Connected capability schemas</p>
                  <p className="mt-1 text-ink-600 dark:text-slate-300">
                    {selectedCampaignCapability.settingsSchema.schema}
                  </p>
                  <p className="mt-1 text-ink-600 dark:text-slate-300">
                    {selectedCampaignCapability.actions.map((action) => action.key).join(", ")}
                  </p>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </SurfaceCard>

      {selectedWorkflow?.kind === "campaign" ? (
        <SurfaceCard className="p-6" data-testid="workflow-integrations-card">
          <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Workflow Integrations</h2>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Bind webhook trigger, notifications, cron schedule, approval flow, and policy rules in one workflow-scoped config.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setIntegrationsMode("cards")}
              className={[
                "rounded-lg px-3 py-1.5 text-xs font-medium",
                integrationsMode === "cards"
                  ? "bg-brand-500 text-white"
                  : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              ].join(" ")}
              data-testid="workflow-integrations-mode-cards"
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setIntegrationsMode("json")}
              className={[
                "rounded-lg px-3 py-1.5 text-xs font-medium",
                integrationsMode === "json"
                  ? "bg-brand-500 text-white"
                  : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              ].join(" ")}
              data-testid="workflow-integrations-mode-json"
            >
              JSON
            </button>
          </div>
          {campaignSettingsSchema ? (
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              schema: {campaignSettingsSchema.schema} v{campaignSettingsSchema.version}
            </p>
          ) : null}
          {integrationsMode === "cards" ? (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700">
                <span className="font-medium text-ink-800 dark:text-slate-100">Webhook (Trello)</span>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={integrationsModel.webhookEnabled}
                    onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, webhookEnabled: event.target.checked }))}
                  />
                  <span>Enabled</span>
                </div>
                <input
                  value={integrationsModel.webhookPath}
                  onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, webhookPath: event.target.value }))}
                  className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="/hooks/trello"
                />
              </label>
              <label className="rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700">
                <span className="font-medium text-ink-800 dark:text-slate-100">Notifications</span>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={integrationsModel.notificationsEnabled}
                    onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, notificationsEnabled: event.target.checked }))}
                  />
                  <span>Enabled</span>
                </div>
                <input
                  value={integrationsModel.notificationChannel}
                  onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, notificationChannel: event.target.value }))}
                  className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="trello_comment"
                />
              </label>
              <label className="rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700">
                <span className="font-medium text-ink-800 dark:text-slate-100">Cron</span>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={integrationsModel.cronEnabled}
                    onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, cronEnabled: event.target.checked }))}
                  />
                  <span>Enabled</span>
                </div>
                <input
                  value={integrationsModel.cronExpression}
                  onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, cronExpression: event.target.value }))}
                  className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="*/10 * * * *"
                />
              </label>
              <label className="rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700">
                <span className="font-medium text-ink-800 dark:text-slate-100">Approval</span>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={integrationsModel.approvalRequired}
                    onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, approvalRequired: event.target.checked }))}
                  />
                  <span>Required</span>
                </div>
                <input
                  value={integrationsModel.approvalWorkflowId}
                  onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, approvalWorkflowId: event.target.value }))}
                  className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="approval_workflow_id"
                />
              </label>
              <label className="rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700 md:col-span-2">
                <span className="font-medium text-ink-800 dark:text-slate-100">Rules</span>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={integrationsModel.rulesEnabled}
                    onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, rulesEnabled: event.target.checked }))}
                  />
                  <span>Enabled</span>
                </div>
                <input
                  value={integrationsModel.rulesPolicyId}
                  onChange={(event) => setIntegrationsModel((prev) => ({ ...prev, rulesPolicyId: event.target.value }))}
                  className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="policy_id"
                />
              </label>
            </div>
          ) : (
            <textarea
              value={integrationsInput}
              onChange={(event) => setIntegrationsInput(event.target.value)}
              className="mt-3 h-64 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
              data-testid="workflow-integrations-json"
            />
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void saveIntegrations()}
              disabled={isSavingIntegrations}
              className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              data-testid="workflow-integrations-save"
            >
              {isSavingIntegrations ? "Saving..." : "Save Integrations"}
            </button>
          </div>
          {integrationsSnapshot ? (
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Last updated: {new Date(integrationsSnapshot.updatedAt).toLocaleString()}
            </p>
          ) : null}
        </SurfaceCard>
      ) : null}

      {selectedWorkflow?.kind === "campaign" ? (
        <SurfaceCard className="p-6" data-testid="workflow-executions-card">
          <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Workflow Execution</h2>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Execute this workflow with current integration bindings and inspect deterministic outcomes.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setExecutionMode("cards")}
              className={[
                "rounded-lg px-3 py-1.5 text-xs font-medium",
                executionMode === "cards"
                  ? "bg-brand-500 text-white"
                  : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              ].join(" ")}
              data-testid="workflow-execution-mode-cards"
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setExecutionMode("json")}
              className={[
                "rounded-lg px-3 py-1.5 text-xs font-medium",
                executionMode === "json"
                  ? "bg-brand-500 text-white"
                  : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              ].join(" ")}
              data-testid="workflow-execution-mode-json"
            >
              JSON
            </button>
          </div>
          {campaignRunAction ? (
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              action: {campaignRunAction.inputSchema.schema} {"->"} {campaignRunAction.outputSchema.schema}
            </p>
          ) : null}
          {executionMode === "cards" ? (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="text-xs text-ink-600 dark:text-slate-300">
                Trigger Type
                <select
                  value={executionModel.triggerType}
                  onChange={(event) =>
                    setExecutionModel((prev) => ({
                      ...prev,
                      triggerType: event.target.value as WorkflowExecutionModel["triggerType"],
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="manual">manual</option>
                  <option value="webhook">webhook</option>
                  <option value="cron">cron</option>
                </select>
              </label>
              <label className="text-xs text-ink-600 dark:text-slate-300">
                Correlation ID
                <input
                  value={executionModel.correlationId}
                  onChange={(event) => setExecutionModel((prev) => ({ ...prev, correlationId: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="corr_..."
                />
              </label>
              <label className="text-xs text-ink-600 dark:text-slate-300 md:col-span-2">
                Payload JSON
                <textarea
                  value={executionModel.payloadJson}
                  onChange={(event) => setExecutionModel((prev) => ({ ...prev, payloadJson: event.target.value }))}
                  className="mt-1 h-24 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="{}"
                />
              </label>
            </div>
          ) : (
            <textarea
              value={executionInput}
              onChange={(event) => setExecutionInput(event.target.value)}
              className="mt-3 h-40 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
              data-testid="workflow-execution-json"
            />
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runExecution()}
              className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white"
              data-testid="workflow-execution-run"
            >
              Run Execution
            </button>
            <button
              type="button"
              onClick={() => void loadExecutionHistory()}
              className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              data-testid="workflow-execution-history-load"
            >
              Load History
            </button>
            <button
              type="button"
              onClick={() => void loadWorkflowEvents()}
              className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              data-testid="workflow-events-load"
            >
              Load Flow Logs
            </button>
            <button
              type="button"
              onClick={() => setAutoRefresh((prev) => !prev)}
              className={[
                "rounded-lg px-3 py-1.5 text-xs font-medium",
                autoRefresh
                  ? "border border-brand-500 bg-brand-500 text-white"
                  : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
              ].join(" ")}
              data-testid="workflow-events-auto-refresh"
            >
              {autoRefresh ? "Auto Refresh: On" : "Auto Refresh: Off"}
            </button>
            <button
              type="button"
              onClick={() => void retryExecution("retry")}
              disabled={!selectedExecution || selectedExecution.status !== "failed" || isRetryingExecution}
              className="rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              data-testid="workflow-execution-retry"
            >
              {isRetryingExecution ? "Retrying..." : "Retry Failed"}
            </button>
            <button
              type="button"
              onClick={() => void retryExecution("resume")}
              disabled={!selectedExecution || selectedExecution.status !== "paused" || isRetryingExecution}
              className="rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              data-testid="workflow-execution-resume"
            >
              {isRetryingExecution ? "Resuming..." : "Resume Paused"}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
            <select
              value={selectedExecutionId}
              onChange={(event) => setSelectedExecutionId(event.target.value)}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              data-testid="workflow-events-execution-filter"
            >
              <option value="all">All executions</option>
              {executionHistory.map((execution) => (
                <option key={execution.id} value={execution.id}>
                  {execution.id} ({execution.status})
                </option>
              ))}
            </select>
            <select
              value={eventFilter}
              onChange={(event) => setEventFilter(event.target.value as WorkflowEventFilter)}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              data-testid="workflow-events-type-filter"
            >
              <option value="all">All event types</option>
              <option value="step">Steps</option>
              <option value="action">Actions</option>
              <option value="created">Execution created</option>
            </select>
          </div>
          {executionResult ? (
            <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100" data-testid="workflow-execution-result">
              {JSON.stringify(executionResult, null, 2)}
            </pre>
          ) : null}
          {selectedExecution ? (
            <div
              className="mt-3 rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
              data-testid="workflow-execution-debug-panel"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-900 dark:text-white">Execution Debug Detail</h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyExecutionTrace()}
                    className="rounded-lg border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    data-testid="workflow-execution-copy-trace"
                  >
                    Copy Trace JSON
                  </button>
                  <button
                    type="button"
                    onClick={exportExecutionTrace}
                    className="rounded-lg border border-brand-500 bg-brand-500 px-2 py-1 text-xs font-medium text-white"
                    data-testid="workflow-execution-export-trace"
                  >
                    Export Trace JSON
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded bg-brand-100 px-2 py-0.5 font-semibold text-brand-700 dark:bg-brand-900/30 dark:text-brand-200">
                  {selectedExecution.status}
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {selectedExecution.triggerType}
                </span>
                <span className="text-ink-500 dark:text-slate-400">{selectedExecution.createdAt}</span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  events: {selectedExecutionEvents.length}
                </span>
              </div>
              {selectedExecution.pauseReason ? (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                  pause reason: {selectedExecution.pauseReason}
                </p>
              ) : null}
              <p className="mt-2 text-xs font-semibold text-ink-700 dark:text-slate-200">Payload</p>
              <pre
                className="mt-1 overflow-x-auto rounded-md bg-slate-950/95 p-2 text-[11px] text-slate-100"
                data-testid="workflow-execution-payload"
              >
                {JSON.stringify(selectedExecution.payload, null, 2)}
              </pre>
              <p className="mt-2 text-xs font-semibold text-ink-700 dark:text-slate-200">Actions</p>
              <pre
                className="mt-1 overflow-x-auto rounded-md bg-slate-950/95 p-2 text-[11px] text-slate-100"
                data-testid="workflow-execution-actions"
              >
                {JSON.stringify(selectedExecution.actions, null, 2)}
              </pre>
              <p className="mt-2 text-xs font-semibold text-ink-700 dark:text-slate-200">Events</p>
              <pre
                className="mt-1 max-h-56 overflow-auto rounded-md bg-slate-950/95 p-2 text-[11px] text-slate-100"
                data-testid="workflow-execution-events"
              >
                {JSON.stringify(selectedExecutionEvents, null, 2)}
              </pre>
            </div>
          ) : null}
          {executionHistory.length > 0 ? (
            <div className="mt-3 space-y-2" data-testid="workflow-execution-flow">
              {executionHistory.slice(0, 5).map((execution) => (
                <div key={execution.id} className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-brand-100 px-2 py-0.5 font-semibold text-brand-700 dark:bg-brand-900/30 dark:text-brand-200">
                      {execution.status}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {execution.triggerType}
                    </span>
                    <span className="text-ink-500 dark:text-slate-400">{execution.createdAt}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {execution.steps.map((step) => (
                      <span key={`${execution.id}-${step}`} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {step}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {sampleExecutionHistory.length > 0 ? (
            <div className="mt-3 rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-900 dark:text-white">Sample Runs</h3>
                <span className="text-xs text-ink-500 dark:text-slate-400">
                  {sampleExecutionHistory.length} tracked
                </span>
              </div>
              <div className="mt-2 overflow-x-auto" data-testid="workflow-sample-runs-table">
                <table className="min-w-full text-left text-xs text-ink-800 dark:text-slate-200">
                  <thead className="text-[11px] uppercase tracking-wide text-ink-500 dark:text-slate-400">
                    <tr>
                      <th className="px-2 py-1.5">Time</th>
                      <th className="px-2 py-1.5">Sample</th>
                      <th className="px-2 py-1.5">Workflow</th>
                      <th className="px-2 py-1.5">Status</th>
                      <th className="px-2 py-1.5">Execution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sampleExecutionHistory.slice(0, 8).map((execution) => (
                      <tr key={`sample-${execution.id}`} className="border-t border-surface-200 dark:border-slate-800">
                        <td className="px-2 py-1.5">{new Date(execution.createdAt).toLocaleString()}</td>
                        <td className="px-2 py-1.5">
                          {String(execution.payload.sampleId ?? "sample-pack")}
                        </td>
                        <td className="px-2 py-1.5">{execution.workflowName ?? execution.workflowId}</td>
                        <td className="px-2 py-1.5">{execution.status}</td>
                        <td className="px-2 py-1.5 break-all">{execution.id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          {timelineWithDiff.length > 0 ? (
            <WorkflowTimelinePanel
              title="Execution Timeline"
              events={workflowTimelineEvents}
              testId="workflow-events-timeline"
              renderDetails={(event) => (
                <div className="space-y-2">
                  <div className="text-xs text-ink-700 dark:text-slate-200">
                    {event.eventType === "workflow.execution.step" ? (
                      <p>step: {String(event.payload.step ?? "unknown")}</p>
                    ) : event.eventType.startsWith("workflow.step.") ? (
                      <p>step: {String(event.payload.step ?? "unknown")}</p>
                    ) : event.eventType === "workflow.execution.action" || event.eventType === "workflow.action.dispatched" ? (
                      <p>action: {String((event.payload.action as { type?: string } | undefined)?.type ?? "unknown")}</p>
                    ) : (
                      <p>execution: {String(event.payload.executionId ?? "unknown")}</p>
                    )}
                  </div>
                  {event.diff.added.length + event.diff.changed.length + event.diff.removed.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5" data-testid="workflow-event-diff">
                      {event.diff.added.slice(0, 6).map((key) => (
                        <span
                          key={`${event.id}-add-${key}`}
                          className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                        >
                          +{key}
                        </span>
                      ))}
                      {event.diff.changed.slice(0, 6).map((key) => (
                        <span
                          key={`${event.id}-chg-${key}`}
                          className="rounded bg-amber-100 px-2 py-0.5 text-[11px] text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                        >
                          ~{key}
                        </span>
                      ))}
                      {event.diff.removed.slice(0, 6).map((key) => (
                        <span
                          key={`${event.id}-del-${key}`}
                          className="rounded bg-rose-100 px-2 py-0.5 text-[11px] text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                        >
                          -{key}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            />
          ) : null}
        </SurfaceCard>
      ) : null}

      <SurfaceCard className="p-6">
        <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Recent Runs</h2>
        {error ? <p className="mt-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p> : null}
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
            <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Workflow</th>
                <th className="px-3 py-2">Run ID</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 ? (
                <tr className="border-t border-surface-200 dark:border-slate-800">
                  <td className="px-3 py-4 text-ink-500 dark:text-slate-400" colSpan={3}>
                    No workflow runs yet. Use the "Run Workflow" button to start.
                  </td>
                </tr>
              ) : (
                runs.slice(0, 12).map((run) => (
                  <tr key={run.runId} className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-3 py-3">{new Date(run.startedAt).toLocaleString()}</td>
                    <td className="px-3 py-3">{run.workflowId}</td>
                    <td className="px-3 py-3 break-all">{run.runId}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
};
