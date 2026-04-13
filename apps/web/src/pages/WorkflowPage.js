import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCan } from "@refinedev/core";
import { useNavigate } from "react-router-dom";
import { buildWorkflowProvider } from "../workflows/workflowProvider";
import { useLogStore } from "../logging/LogStore";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
import { WorkflowTimelinePanel } from "../components/WorkflowTimelinePanel";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
const computeEventPayloadDiff = (previous, current) => {
    if (!previous) {
        return {
            added: Object.keys(current),
            changed: [],
            removed: [],
        };
    }
    const added = [];
    const changed = [];
    const removed = [];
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
const coreWorkflowCatalog = [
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
const coreWorkflowInputById = {
    "summarize-contract": { prompt: "Summarize this document" },
    "change-release": { changeId: "chg-001", riskLevel: "high", environment: "production" },
    "incident-recovery": { incidentId: "inc-001", severity: "critical", runbook: "restore-service" },
    "access-offboarding": { batchId: "offboard-001", source: "hr_event" },
    "marketing-compliance-broadcast": { campaignId: "cmp-001", region: "uk", channel: "social" },
    "vendor-asset-ingest-enrichment": { sourceConnector: "canto", assetBatchId: "asset-001" },
    "creative-optimization-loop": { campaignId: "cmp-001", period: "weekly" },
};
const coreWorkflowToSampleId = {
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
    const [runs, setRuns] = useState([]);
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState("");
    const [catalogWorkflow, setCatalogWorkflow] = useState(coreWorkflowCatalog);
    const [catalogWorkflowId, setCatalogWorkflowId] = useState(coreWorkflowCatalog[0]?.id ?? "summarize-contract");
    const [profiles, setProfiles] = useState([]);
    const [selectedProfileId, setSelectedProfileId] = useState("");
    const [newWorkflowName, setNewWorkflowName] = useState("ARC Campaign Workflow");
    const [isCreating, setIsCreating] = useState(false);
    const [integrationsMode, setIntegrationsMode] = useState("cards");
    const [executionMode, setExecutionMode] = useState("cards");
    const [integrationsInput, setIntegrationsInput] = useState(JSON.stringify({
        webhook: null,
        notifications: null,
        cron: null,
        approval: null,
        rules: null,
    }, null, 2));
    const [integrationsModel, setIntegrationsModel] = useState({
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
    const [integrationsSnapshot, setIntegrationsSnapshot] = useState(null);
    const [isSavingIntegrations, setIsSavingIntegrations] = useState(false);
    const [executionInput, setExecutionInput] = useState(JSON.stringify({
        triggerType: "manual",
        payload: {},
    }, null, 2));
    const [executionModel, setExecutionModel] = useState({
        triggerType: "manual",
        correlationId: "",
        payloadJson: "{}",
    });
    const [executionResult, setExecutionResult] = useState(null);
    const [executionHistory, setExecutionHistory] = useState([]);
    const [workflowEvents, setWorkflowEvents] = useState([]);
    const [selectedExecutionId, setSelectedExecutionId] = useState("all");
    const [eventFilter, setEventFilter] = useState("all");
    const [autoRefresh, setAutoRefresh] = useState(false);
    const [isRetryingExecution, setIsRetryingExecution] = useState(false);
    const [capabilityMap, setCapabilityMap] = useState({});
    const [samples, setSamples] = useState([]);
    const [selectedSampleId, setSelectedSampleId] = useState("");
    const [selectedSampleDetail, setSelectedSampleDetail] = useState(null);
    const [sampleRunTriggerType, setSampleRunTriggerType] = useState("manual");
    const [sampleIntegrationsOverrideJson, setSampleIntegrationsOverrideJson] = useState("{}");
    const [samplePayloadOverrideJson, setSamplePayloadOverrideJson] = useState("{}");
    const [sampleExecutionHistory, setSampleExecutionHistory] = useState([]);
    const [isBootstrappingSample, setIsBootstrappingSample] = useState(false);
    const [isRunningSample, setIsRunningSample] = useState(false);
    const campaignBuilderRef = useRef(null);
    const createNameInputRef = useRef(null);
    const selectedWorkflow = catalogWorkflow.find((workflow) => workflow.id === catalogWorkflowId) ?? null;
    const campaignWorkflowCatalog = useMemo(() => catalogWorkflow.filter((workflow) => workflow.kind === "campaign"), [catalogWorkflow]);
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
            return (event.eventType === "workflow.execution.created" ||
                event.eventType === "trigger.received" ||
                event.eventType.startsWith("workflow.run."));
        });
        return [...byType].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }, [workflowEvents, selectedExecutionId, eventFilter]);
    const selectedExecution = selectedExecutionId === "all"
        ? executionHistory[0] ?? null
        : executionHistory.find((execution) => execution.id === selectedExecutionId) ?? null;
    const selectedExecutionEvents = useMemo(() => {
        if (!selectedExecution) {
            return [];
        }
        return filteredWorkflowEvents.filter((event) => String(event.payload.executionId ?? "") === selectedExecution.id);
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
        const previousByExecution = new Map();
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
    const workflowTimelineEvents = useMemo(() => timelineWithDiff.map(({ event, diff }) => ({
        id: event.id,
        eventType: event.eventType,
        createdAt: event.createdAt,
        stepId: event.payload.step == null ? null : String(event.payload.step),
        correlationId: event.payload.correlationId == null ? null : String(event.payload.correlationId),
        payload: event.payload,
        diff,
    })), [timelineWithDiff]);
    const buildIntegrationsPayloadFromModel = (model) => ({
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
            const json = (await response.json());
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
            const json = (await response.json());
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
            const json = (await response.json());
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
            const json = (await response.json());
            const nextMap = {};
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
            const json = (await response.json());
            const campaignCatalog = (json.data ?? []).map((workflow) => ({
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
            const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/integrations`);
            if (!response.ok) {
                return;
            }
            const json = (await response.json());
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
                webhookPath: String(normalized.webhook?.path ?? ""),
                notificationsEnabled: Boolean(normalized.notifications),
                notificationChannel: String(normalized.notifications?.channel ?? "trello_comment"),
                cronEnabled: Boolean(normalized.cron),
                cronExpression: String(normalized.cron?.expression ?? ""),
                approvalRequired: Boolean(normalized.approval?.required),
                approvalWorkflowId: String(normalized.approval?.workflowId ?? ""),
                rulesEnabled: Boolean(normalized.rules),
                rulesPolicyId: String(normalized.rules?.policyId ?? ""),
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
            const json = (await response.json());
            if (json.data?.id) {
                setCatalogWorkflowId(json.data.id);
            }
            const reload = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows`);
            if (reload.ok) {
                const listJson = (await reload.json());
                const campaignCatalog = (listJson.data ?? []).map((workflow) => ({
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
        }
        finally {
            setIsCreating(false);
        }
    };
    const saveIntegrations = async () => {
        if (selectedWorkflow?.kind !== "campaign") {
            return;
        }
        let parsed;
        if (integrationsMode === "cards") {
            parsed = buildIntegrationsPayloadFromModel(integrationsModel);
            setIntegrationsInput(JSON.stringify(parsed, null, 2));
        }
        else {
            try {
                parsed = JSON.parse(integrationsInput);
            }
            catch {
                setError("Integrations JSON is invalid.");
                return;
            }
        }
        setIsSavingIntegrations(true);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/integrations`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(parsed),
            });
            if (!response.ok) {
                setError(`Failed to save integrations (${response.status}).`);
                return;
            }
            const json = (await response.json());
            if (json.data) {
                setIntegrationsSnapshot(json.data);
            }
        }
        finally {
            setIsSavingIntegrations(false);
        }
    };
    const runExecution = async () => {
        if (selectedWorkflow?.kind !== "campaign") {
            return;
        }
        let parsed;
        if (executionMode === "cards") {
            let parsedPayload = {};
            try {
                parsedPayload = JSON.parse(executionModel.payloadJson);
            }
            catch {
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
        }
        else {
            try {
                parsed = JSON.parse(executionInput);
            }
            catch {
                setError("Execution JSON is invalid.");
                return;
            }
        }
        const payload = parsed && typeof parsed === "object" ? parsed : {};
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/executions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        if (!response.ok) {
            setError(`Failed to run workflow execution (${response.status}).`);
            return;
        }
        const json = (await response.json());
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
            const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/samples/${encodeURIComponent(sampleId)}/bootstrap`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            });
            if (!response.ok) {
                setError(`Failed to bootstrap sample (${response.status}).`);
                return;
            }
            const json = (await response.json());
            const workflowId = json.data?.workflow?.id;
            if (workflowId) {
                setCatalogWorkflowId(workflowId);
            }
            const reload = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows`);
            if (reload.ok) {
                const listJson = (await reload.json());
                const campaignCatalog = (listJson.data ?? []).map((workflow) => ({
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
        }
        finally {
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
            let parsedIntegrationOverrides = {};
            try {
                const parsed = JSON.parse(sampleIntegrationsOverrideJson);
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                    parsedIntegrationOverrides = parsed;
                }
            }
            catch {
                setError("Sample integration overrides JSON is invalid.");
                return;
            }
            let parsedPayloadOverrides = {};
            try {
                const parsed = JSON.parse(samplePayloadOverrideJson);
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                    parsedPayloadOverrides = parsed;
                }
            }
            catch {
                setError("Sample payload overrides JSON is invalid.");
                return;
            }
            const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/samples/${encodeURIComponent(sampleId)}/run`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    triggerType: sampleRunTriggerType,
                    integrations: parsedIntegrationOverrides,
                    payload: parsedPayloadOverrides,
                }),
            });
            if (!response.ok) {
                setError(`Failed to run sample (${response.status}).`);
                return;
            }
            const json = (await response.json());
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
        }
        finally {
            setIsRunningSample(false);
        }
    };
    const retryExecution = async (mode) => {
        if (selectedWorkflow?.kind !== "campaign" || !selectedExecution) {
            return;
        }
        setIsRetryingExecution(true);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/executions/${encodeURIComponent(selectedExecution.id)}/retry`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode }),
            });
            if (!response.ok) {
                setError(`Failed to ${mode} execution (${response.status}).`);
                return;
            }
            const json = (await response.json());
            if (json.data) {
                setExecutionResult(json.data);
            }
            await loadExecutionHistory();
            await loadWorkflowEvents();
        }
        finally {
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
        }
        catch {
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
        }
        catch {
            setError("Failed to export execution trace.");
        }
    };
    const loadExecutionHistory = async () => {
        if (selectedWorkflow?.kind !== "campaign") {
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/executions?limit=20`);
        if (!response.ok) {
            return;
        }
        const json = (await response.json());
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
        const json = (await response.json());
        setSampleExecutionHistory(json.data ?? []);
    };
    const loadWorkflowEvents = async () => {
        if (selectedWorkflow?.kind !== "campaign") {
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/workflows/${encodeURIComponent(selectedWorkflow.id)}/events?limit=50`);
        if (!response.ok) {
            return;
        }
        const json = (await response.json());
        setWorkflowEvents(json.data ?? []);
    };
    const runWorkflow = async () => {
        setIsRunning(true);
        setError("");
        try {
            if (selectedWorkflow?.kind === "campaign") {
                await runExecution();
            }
            else {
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
                    setError("API-backed execution is the default. This core workflow has no sample binding yet. Choose a campaign workflow or enable simulation with VITE_WORKFLOW_SIMULATION_ENABLED=true.");
                    return;
                }
                const response = await apiFetch(`${API_URL}/plugin/campaign-pipelines/samples/${encodeURIComponent(sampleId)}/run`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        triggerType: "manual",
                        payload: coreWorkflowInputById[catalogWorkflowId] ?? { prompt: "Summarize this document" },
                    }),
                });
                if (!response.ok) {
                    setError(`Failed to run API-backed sample (${response.status}).`);
                    return;
                }
                const json = (await response.json());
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
        }
        catch {
            setError("Failed to execute workflow.");
        }
        finally {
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
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Workflow Runs", subtitle: "Workflow catalog with API-backed execution, pipeline-connected orchestration, and manual run tracking.", right: _jsxs("div", { className: "flex flex-wrap items-center justify-center gap-2", children: [_jsx("button", { type: "button", onClick: openCampaignWorkflowBuilder, className: "rounded-2xl border border-brand-500 bg-white px-4 py-2 text-sm font-semibold text-brand-700 shadow-float dark:bg-slate-900 dark:text-brand-300", children: "Create Campaign Workflow" }), _jsx("button", { type: "button", onClick: runWorkflow, disabled: isRunning, className: "rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-60", children: isRunning ? "Running..." : "Run Workflow" })] }) }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-3", children: [_jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Selected Workflow" }), _jsx("select", { value: catalogWorkflowId, onChange: (event) => setCatalogWorkflowId(event.target.value), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-catalog-select", children: catalogWorkflow.map((workflow) => (_jsx("option", { value: workflow.id, children: workflow.name }, workflow.id))) }), _jsx("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: selectedWorkflow?.description }), selectedWorkflow?.kind === "campaign" && selectedCampaignCapability ? (_jsxs("div", { className: "mt-3 rounded-lg border border-surface-300 bg-white/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/60", children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: "Campaign Capability Contract" }), _jsxs("p", { className: "mt-1 text-ink-600 dark:text-slate-300", children: ["settings: ", selectedCampaignCapability.settingsSchema.schema, " v", selectedCampaignCapability.settingsSchema.version] }), _jsxs("p", { className: "mt-1 text-ink-600 dark:text-slate-300", children: ["triggers: ", selectedCampaignCapability.triggers.length, " \u2022 actions: ", selectedCampaignCapability.actions.length, " \u2022 health checks: ", selectedCampaignCapability.healthChecks.length] })] })) : null, selectedWorkflow?.kind === "core" && selectedAiCapability ? (_jsxs("div", { className: "mt-3 rounded-lg border border-surface-300 bg-white/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/60", children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: "AI Capability Contract" }), _jsxs("p", { className: "mt-1 text-ink-600 dark:text-slate-300", children: ["settings: ", selectedAiCapability.settingsSchema.schema, " v", selectedAiCapability.settingsSchema.version] }), _jsxs("p", { className: "mt-1 text-ink-600 dark:text-slate-300", children: ["triggers: ", selectedAiCapability.triggers.length, " \u2022 actions: ", selectedAiCapability.actions.length] })] })) : null, selectedWorkflow?.kind === "core" ? (_jsxs("div", { className: "mt-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-900/20 dark:text-amber-200", children: [_jsx("p", { children: "You are viewing a core workflow. Use Campaign Workflow Builder to create new workflows." }), campaignWorkflowCatalog.length > 0 ? (_jsx("button", { type: "button", onClick: () => setCatalogWorkflowId(campaignWorkflowCatalog[0].id), className: "mt-2 rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white", children: "Switch to Campaign Workflow" })) : null, _jsxs("p", { className: "mt-2 text-[11px]", children: ["Execution mode: ", workflowSimulationEnabled ? "simulation (dev flag enabled)" : "API-backed (default)", "."] })] })) : null] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Total Runs" }), _jsx("p", { className: "mt-2 text-3xl font-bold text-ink-900 dark:text-white", children: runs.length })] }), _jsx("div", { ref: campaignBuilderRef, children: _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h3", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Campaign Workflow Builder" }), _jsx("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: "Create campaign workflows here. Core workflows are predefined and cannot be created from this page." }), _jsxs(_Fragment, { children: [_jsxs("select", { value: selectedProfileId, onChange: (event) => setSelectedProfileId(event.target.value), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-profile-select", disabled: !canCampaignList.data?.can, children: [profiles.length === 0 ? _jsx("option", { value: "", children: "No profiles loaded" }) : null, profiles.map((profile) => (_jsxs("option", { value: profile.id, children: [profile.name, " (", profile.status, ")"] }, profile.id)))] }), _jsxs("div", { className: "mt-2 flex flex-wrap gap-2", children: [_jsx("input", { ref: createNameInputRef, value: newWorkflowName, onChange: (event) => setNewWorkflowName(event.target.value), className: "w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "New workflow name", "data-testid": "workflow-create-name" }), _jsx("button", { type: "button", onClick: () => void createWorkflow(), disabled: isCreating || !canCampaignCreate.data?.can || profiles.length === 0, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60", "data-testid": "workflow-create", children: isCreating ? "Creating..." : "Create Workflow" }), _jsx("button", { type: "button", onClick: () => navigate(`/plugins/campaign-pipelines?profileId=${encodeURIComponent(selectedProfileId || "arc_default")}`), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Open Pipeline" }), _jsx("button", { type: "button", onClick: () => navigate(`/plugins/campaign-pipelines/settings?profileId=${encodeURIComponent(selectedProfileId || "arc_default")}`), className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white", children: "Open Settings" }), _jsx("button", { type: "button", onClick: () => navigate("/plugins/webhooks"), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Webhooks" }), _jsx("button", { type: "button", onClick: () => navigate("/plugins/notifications"), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Notifications" }), _jsx("button", { type: "button", onClick: () => navigate("/plugins/cronjobs"), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Cronjobs" }), _jsx("button", { type: "button", onClick: () => navigate("/plugins/approval-workflows"), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Approval" }), _jsx("button", { type: "button", onClick: () => navigate("/plugins/policy-engine"), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Rules" })] }), !canCampaignCreate.data?.can ? (_jsxs("p", { className: "mt-2 text-xs text-amber-700 dark:text-amber-300", children: ["Missing permission: ", _jsx("code", { children: "campaign:create" })] })) : null, profiles.length === 0 ? (_jsx("p", { className: "mt-2 text-xs text-amber-700 dark:text-amber-300", children: "No campaign profiles found. Activate campaign-pipelines plugin and verify access." })) : null, selectedWorkflow?.kind !== "campaign" ? (_jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: "Tip: select a campaign workflow in the top selector to edit integrations and run campaign executions." })) : null, selectedWorkflow?.kind === "campaign" ? (_jsxs("div", { className: "mt-3 rounded-lg border border-surface-300 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/70", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Sample Pipelines" }), _jsxs("select", { value: selectedSampleId, onChange: (event) => setSelectedSampleId(event.target.value), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-sample-select", children: [samples.length === 0 ? _jsx("option", { value: "", children: "No samples loaded" }) : null, samples.map((sample) => (_jsx("option", { value: sample.id, children: sample.name }, sample.id)))] }), _jsx("p", { className: "mt-2 text-xs text-ink-600 dark:text-slate-300", children: (samples.find((sample) => sample.id === selectedSampleId)?.description ?? "Select a sample to bootstrap and run.") }), selectedSampleDetail ? (_jsxs("div", { className: "mt-2 rounded-md border border-surface-200 bg-white/70 p-2 dark:border-slate-700 dark:bg-slate-900/60", children: [_jsx("p", { className: "text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Composition" }), _jsxs("p", { className: "mt-1 text-[11px] text-ink-600 dark:text-slate-300", children: ["plugins: ", selectedSampleDetail.composition.pluginRefs.join(", ") || "none"] }), _jsxs("p", { className: "mt-1 text-[11px] text-ink-600 dark:text-slate-300", children: ["integrations: ", selectedSampleDetail.composition.integrationRefs.join(", ") || "none"] }), _jsxs("p", { className: "mt-1 text-[11px] text-ink-600 dark:text-slate-300", children: ["trigger: ", selectedSampleDetail.execution.triggerType] }), _jsx("div", { className: "mt-1 flex flex-wrap gap-1", children: selectedSampleDetail.composition.dataFlow.slice(0, 3).map((edge) => (_jsx("span", { className: "rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: edge }, `sample-edge-${edge}`))) }), _jsxs("div", { className: "mt-2 grid grid-cols-1 gap-2", children: [_jsx("label", { className: "text-[11px] text-ink-600 dark:text-slate-300", htmlFor: "workflow-sample-trigger", children: "Run trigger" }), _jsxs("select", { id: "workflow-sample-trigger", value: sampleRunTriggerType, onChange: (event) => {
                                                                        const next = event.target.value;
                                                                        if (next === "manual" || next === "webhook" || next === "cron") {
                                                                            setSampleRunTriggerType(next);
                                                                        }
                                                                    }, className: "w-full rounded-md border border-ink-200 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-sample-trigger", children: [_jsx("option", { value: "manual", children: "manual" }), _jsx("option", { value: "webhook", children: "webhook" }), _jsx("option", { value: "cron", children: "cron" })] }), _jsx("label", { className: "text-[11px] text-ink-600 dark:text-slate-300", htmlFor: "workflow-sample-integrations-json", children: "Integration overrides (JSON)" }), _jsx("textarea", { id: "workflow-sample-integrations-json", value: sampleIntegrationsOverrideJson, onChange: (event) => setSampleIntegrationsOverrideJson(event.target.value), rows: 3, className: "w-full rounded-md border border-ink-200 px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-sample-integrations-json" }), _jsx("label", { className: "text-[11px] text-ink-600 dark:text-slate-300", htmlFor: "workflow-sample-payload-json", children: "Payload overrides (JSON)" }), _jsx("textarea", { id: "workflow-sample-payload-json", value: samplePayloadOverrideJson, onChange: (event) => setSamplePayloadOverrideJson(event.target.value), rows: 3, className: "w-full rounded-md border border-ink-200 px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-sample-payload-json" })] })] })) : null, _jsxs("div", { className: "mt-2 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void bootstrapSample(), disabled: isBootstrappingSample || !selectedSampleId, className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", "data-testid": "workflow-sample-bootstrap", children: isBootstrappingSample ? "Bootstrapping..." : "Bootstrap Sample" }), _jsx("button", { type: "button", onClick: () => void runSample(), disabled: isRunningSample || !selectedSampleId, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60", "data-testid": "workflow-sample-run", children: isRunningSample ? "Running Sample..." : "Run Sample" })] })] })) : null] }), _jsx("h4", { className: "mt-3 text-sm font-semibold text-ink-900 dark:text-white", children: "Last Run" }), _jsx("p", { className: "mt-2 break-all text-sm text-ink-700 dark:text-slate-200", children: runs[0]?.runId ?? "No runs yet" })] }) })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Workflow Catalog" }), _jsx("div", { className: "mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2", children: catalogWorkflow.map((workflow) => (_jsxs("div", { className: "rounded-xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-900/40", "data-testid": "workflow-catalog-card", children: [_jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: workflow.name }), _jsx("span", { className: [
                                                "rounded px-2 py-0.5 text-xs font-semibold",
                                                workflow.kind === "campaign"
                                                    ? "bg-brand-100 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200"
                                                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
                                            ].join(" "), children: workflow.kind })] }), workflow.kind === "campaign" ? (_jsxs("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: ["profile: ", workflow.profileId ?? "n/a", " \u2022 status: ", workflow.status ?? "active"] })) : null, _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: workflow.description }), _jsx("div", { className: "mt-2 flex flex-wrap gap-1.5", children: workflow.dependencies.map((dependency) => (_jsx("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: dependency }, `${workflow.id}-${dependency}`))) }), workflow.kind === "campaign" && selectedCampaignCapability ? (_jsxs("div", { className: "mt-3 rounded-md border border-surface-200 bg-slate-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-900/70", children: [_jsx("p", { className: "font-semibold text-ink-800 dark:text-slate-100", children: "Connected capability schemas" }), _jsx("p", { className: "mt-1 text-ink-600 dark:text-slate-300", children: selectedCampaignCapability.settingsSchema.schema }), _jsx("p", { className: "mt-1 text-ink-600 dark:text-slate-300", children: selectedCampaignCapability.actions.map((action) => action.key).join(", ") })] })) : null] }, workflow.id))) })] }), selectedWorkflow?.kind === "campaign" ? (_jsxs(SurfaceCard, { className: "p-6", "data-testid": "workflow-integrations-card", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Workflow Integrations" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Bind webhook trigger, notifications, cron schedule, approval flow, and policy rules in one workflow-scoped config." }), _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", onClick: () => setIntegrationsMode("cards"), className: [
                                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                                    integrationsMode === "cards"
                                        ? "bg-brand-500 text-white"
                                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                ].join(" "), "data-testid": "workflow-integrations-mode-cards", children: "Cards" }), _jsx("button", { type: "button", onClick: () => setIntegrationsMode("json"), className: [
                                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                                    integrationsMode === "json"
                                        ? "bg-brand-500 text-white"
                                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                ].join(" "), "data-testid": "workflow-integrations-mode-json", children: "JSON" })] }), campaignSettingsSchema ? (_jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["schema: ", campaignSettingsSchema.schema, " v", campaignSettingsSchema.version] })) : null, integrationsMode === "cards" ? (_jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsxs("label", { className: "rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700", children: [_jsx("span", { className: "font-medium text-ink-800 dark:text-slate-100", children: "Webhook (Trello)" }), _jsxs("div", { className: "mt-2 flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: integrationsModel.webhookEnabled, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, webhookEnabled: event.target.checked })) }), _jsx("span", { children: "Enabled" })] }), _jsx("input", { value: integrationsModel.webhookPath, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, webhookPath: event.target.value })), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "/hooks/trello" })] }), _jsxs("label", { className: "rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700", children: [_jsx("span", { className: "font-medium text-ink-800 dark:text-slate-100", children: "Notifications" }), _jsxs("div", { className: "mt-2 flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: integrationsModel.notificationsEnabled, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, notificationsEnabled: event.target.checked })) }), _jsx("span", { children: "Enabled" })] }), _jsx("input", { value: integrationsModel.notificationChannel, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, notificationChannel: event.target.value })), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "trello_comment" })] }), _jsxs("label", { className: "rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700", children: [_jsx("span", { className: "font-medium text-ink-800 dark:text-slate-100", children: "Cron" }), _jsxs("div", { className: "mt-2 flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: integrationsModel.cronEnabled, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, cronEnabled: event.target.checked })) }), _jsx("span", { children: "Enabled" })] }), _jsx("input", { value: integrationsModel.cronExpression, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, cronExpression: event.target.value })), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "*/10 * * * *" })] }), _jsxs("label", { className: "rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700", children: [_jsx("span", { className: "font-medium text-ink-800 dark:text-slate-100", children: "Approval" }), _jsxs("div", { className: "mt-2 flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: integrationsModel.approvalRequired, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, approvalRequired: event.target.checked })) }), _jsx("span", { children: "Required" })] }), _jsx("input", { value: integrationsModel.approvalWorkflowId, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, approvalWorkflowId: event.target.value })), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "approval_workflow_id" })] }), _jsxs("label", { className: "rounded-md border border-surface-200 p-3 text-xs dark:border-slate-700 md:col-span-2", children: [_jsx("span", { className: "font-medium text-ink-800 dark:text-slate-100", children: "Rules" }), _jsxs("div", { className: "mt-2 flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: integrationsModel.rulesEnabled, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, rulesEnabled: event.target.checked })) }), _jsx("span", { children: "Enabled" })] }), _jsx("input", { value: integrationsModel.rulesPolicyId, onChange: (event) => setIntegrationsModel((prev) => ({ ...prev, rulesPolicyId: event.target.value })), className: "mt-2 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "policy_id" })] })] })) : (_jsx("textarea", { value: integrationsInput, onChange: (event) => setIntegrationsInput(event.target.value), className: "mt-3 h-64 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-integrations-json" })), _jsx("div", { className: "mt-3 flex flex-wrap gap-2", children: _jsx("button", { type: "button", onClick: () => void saveIntegrations(), disabled: isSavingIntegrations, className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60", "data-testid": "workflow-integrations-save", children: isSavingIntegrations ? "Saving..." : "Save Integrations" }) }), integrationsSnapshot ? (_jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Last updated: ", new Date(integrationsSnapshot.updatedAt).toLocaleString()] })) : null] })) : null, selectedWorkflow?.kind === "campaign" ? (_jsxs(SurfaceCard, { className: "p-6", "data-testid": "workflow-executions-card", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Workflow Execution" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Execute this workflow with current integration bindings and inspect deterministic outcomes." }), _jsxs("div", { className: "mt-3 flex gap-2", children: [_jsx("button", { type: "button", onClick: () => setExecutionMode("cards"), className: [
                                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                                    executionMode === "cards"
                                        ? "bg-brand-500 text-white"
                                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                ].join(" "), "data-testid": "workflow-execution-mode-cards", children: "Cards" }), _jsx("button", { type: "button", onClick: () => setExecutionMode("json"), className: [
                                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                                    executionMode === "json"
                                        ? "bg-brand-500 text-white"
                                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                ].join(" "), "data-testid": "workflow-execution-mode-json", children: "JSON" })] }), campaignRunAction ? (_jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["action: ", campaignRunAction.inputSchema.schema, " ", "->", " ", campaignRunAction.outputSchema.schema] })) : null, executionMode === "cards" ? (_jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Trigger Type", _jsxs("select", { value: executionModel.triggerType, onChange: (event) => setExecutionModel((prev) => ({
                                            ...prev,
                                            triggerType: event.target.value,
                                        })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "manual", children: "manual" }), _jsx("option", { value: "webhook", children: "webhook" }), _jsx("option", { value: "cron", children: "cron" })] })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: ["Correlation ID", _jsx("input", { value: executionModel.correlationId, onChange: (event) => setExecutionModel((prev) => ({ ...prev, correlationId: event.target.value })), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "corr_..." })] }), _jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300 md:col-span-2", children: ["Payload JSON", _jsx("textarea", { value: executionModel.payloadJson, onChange: (event) => setExecutionModel((prev) => ({ ...prev, payloadJson: event.target.value })), className: "mt-1 h-24 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900", placeholder: "{}" })] })] })) : (_jsx("textarea", { value: executionInput, onChange: (event) => setExecutionInput(event.target.value), className: "mt-3 h-40 w-full rounded-md border border-ink-200 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-execution-json" })), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void runExecution(), className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white", "data-testid": "workflow-execution-run", children: "Run Execution" }), _jsx("button", { type: "button", onClick: () => void loadExecutionHistory(), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", "data-testid": "workflow-execution-history-load", children: "Load History" }), _jsx("button", { type: "button", onClick: () => void loadWorkflowEvents(), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", "data-testid": "workflow-events-load", children: "Load Flow Logs" }), _jsx("button", { type: "button", onClick: () => setAutoRefresh((prev) => !prev), className: [
                                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                                    autoRefresh
                                        ? "border border-brand-500 bg-brand-500 text-white"
                                        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                                ].join(" "), "data-testid": "workflow-events-auto-refresh", children: autoRefresh ? "Auto Refresh: On" : "Auto Refresh: Off" }), _jsx("button", { type: "button", onClick: () => void retryExecution("retry"), disabled: !selectedExecution || selectedExecution.status !== "failed" || isRetryingExecution, className: "rounded-lg border border-amber-600 bg-amber-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60", "data-testid": "workflow-execution-retry", children: isRetryingExecution ? "Retrying..." : "Retry Failed" }), _jsx("button", { type: "button", onClick: () => void retryExecution("resume"), disabled: !selectedExecution || selectedExecution.status !== "paused" || isRetryingExecution, className: "rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60", "data-testid": "workflow-execution-resume", children: isRetryingExecution ? "Resuming..." : "Resume Paused" })] }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-2 md:grid-cols-2", children: [_jsxs("select", { value: selectedExecutionId, onChange: (event) => setSelectedExecutionId(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-events-execution-filter", children: [_jsx("option", { value: "all", children: "All executions" }), executionHistory.map((execution) => (_jsxs("option", { value: execution.id, children: [execution.id, " (", execution.status, ")"] }, execution.id)))] }), _jsxs("select", { value: eventFilter, onChange: (event) => setEventFilter(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-events-type-filter", children: [_jsx("option", { value: "all", children: "All event types" }), _jsx("option", { value: "step", children: "Steps" }), _jsx("option", { value: "action", children: "Actions" }), _jsx("option", { value: "created", children: "Execution created" })] })] }), executionResult ? (_jsx("pre", { className: "mt-3 overflow-x-auto rounded-md bg-slate-950/95 p-3 text-xs text-slate-100", "data-testid": "workflow-execution-result", children: JSON.stringify(executionResult, null, 2) })) : null, selectedExecution ? (_jsxs("div", { className: "mt-3 rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", "data-testid": "workflow-execution-debug-panel", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsx("h3", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: "Execution Debug Detail" }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void copyExecutionTrace(), className: "rounded-lg border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", "data-testid": "workflow-execution-copy-trace", children: "Copy Trace JSON" }), _jsx("button", { type: "button", onClick: exportExecutionTrace, className: "rounded-lg border border-brand-500 bg-brand-500 px-2 py-1 text-xs font-medium text-white", "data-testid": "workflow-execution-export-trace", children: "Export Trace JSON" })] })] }), _jsxs("div", { className: "mt-2 flex flex-wrap items-center gap-2 text-xs", children: [_jsx("span", { className: "rounded bg-brand-100 px-2 py-0.5 font-semibold text-brand-700 dark:bg-brand-900/30 dark:text-brand-200", children: selectedExecution.status }), _jsx("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: selectedExecution.triggerType }), _jsx("span", { className: "text-ink-500 dark:text-slate-400", children: selectedExecution.createdAt }), _jsxs("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: ["events: ", selectedExecutionEvents.length] })] }), selectedExecution.pauseReason ? (_jsxs("p", { className: "mt-2 text-xs text-amber-700 dark:text-amber-300", children: ["pause reason: ", selectedExecution.pauseReason] })) : null, _jsx("p", { className: "mt-2 text-xs font-semibold text-ink-700 dark:text-slate-200", children: "Payload" }), _jsx("pre", { className: "mt-1 overflow-x-auto rounded-md bg-slate-950/95 p-2 text-[11px] text-slate-100", "data-testid": "workflow-execution-payload", children: JSON.stringify(selectedExecution.payload, null, 2) }), _jsx("p", { className: "mt-2 text-xs font-semibold text-ink-700 dark:text-slate-200", children: "Actions" }), _jsx("pre", { className: "mt-1 overflow-x-auto rounded-md bg-slate-950/95 p-2 text-[11px] text-slate-100", "data-testid": "workflow-execution-actions", children: JSON.stringify(selectedExecution.actions, null, 2) }), _jsx("p", { className: "mt-2 text-xs font-semibold text-ink-700 dark:text-slate-200", children: "Events" }), _jsx("pre", { className: "mt-1 max-h-56 overflow-auto rounded-md bg-slate-950/95 p-2 text-[11px] text-slate-100", "data-testid": "workflow-execution-events", children: JSON.stringify(selectedExecutionEvents, null, 2) })] })) : null, executionHistory.length > 0 ? (_jsx("div", { className: "mt-3 space-y-2", "data-testid": "workflow-execution-flow", children: executionHistory.slice(0, 5).map((execution) => (_jsxs("div", { className: "rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2 text-xs", children: [_jsx("span", { className: "rounded bg-brand-100 px-2 py-0.5 font-semibold text-brand-700 dark:bg-brand-900/30 dark:text-brand-200", children: execution.status }), _jsx("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: execution.triggerType }), _jsx("span", { className: "text-ink-500 dark:text-slate-400", children: execution.createdAt })] }), _jsx("div", { className: "mt-2 flex flex-wrap gap-1.5", children: execution.steps.map((step) => (_jsx("span", { className: "rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: step }, `${execution.id}-${step}`))) })] }, execution.id))) })) : null, sampleExecutionHistory.length > 0 ? (_jsxs("div", { className: "mt-3 rounded-lg border border-surface-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("h3", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: "Sample Runs" }), _jsxs("span", { className: "text-xs text-ink-500 dark:text-slate-400", children: [sampleExecutionHistory.length, " tracked"] })] }), _jsx("div", { className: "mt-2 overflow-x-auto", "data-testid": "workflow-sample-runs-table", children: _jsxs("table", { className: "min-w-full text-left text-xs text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-[11px] uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-1.5", children: "Time" }), _jsx("th", { className: "px-2 py-1.5", children: "Sample" }), _jsx("th", { className: "px-2 py-1.5", children: "Workflow" }), _jsx("th", { className: "px-2 py-1.5", children: "Status" }), _jsx("th", { className: "px-2 py-1.5", children: "Execution" })] }) }), _jsx("tbody", { children: sampleExecutionHistory.slice(0, 8).map((execution) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-1.5", children: new Date(execution.createdAt).toLocaleString() }), _jsx("td", { className: "px-2 py-1.5", children: String(execution.payload.sampleId ?? "sample-pack") }), _jsx("td", { className: "px-2 py-1.5", children: execution.workflowName ?? execution.workflowId }), _jsx("td", { className: "px-2 py-1.5", children: execution.status }), _jsx("td", { className: "px-2 py-1.5 break-all", children: execution.id })] }, `sample-${execution.id}`))) })] }) })] })) : null, timelineWithDiff.length > 0 ? (_jsx(WorkflowTimelinePanel, { title: "Execution Timeline", events: workflowTimelineEvents, testId: "workflow-events-timeline", renderDetails: (event) => (_jsxs("div", { className: "space-y-2", children: [_jsx("div", { className: "text-xs text-ink-700 dark:text-slate-200", children: event.eventType === "workflow.execution.step" ? (_jsxs("p", { children: ["step: ", String(event.payload.step ?? "unknown")] })) : event.eventType.startsWith("workflow.step.") ? (_jsxs("p", { children: ["step: ", String(event.payload.step ?? "unknown")] })) : event.eventType === "workflow.execution.action" || event.eventType === "workflow.action.dispatched" ? (_jsxs("p", { children: ["action: ", String(event.payload.action?.type ?? "unknown")] })) : (_jsxs("p", { children: ["execution: ", String(event.payload.executionId ?? "unknown")] })) }), event.diff.added.length + event.diff.changed.length + event.diff.removed.length > 0 ? (_jsxs("div", { className: "flex flex-wrap gap-1.5", "data-testid": "workflow-event-diff", children: [event.diff.added.slice(0, 6).map((key) => (_jsxs("span", { className: "rounded bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300", children: ["+", key] }, `${event.id}-add-${key}`))), event.diff.changed.slice(0, 6).map((key) => (_jsxs("span", { className: "rounded bg-amber-100 px-2 py-0.5 text-[11px] text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", children: ["~", key] }, `${event.id}-chg-${key}`))), event.diff.removed.slice(0, 6).map((key) => (_jsxs("span", { className: "rounded bg-rose-100 px-2 py-0.5 text-[11px] text-rose-700 dark:bg-rose-900/40 dark:text-rose-300", children: ["-", key] }, `${event.id}-del-${key}`)))] })) : null] })) })) : null] })) : null, _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-2xl font-bold text-ink-900 dark:text-white", children: "Recent Runs" }), error ? _jsx("p", { className: "mt-3 text-sm font-semibold text-rose-700 dark:text-rose-300", children: error }) : null, _jsx("div", { className: "mt-4 overflow-x-auto", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Time" }), _jsx("th", { className: "px-3 py-2", children: "Workflow" }), _jsx("th", { className: "px-3 py-2", children: "Run ID" })] }) }), _jsx("tbody", { children: runs.length === 0 ? (_jsx("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: _jsx("td", { className: "px-3 py-4 text-ink-500 dark:text-slate-400", colSpan: 3, children: "No workflow runs yet. Use the \"Run Workflow\" button to start." }) })) : (runs.slice(0, 12).map((run) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3", children: new Date(run.startedAt).toLocaleString() }), _jsx("td", { className: "px-3 py-3", children: run.workflowId }), _jsx("td", { className: "px-3 py-3 break-all", children: run.runId })] }, run.runId)))) })] }) })] })] }));
};
