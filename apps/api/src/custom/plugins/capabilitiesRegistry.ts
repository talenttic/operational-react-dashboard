import { Router } from "express";
import type { PluginCapabilityDescriptor } from "@shared";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

const CAPABILITY_VERSION = "1.0.0";
const SCHEMA_VERSION = "1.0.0";

const capabilityCatalog: PluginCapabilityDescriptor[] = [
  {
    pluginId: "integration-hub",
    version: CAPABILITY_VERSION,
    triggers: [],
    actions: [
      {
        key: "connectors.create",
        displayName: "Create Connector",
        description: "Register a connector definition for Trello, RAG, InDesign, or Canto.",
        inputSchema: { schema: "schema://integration-hub/actions/connectors.create.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://integration-hub/actions/connectors.create.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: false,
      },
      {
        key: "connectors.test",
        displayName: "Test Connector",
        description: "Run connector connectivity diagnostics and persist test result.",
        inputSchema: { schema: "schema://integration-hub/actions/connectors.test.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://integration-hub/actions/connectors.test.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: true,
      },
      {
        key: "trello.preview",
        displayName: "Preview Trello Payload",
        description: "Fetch and normalize Trello card payload for downstream workflows.",
        inputSchema: { schema: "schema://integration-hub/actions/trello.preview.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://integration-hub/actions/trello.preview.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: true,
      },
    ],
    healthChecks: [
      {
        key: "connectivity",
        displayName: "Connector Connectivity",
        description: "Connector endpoint can be reached and authenticated.",
        successCriteria: "status=connected",
      },
    ],
    settingsSchema: {
      schema: "schema://integration-hub/settings",
      version: SCHEMA_VERSION,
    },
  },
  {
    pluginId: "ai-workflows",
    version: CAPABILITY_VERSION,
    triggers: [
      {
        key: "trello.card.updated",
        displayName: "Trello Card Trigger",
        description: "Create AI workflow run from Trello card signals.",
        inputSchema: { schema: "schema://ai-workflows/triggers/trello.card.updated.input", version: SCHEMA_VERSION },
        supportsIdempotencyKey: true,
      },
      {
        key: "api.manual",
        displayName: "Manual API Trigger",
        description: "Create AI workflow run from API payload.",
        inputSchema: { schema: "schema://ai-workflows/triggers/api.manual.input", version: SCHEMA_VERSION },
        supportsIdempotencyKey: true,
      },
    ],
    actions: [
      {
        key: "briefs.analyze",
        displayName: "Analyze Brief",
        description: "Validate brief completeness and recommend execution mode.",
        inputSchema: { schema: "schema://ai-workflows/actions/briefs.analyze.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://ai-workflows/actions/briefs.analyze.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: false,
      },
      {
        key: "runs.dispatch",
        displayName: "Dispatch Run",
        description: "Dispatch approved run to target system with guardrails.",
        inputSchema: { schema: "schema://ai-workflows/actions/runs.dispatch.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://ai-workflows/actions/runs.dispatch.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: true,
      },
    ],
    healthChecks: [
      {
        key: "workflow_store",
        displayName: "Workflow Store",
        description: "Workflow run storage can be read and written.",
        successCriteria: "query and insert succeed",
      },
      {
        key: "guardrails",
        displayName: "Dispatch Guardrails",
        description: "Agentic guardrail settings can be loaded and enforced.",
        successCriteria: "settings loaded and validation path active",
      },
    ],
    settingsSchema: {
      schema: "schema://ai-workflows/settings",
      version: SCHEMA_VERSION,
    },
  },
  {
    pluginId: "rag-knowledge",
    version: CAPABILITY_VERSION,
    triggers: [
      {
        key: "connector.sync",
        displayName: "Connector Sync Trigger",
        description: "Start indexing sync for a configured source connector.",
        inputSchema: { schema: "schema://rag/triggers/connector.sync.input", version: SCHEMA_VERSION },
        supportsIdempotencyKey: true,
      },
    ],
    actions: [
      {
        key: "index.enqueue",
        displayName: "Enqueue Index Job",
        description: "Queue indexing for records/chunks and embeddings.",
        inputSchema: { schema: "schema://rag/actions/index.enqueue.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://rag/actions/index.enqueue.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: true,
        supportsRetry: true,
      },
      {
        key: "query.search",
        displayName: "Search Query",
        description: "Run semantic query across indexed multimodal records.",
        inputSchema: { schema: "schema://rag/actions/query.search.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://rag/actions/query.search.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: false,
      },
    ],
    healthChecks: [
      {
        key: "rag.health",
        displayName: "RAG Health",
        description: "RAG index and provider baseline readiness.",
        successCriteria: "ready=true",
      },
      {
        key: "rag.deep_health",
        displayName: "RAG Deep Health",
        description: "Provider/vector/connector deep probe.",
        successCriteria: "status=connected or degraded with actionable reason",
      },
    ],
    settingsSchema: {
      schema: "schema://rag/settings",
      version: SCHEMA_VERSION,
    },
  },
  {
    pluginId: "campaign-pipelines",
    version: CAPABILITY_VERSION,
    triggers: [
      {
        key: "trello.webhook",
        displayName: "Trello Webhook Trigger",
        description: "Ingest Trello campaign brief and start Stage A validation.",
        inputSchema: { schema: "schema://campaign-pipelines/triggers/trello.webhook.input", version: SCHEMA_VERSION },
        supportsIdempotencyKey: true,
      },
      {
        key: "trello.poll",
        displayName: "Trello Poll Trigger",
        description: "Ingest missed Trello events via scheduled polling.",
        inputSchema: { schema: "schema://campaign-pipelines/triggers/trello.poll.input", version: SCHEMA_VERSION },
        supportsIdempotencyKey: true,
      },
      {
        key: "manual.run",
        displayName: "Manual Automation Trigger",
        description: "Run deterministic stage progression for a selected brief.",
        inputSchema: { schema: "schema://campaign-pipelines/triggers/manual.run.input", version: SCHEMA_VERSION },
        supportsIdempotencyKey: false,
      },
    ],
    actions: [
      {
        key: "briefs.validate",
        displayName: "Validate Brief",
        description: "Validate campaign brief against required contract and profile rules.",
        inputSchema: { schema: "schema://campaign-pipelines/actions/briefs.validate.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://campaign-pipelines/actions/briefs.validate.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: false,
      },
      {
        key: "automation.run",
        displayName: "Run Automation",
        description: "Advance pipeline stages deterministically with pause reasons.",
        inputSchema: { schema: "schema://campaign-pipelines/actions/automation.run.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://campaign-pipelines/actions/automation.run.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: true,
        supportsRetry: true,
      },
      {
        key: "production.dispatch",
        displayName: "Dispatch Production Job",
        description: "Dispatch Stage C production build instructions to executor.",
        inputSchema: { schema: "schema://campaign-pipelines/actions/production.dispatch.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://campaign-pipelines/actions/production.dispatch.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: true,
        supportsRetry: true,
      },
    ],
    healthChecks: [
      {
        key: "pipeline.health",
        displayName: "Pipeline Health",
        description: "Campaign pipeline dependencies and executor readiness.",
        successCriteria: "queue and connectors ready",
      },
    ],
    settingsSchema: {
      schema: "schema://campaign-pipelines/settings",
      version: SCHEMA_VERSION,
    },
  },
  {
    pluginId: "approval-workflows",
    version: CAPABILITY_VERSION,
    triggers: [
      {
        key: "approval.requested",
        displayName: "Approval Requested Trigger",
        description: "Emitted when a workflow step requires approval.",
        inputSchema: { schema: "schema://approval-workflows/triggers/approval.requested.input", version: SCHEMA_VERSION },
        supportsIdempotencyKey: true,
      },
    ],
    actions: [
      {
        key: "requests.create",
        displayName: "Create Approval Request",
        description: "Create approval request with workflow and metadata payload.",
        inputSchema: { schema: "schema://approval-workflows/actions/requests.create.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://approval-workflows/actions/requests.create.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: true,
      },
      {
        key: "requests.decision",
        displayName: "Submit Decision",
        description: "Approve or reject a pending approval request.",
        inputSchema: { schema: "schema://approval-workflows/actions/requests.decision.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://approval-workflows/actions/requests.decision.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: false,
      },
    ],
    healthChecks: [
      {
        key: "approval_queue",
        displayName: "Approval Queue",
        description: "Approval queue tables available and writable.",
        successCriteria: "queue read/write path healthy",
      },
    ],
    settingsSchema: {
      schema: "schema://approval-workflows/settings",
      version: SCHEMA_VERSION,
    },
  },
  {
    pluginId: "policy-engine",
    version: CAPABILITY_VERSION,
    triggers: [],
    actions: [
      {
        key: "evaluate",
        displayName: "Evaluate Policy",
        description: "Evaluate policy rules for action/resource context.",
        inputSchema: { schema: "schema://policy-engine/actions/evaluate.input", version: SCHEMA_VERSION },
        outputSchema: { schema: "schema://policy-engine/actions/evaluate.output", version: SCHEMA_VERSION },
        supportsSync: true,
        supportsAsync: false,
        supportsRetry: false,
      },
    ],
    healthChecks: [
      {
        key: "rules_store",
        displayName: "Rules Store",
        description: "Policy rule store available and active.",
        successCriteria: "rules query succeeds",
      },
    ],
    settingsSchema: {
      schema: "schema://policy-engine/settings",
      version: SCHEMA_VERSION,
    },
  },
];

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();

  router.get("/", context.guards.permission("workflows:list"), (_req, res) => {
    res.json({ ok: true, data: capabilityCatalog });
  });

  router.get("/:pluginId", context.guards.permission("workflows:list"), (req, res) => {
    const pluginId = String(req.params.pluginId ?? "").trim();
    const capability = capabilityCatalog.find((item) => item.pluginId === pluginId);
    if (!capability) {
      res.status(404).json({ ok: false, error: "Capability descriptor not found" });
      return;
    }
    res.json({ ok: true, data: capability });
  });

  return router;
};

export const capabilitiesRegistryApiPlugin: ApiPluginDefinition = {
  id: "capabilities-registry",
  mountPath: "/plugin/capabilities",
  register: (app, context) => {
    app.use("/plugin/capabilities", buildRouter(context));
  },
};

