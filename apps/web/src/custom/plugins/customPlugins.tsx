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
];
