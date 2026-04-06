import type { AppPluginDefinition } from "../../plugins/types";
import { pluginDependencyMap } from "@shared";
import { AutomationsPage } from "../pages/AutomationsPage";
import { IncidentCenterPage } from "../pages/IncidentCenterPage";
import { ApprovalsPluginPage } from "../pages/ApprovalsPluginPage";
import { WebhooksPage } from "../pages/WebhooksPage";
import { NotificationsPage } from "../pages/NotificationsPage";
import { RetentionPage } from "../pages/RetentionPage";
import { IncidentManagementPage } from "../pages/IncidentManagementPage";
import { ApprovalWorkflowsPage } from "../pages/ApprovalWorkflowsPage";
import { PolicyEnginePage } from "../pages/PolicyEnginePage";
import { QueueOpsPage } from "../pages/QueueOpsPage";
import { IntegrationHubPage } from "../pages/IntegrationHubPage";
import { AiWorkflowOrchestratorPage } from "../pages/AiWorkflowOrchestratorPage";
import { CredentialHealthPage } from "../pages/CredentialHealthPage";
import { ComplianceCenterPage } from "../pages/ComplianceCenterPage";
import { ChangeManagementPage } from "../pages/ChangeManagementPage";
import { CronjobRunsPage, CronjobsPage } from "../pages/CronjobsPage";
import { TenancyPage } from "../pages/TenancyPage";
import { RagKnowledgePage } from "../pages/RagKnowledgePage";
import { CampaignPipelinesPage } from "../pages/CampaignPipelinesPage";
import { ManualTestingPage } from "../../pages/ManualTestingPage";
import { DatabaseExplorerPage } from "../pages/DatabaseExplorerPage";
import { ApiGatewayManagerPage } from "../pages/ApiGatewayManagerPage";
import { WorkflowInteropPage } from "../pages/WorkflowInteropPage";
import { DiscoveryStudioPage } from "../pages/DiscoveryStudioPage";
import { EmailProviderPage } from "../pages/EmailProviderPage";

