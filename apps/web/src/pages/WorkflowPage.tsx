import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { PluginCapabilityDescriptor } from "@shared";
import { buildWorkflowProvider } from "../workflows/workflowProvider";
import { useLogStore } from "../logging/LogStore";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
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

type WorkflowEventFilter = "all" | "step" | "action" | "created";
type WorkflowEditorMode = "cards" | "json";
type EventPayloadDiff = {
  added: string[];
  changed: string[];
  removed: string[];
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

export const WorkflowPage = () => {
  const { pushLog } = useLogStore();
  const navigate = useNavigate();
  const workflowProvider = useMemo(() => buildWorkflowProvider(pushLog), [pushLog]);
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
  const selectedWorkflow = catalogWorkflow.find((workflow) => workflow.id === catalogWorkflowId) ?? null;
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
        return event.eventType === "workflow.execution.step";
      }
      if (eventFilter === "action") {
        return event.eventType === "workflow.execution.action";
      }
      return event.eventType === "workflow.execution.created";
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
        const coreInputByWorkflow: Record<string, Record<string, unknown>> = {
          "summarize-contract": { prompt: "Summarize this document" },
          "change-release": { changeId: "chg-001", riskLevel: "high", environment: "production" },
          "incident-recovery": { incidentId: "inc-001", severity: "critical", runbook: "restore-service" },
          "access-offboarding": { batchId: "offboard-001", source: "hr_event" },
          "marketing-compliance-broadcast": { campaignId: "cmp-001", region: "uk", channel: "social" },
          "vendor-asset-ingest-enrichment": { sourceConnector: "canto", assetBatchId: "asset-001" },
          "creative-optimization-loop": { campaignId: "cmp-001", period: "weekly" },
        };
        const result = await workflowProvider.execute({
          workflowId: catalogWorkflowId,
          input: coreInputByWorkflow[catalogWorkflowId] ?? { prompt: "Summarize this document" },
        });
        setRuns((prev) => [
          {
            runId: result.runId,
            workflowId: catalogWorkflowId,
            startedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
    } catch {
      setError("Failed to execute workflow.");
    } finally {
      setIsRunning(false);
    }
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
        subtitle="Workflow catalog with pipeline-connected orchestration and manual run tracking."
        right={
          <button
            type="button"
            onClick={runWorkflow}
            disabled={isRunning}
            className="rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-60"
          >
            {isRunning ? "Running..." : "Run Workflow"}
          </button>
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
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Total Runs</h3>
          <p className="mt-2 text-3xl font-bold text-ink-900 dark:text-white">{runs.length}</p>
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Pipeline Link</h3>
          {selectedWorkflow?.kind === "campaign" ? (
            <>
              <select
                value={selectedProfileId}
                onChange={(event) => setSelectedProfileId(event.target.value)}
                className="mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                data-testid="workflow-profile-select"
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
                  value={newWorkflowName}
                  onChange={(event) => setNewWorkflowName(event.target.value)}
                  className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="New workflow name"
                  data-testid="workflow-create-name"
                />
                <button
                  type="button"
                  onClick={() => void createWorkflow()}
                  disabled={isCreating}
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
            </>
          ) : null}
          <h4 className="mt-3 text-sm font-semibold text-ink-900 dark:text-white">Last Run</h4>
          <p className="mt-2 break-all text-sm text-ink-700 dark:text-slate-200">
            {runs[0]?.runId ?? "No runs yet"}
          </p>
        </SurfaceCard>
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
          {timelineWithDiff.length > 0 ? (
            <div className="mt-3 space-y-2" data-testid="workflow-events-timeline">
              {timelineWithDiff.map(({ event, diff }) => (
                <div key={event.id} className="rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {event.eventType}
                    </span>
                    <span className="text-ink-500 dark:text-slate-400">{event.createdAt}</span>
                  </div>
                  <div className="mt-2 text-xs text-ink-700 dark:text-slate-200">
                    {event.eventType === "workflow.execution.step" ? (
                      <p>step: {String(event.payload.step ?? "unknown")}</p>
                    ) : event.eventType === "workflow.execution.action" ? (
                      <p>action: {String((event.payload.action as { type?: string } | undefined)?.type ?? "unknown")}</p>
                    ) : (
                      <p>execution: {String(event.payload.executionId ?? "unknown")}</p>
                    )}
                  </div>
                  {diff.added.length + diff.changed.length + diff.removed.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5" data-testid="workflow-event-diff">
                      {diff.added.slice(0, 6).map((key) => (
                        <span
                          key={`${event.id}-add-${key}`}
                          className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                        >
                          +{key}
                        </span>
                      ))}
                      {diff.changed.slice(0, 6).map((key) => (
                        <span
                          key={`${event.id}-chg-${key}`}
                          className="rounded bg-amber-100 px-2 py-0.5 text-[11px] text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                        >
                          ~{key}
                        </span>
                      ))}
                      {diff.removed.slice(0, 6).map((key) => (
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
              ))}
            </div>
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