const asBoolean = (value: string | boolean | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const templateModeEnabled = asBoolean(
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env
    ?.VITE_TEMPLATE_MODE,
  false,
);
const databaseExplorerEnabled = asBoolean(
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env
    ?.VITE_ENABLE_PLUGIN_DATABASE_EXPLORER,
  true,
);
const apiGatewayManagerEnabled = asBoolean(
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env
    ?.VITE_ENABLE_PLUGIN_API_GATEWAY_MANAGER,
  true,
);
const workflowInteropEnabled = asBoolean(
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env
    ?.VITE_ENABLE_PLUGIN_WORKFLOW_INTEROP,
  true,
);
const discoveryStudioEnabled = asBoolean(
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env
    ?.VITE_ENABLE_PLUGIN_DISCOVERY_STUDIO,
  true,
);
const emailProviderEnabled = asBoolean(
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env
    ?.VITE_ENABLE_PLUGIN_EMAIL_PROVIDER,
  true,
);

// Project-owned plugins belong in this file so core updates can be pulled safely.
export const customPlugins: AppPluginDefinition[] = [
  {
    id: "custom-automations",
    name: "Automations",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Sample custom module with API plugin endpoints and manual run action.",
    resource: { name: "automations", list: "/automations" },
    route: {
      path: "/automations",
      render: () => <AutomationsPage />,
    },
  },
  {
    id: "custom-incident-center",
    name: "Incident Center",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Custom Incident Center module.",
    resource: { name: "incidentcenter", list: "/incident-center" },
    route: {
      path: "/incident-center",
      render: () => <IncidentCenterPage />,
    },
  },
  {
    id: "custom-plugin-approvals",
    name: "Approvals Plugin",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Generated plugin scaffold for Approvals.",
    resource: { name: "approvalsPlugin", list: "/plugins/approvals" },
    route: {
      path: "/plugins/approvals",
      render: () => <ApprovalsPluginPage />,
    },
  },
  {
    id: "custom-webhooks",
    name: "Webhooks",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Outbound webhook endpoints and delivery tracking for activity events.",
    resource: { name: "webhooks", list: "/plugins/webhooks" },
    route: {
      path: "/plugins/webhooks/*",
      render: () => <WebhooksPage />,
    },
  },
  ...(emailProviderEnabled
    ? [
        {
          id: "email-provider",
          name: "Email Provider",
          status: templateModeEnabled ? "inactive" : "active",
          description: "SMTP configuration and test delivery for outbound system emails.",
          resource: { name: "emailProvider", list: "/plugins/email" },
          route: {
            path: "/plugins/email",
            render: () => <EmailProviderPage />,
          },
        },
      ]
    : []),
  {
    id: "custom-notifications",
    name: "Notifications",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Notification rules and test-send controls.",
    dependencies: pluginDependencyMap["custom-notifications"],
    resource: { name: "notifications", list: "/plugins/notifications" },
    route: {
      path: "/plugins/notifications",
      render: () => <NotificationsPage />,
    },
  },
  {
    id: "custom-notifications-settings",
    name: "Notifications Settings",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Settings route for notification routing defaults and delivery reliability.",
    dependencies: pluginDependencyMap["custom-notifications"],
    route: {
      path: "/plugins/notifications/settings",
      render: () => <NotificationsPage />,
    },
  },
  {
    id: "custom-notifications-info",
    name: "Notifications Info",
    status: templateModeEnabled ? "inactive" : "active",
    description: "App information route for notification integrations and usage guidance.",
    dependencies: pluginDependencyMap["custom-notifications"],
    route: {
      path: "/plugins/notifications/info",
      render: () => <NotificationsPage />,
    },
  },
  {
    id: "custom-retention",
    name: "Retention",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Retention policies with dry-run and manual purge controls.",
    resource: { name: "retention", list: "/plugins/retention" },
    route: {
      path: "/plugins/retention",
      render: () => <RetentionPage />,
    },
  },
  {
    id: "incident-management",
    name: "Incident Management",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Track and manage incidents with severity levels, assignments, and status tracking.",
    resource: { name: "incidentManagement", list: "/plugins/incidents" },
    route: {
      path: "/plugins/incidents",
      render: () => <IncidentManagementPage />,
    },
  },
  {
    id: "incident-management-settings",
    name: "Incident Settings",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Settings route for incident SLA and escalation guidance.",
    dependencies: pluginDependencyMap["incident-management-detail"],
    route: {
      path: "/plugins/incidents/settings",
      render: () => <IncidentManagementPage />,
    },
  },
  {
    id: "incident-management-info",
    name: "Incident Info",
    status: templateModeEnabled ? "inactive" : "active",
    description: "App info route for incident management integration and usage guidance.",
    dependencies: pluginDependencyMap["incident-management-detail"],
    route: {
      path: "/plugins/incidents/info",
      render: () => <IncidentManagementPage />,
    },
  },
  {
    id: "incident-management-detail",
    name: "Incident Detail",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Direct incident detail route alias.",
    dependencies: pluginDependencyMap["incident-management-detail"],
    route: {
      path: "/plugins/incidents/:id",
      render: () => <IncidentManagementPage />,
    },
  },
  {
    id: "approval-workflows",
    name: "Approval Workflows",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Create and manage approval workflows with multi-step approval processes.",
    resource: { name: "approvalWorkflows", list: "/plugins/approval-workflows" },
    route: {
      path: "/plugins/approval-workflows",
      render: () => <ApprovalWorkflowsPage />,
    },
  },
  {
    id: "approval-workflows-settings",
    name: "Approval Settings",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Settings route for approval chains, queue behavior, and escalation defaults.",
    route: {
      path: "/plugins/approval-workflows/settings",
      render: () => <ApprovalWorkflowsPage />,
    },
  },
  {
    id: "approval-workflows-info",
    name: "Approval Info",
    status: templateModeEnabled ? "inactive" : "active",
    description: "App information route for approval integration patterns and usage guidance.",
    route: {
      path: "/plugins/approval-workflows/info",
      render: () => <ApprovalWorkflowsPage />,
    },
  },
  {
    id: "policy-engine",
    name: "Policy Engine",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Policy engine with rules, gates, and evaluation capabilities for access control.",
    resource: { name: "policyEngine", list: "/plugins/policy-engine" },
    route: {
      path: "/plugins/policy-engine",
      render: () => <PolicyEnginePage />,
    },
  },
  {
    id: "queue-ops",
    name: "Queue Ops",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Queue and workflow operations controls with health and failed-job recovery actions.",
    resource: { name: "queueOps", list: "/plugins/queue-ops" },
    route: {
      path: "/plugins/queue-ops",
      render: () => <QueueOpsPage />,
    },
  },
  {
    id: "integration-hub",
    name: "Integration Hub",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Connector inventory, connectivity testing, and sync diagnostics for external pipeline systems.",
    resource: { name: "integrations", list: "/plugins/integrations" },
    route: {
      path: "/plugins/integrations",
      render: () => <IntegrationHubPage />,
    },
  },
  {
    id: "ai-workflow-orchestrator",
    name: "AI Workflow Orchestrator",
    status: templateModeEnabled ? "inactive" : "active",
    description: "AI workflow control plane with LLM settings, brief analysis, and run orchestration.",
    dependencies: pluginDependencyMap["ai-workflow-orchestrator"],
    resource: { name: "aiWorkflows", list: "/plugins/ai-workflows" },
    route: {
      path: "/plugins/ai-workflows",
      render: () => <AiWorkflowOrchestratorPage />,
    },
  },
  {
    id: "ai-workflow-settings",
    name: "AI Workflow Settings",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Settings route for AI workflow provider and guardrail configuration.",
    dependencies: pluginDependencyMap["ai-workflow-orchestrator"],
    route: {
      path: "/plugins/ai-workflows/settings",
      render: () => <AiWorkflowOrchestratorPage />,
    },
  },
  {
    id: "ai-workflow-run-detail",
    name: "AI Workflow Run Detail",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Direct run detail route for AI workflow executions.",
    dependencies: pluginDependencyMap["ai-workflow-run-detail"],
    route: {
      path: "/plugins/ai-workflows/:id",
      render: () => <AiWorkflowOrchestratorPage />,
    },
  },
  {
    id: "ai-workflow-info",
    name: "AI Workflow Info",
    status: templateModeEnabled ? "inactive" : "active",
    description: "App information route for AI workflow integration patterns and usage guidance.",
    dependencies: pluginDependencyMap["ai-workflow-orchestrator"],
    route: {
      path: "/plugins/ai-workflows/info",
      render: () => <AiWorkflowOrchestratorPage />,
    },
  },
  {
    id: "credentials-health",
    name: "Credentials Health",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Inventory credential metadata and identify expiry/rotation risks.",
    resource: { name: "credentials", list: "/plugins/credentials" },
    route: {
      path: "/plugins/credentials",
      render: () => <CredentialHealthPage />,
    },
  },
  {
    id: "credentials-health-settings",
    name: "Credentials Settings",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Settings route for credential rotation, ownership, and escalation defaults.",
    route: {
      path: "/plugins/credentials/settings",
      render: () => <CredentialHealthPage />,
    },
  },
  {
    id: "credentials-health-info",
    name: "Credentials Info",
    status: templateModeEnabled ? "inactive" : "active",
    description: "App information route for credential governance integrations and usage guidance.",
    route: {
      path: "/plugins/credentials/info",
      render: () => <CredentialHealthPage />,
    },
  },
  {
    id: "compliance-center",
    name: "Audit & Compliance Center",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Unified audit explorer and controls dashboard with compliance exports.",
    resource: { name: "compliance", list: "/plugins/compliance" },
    route: {
      path: "/plugins/compliance",
      render: () => <ComplianceCenterPage />,
    },
  },
  {
    id: "compliance-center-settings",
    name: "Compliance Settings",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Settings route for compliance retention, export policy, and governance defaults.",
    route: {
      path: "/plugins/compliance/settings",
      render: () => <ComplianceCenterPage />,
    },
  },
  {
    id: "compliance-center-info",
    name: "Compliance Info",
    status: templateModeEnabled ? "inactive" : "active",
    description: "App information route for compliance integrations and usage guidance.",
    route: {
      path: "/plugins/compliance/info",
      render: () => <ComplianceCenterPage />,
    },
  },
  {
    id: "tenant-management",
    name: "Tenant Management",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Tenant and environment inventory with scoped operations overview.",
    resource: { name: "tenancy", list: "/plugins/tenancy" },
    route: {
      path: "/plugins/tenancy",
      render: () => <TenancyPage />,
    },
  },
  {
    id: "change-management",
    name: "Change Management",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Change request lifecycle management with maintenance window coordination.",
    resource: { name: "changeManagement", list: "/plugins/change-management" },
    route: {
      path: "/plugins/change-management",
      render: () => <ChangeManagementPage />,
    },
  },
  {
    id: "change-management-settings",
    name: "Change Settings",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Settings route for change risk thresholds and maintenance defaults.",
    route: {
      path: "/plugins/change-management/settings",
      render: () => <ChangeManagementPage />,
    },
  },
  {
    id: "change-management-info",
    name: "Change Info",
    status: templateModeEnabled ? "inactive" : "active",
    description: "App information route for change management integration and usage guidance.",
    route: {
      path: "/plugins/change-management/info",
      render: () => <ChangeManagementPage />,
    },
  },
  {
    id: "cronjobs",
    name: "Cronjob Orchestrator",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Recurring job scheduling with manual run controls and execution history.",
    resource: { name: "cronjobs", list: "/plugins/cronjobs" },
    route: {
      path: "/plugins/cronjobs",
      render: () => <CronjobsPage />,
    },
  },
  {
    id: "cronjobs-runs",
    name: "Cronjob Runs",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Dedicated run history view for cronjob executions.",
    dependencies: pluginDependencyMap["cronjobs-runs"],
    route: {
      path: "/plugins/cronjobs/runs",
      render: () => <CronjobRunsPage />,
    },
  },
  {
    id: "rag-knowledge",
    name: "RAG Knowledge",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Retrieval and indexing control plane with health, inspection, and query workflows.",
    dependencies: pluginDependencyMap["rag-knowledge"],
    resource: { name: "rag", list: "/plugins/rag" },
    route: {
      path: "/plugins/rag/*",
      render: () => <RagKnowledgePage />,
    },
  },
  {
    id: "campaign-pipelines",
    name: "Campaign Pipelines",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Low-code campaign workflow control plane for validation, gating, and stage configuration.",
    dependencies: pluginDependencyMap["campaign-pipelines"],
    resource: { name: "campaign", list: "/plugins/campaign-pipelines" },
    route: {
      path: "/plugins/campaign-pipelines/*",
      render: () => <CampaignPipelinesPage />,
    },
  },
  {
    id: "database-explorer",
    name: "Database Explorer",
    status: templateModeEnabled || !databaseExplorerEnabled ? "inactive" : "active",
    description: "Multi-database connector manager and explorer for SQLite, MySQL, and Postgres.",
    resource: { name: "databaseExplorer", list: "/plugins/database-explorer" },
    route: {
      path: "/plugins/database-explorer/*",
      render: () => <DatabaseExplorerPage />,
    },
  },
  {
    id: "discovery-studio",
    name: "Discovery Studio",
    status: templateModeEnabled || !discoveryStudioEnabled ? "inactive" : "active",
    description: "Capture manual processes step-by-step and model automation-ready blueprints.",
    resource: { name: "discovery", list: "/plugins/discovery-studio" },
    route: {
      path: "/plugins/discovery-studio",
      render: () => <DiscoveryStudioPage variant="internal" />,
    },
  },
  {
    id: "api-gateway-manager",
    name: "API Gateway Manager",
    status: templateModeEnabled || !apiGatewayManagerEnabled ? "inactive" : "active",
    description: "Provider-agnostic API gateway profile and control surface with Azure APIM-first support.",
    resource: { name: "apiGatewayManager", list: "/plugins/api-gateway-manager" },
    route: {
      path: "/plugins/api-gateway-manager/*",
      render: () => <ApiGatewayManagerPage />,
    },
  },
  {
    id: "workflow-interop",
    name: "Workflow Interop",
    status: templateModeEnabled || !workflowInteropEnabled ? "inactive" : "active",
    description: "n8n-first workflow bridge for outbound triggers, callbacks, and delivery tracking.",
    resource: { name: "workflowInterop", list: "/plugins/workflow-interop" },
    route: {
      path: "/plugins/workflow-interop/*",
      render: () => <WorkflowInteropPage />,
    },
  },
  {
    id: "qa-runner",
    name: "QA Runner",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Manual and AI-driven testing with Playwright integration.",
    resource: { name: "qa", list: "/qa" },
    route: {
      path: "/qa/*",
      render: () => <ManualTestingPage />,
    },
  },
];
