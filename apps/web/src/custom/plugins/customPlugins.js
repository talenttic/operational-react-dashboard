import { jsx as _jsx } from "react/jsx-runtime";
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
const asBoolean = (value, fallback) => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value === "boolean") {
        return value;
    }
    const normalized = value.trim().toLowerCase();
    return normalized === "1" || normalized === "true" || normalized === "yes";
};
const templateModeEnabled = asBoolean(import.meta.env
    ?.VITE_TEMPLATE_MODE, false);
const databaseExplorerEnabled = asBoolean(import.meta.env
    ?.VITE_ENABLE_PLUGIN_DATABASE_EXPLORER, true);
const apiGatewayManagerEnabled = asBoolean(import.meta.env
    ?.VITE_ENABLE_PLUGIN_API_GATEWAY_MANAGER, true);
const workflowInteropEnabled = asBoolean(import.meta.env
    ?.VITE_ENABLE_PLUGIN_WORKFLOW_INTEROP, true);
const discoveryStudioEnabled = asBoolean(import.meta.env
    ?.VITE_ENABLE_PLUGIN_DISCOVERY_STUDIO, true);
const emailProviderEnabled = asBoolean(import.meta.env
    ?.VITE_ENABLE_PLUGIN_EMAIL_PROVIDER, true);
const basePluginStatus = templateModeEnabled ? "inactive" : "active";
// Project-owned plugins belong in this file so core updates can be pulled safely.
export const customPlugins = [
    {
        id: "custom-automations",
        name: "Automations",
        status: basePluginStatus,
        description: "Sample custom module with API plugin endpoints and manual run action.",
        resource: { name: "automations", list: "/automations" },
        route: {
            path: "/automations",
            render: () => _jsx(AutomationsPage, {}),
        },
    },
    {
        id: "custom-incident-center",
        name: "Incident Center",
        status: basePluginStatus,
        description: "Custom Incident Center module.",
        resource: { name: "incidentcenter", list: "/incident-center" },
        route: {
            path: "/incident-center",
            render: () => _jsx(IncidentCenterPage, {}),
        },
    },
    {
        id: "custom-plugin-approvals",
        name: "Approvals Plugin",
        status: basePluginStatus,
        description: "Generated plugin scaffold for Approvals.",
        resource: { name: "approvalsPlugin", list: "/plugins/approvals" },
        route: {
            path: "/plugins/approvals",
            render: () => _jsx(ApprovalsPluginPage, {}),
        },
    },
    {
        id: "custom-webhooks",
        name: "Webhooks",
        status: basePluginStatus,
        description: "Outbound webhook endpoints and delivery tracking for activity events.",
        resource: { name: "webhooks", list: "/plugins/webhooks" },
        route: {
            path: "/plugins/webhooks/*",
            render: () => _jsx(WebhooksPage, {}),
        },
    },
    ...(emailProviderEnabled
        ? [
            {
                id: "email-provider",
                name: "Email Provider",
                status: basePluginStatus,
                description: "SMTP configuration and test delivery for outbound system emails.",
                resource: { name: "emailProvider", list: "/plugins/email" },
                route: {
                    path: "/plugins/email",
                    render: () => _jsx(EmailProviderPage, {}),
                },
            },
        ]
        : []),
    {
        id: "custom-notifications",
        name: "Notifications",
        status: basePluginStatus,
        description: "Notification rules and test-send controls.",
        dependencies: pluginDependencyMap["custom-notifications"],
        resource: { name: "notifications", list: "/plugins/notifications" },
        route: {
            path: "/plugins/notifications",
            render: () => _jsx(NotificationsPage, {}),
        },
    },
    {
        id: "custom-notifications-settings",
        name: "Notifications Settings",
        status: basePluginStatus,
        description: "Settings route for notification routing defaults and delivery reliability.",
        dependencies: pluginDependencyMap["custom-notifications"],
        route: {
            path: "/plugins/notifications/settings",
            render: () => _jsx(NotificationsPage, {}),
        },
    },
    {
        id: "custom-notifications-info",
        name: "Notifications Info",
        status: basePluginStatus,
        description: "App information route for notification integrations and usage guidance.",
        dependencies: pluginDependencyMap["custom-notifications"],
        route: {
            path: "/plugins/notifications/info",
            render: () => _jsx(NotificationsPage, {}),
        },
    },
    {
        id: "custom-retention",
        name: "Retention",
        status: basePluginStatus,
        description: "Retention policies with dry-run and manual purge controls.",
        resource: { name: "retention", list: "/plugins/retention" },
        route: {
            path: "/plugins/retention",
            render: () => _jsx(RetentionPage, {}),
        },
    },
    {
        id: "incident-management",
        name: "Incident Management",
        status: basePluginStatus,
        description: "Track and manage incidents with severity levels, assignments, and status tracking.",
        resource: { name: "incidentManagement", list: "/plugins/incidents" },
        route: {
            path: "/plugins/incidents",
            render: () => _jsx(IncidentManagementPage, {}),
        },
    },
    {
        id: "incident-management-settings",
        name: "Incident Settings",
        status: basePluginStatus,
        description: "Settings route for incident SLA and escalation guidance.",
        dependencies: pluginDependencyMap["incident-management-detail"],
        route: {
            path: "/plugins/incidents/settings",
            render: () => _jsx(IncidentManagementPage, {}),
        },
    },
    {
        id: "incident-management-info",
        name: "Incident Info",
        status: basePluginStatus,
        description: "App info route for incident management integration and usage guidance.",
        dependencies: pluginDependencyMap["incident-management-detail"],
        route: {
            path: "/plugins/incidents/info",
            render: () => _jsx(IncidentManagementPage, {}),
        },
    },
    {
        id: "incident-management-detail",
        name: "Incident Detail",
        status: basePluginStatus,
        description: "Direct incident detail route alias.",
        dependencies: pluginDependencyMap["incident-management-detail"],
        route: {
            path: "/plugins/incidents/:id",
            render: () => _jsx(IncidentManagementPage, {}),
        },
    },
    {
        id: "approval-workflows",
        name: "Approval Workflows",
        status: basePluginStatus,
        description: "Create and manage approval workflows with multi-step approval processes.",
        resource: { name: "approvalWorkflows", list: "/plugins/approval-workflows" },
        route: {
            path: "/plugins/approval-workflows",
            render: () => _jsx(ApprovalWorkflowsPage, {}),
        },
    },
    {
        id: "approval-workflows-settings",
        name: "Approval Settings",
        status: basePluginStatus,
        description: "Settings route for approval chains, queue behavior, and escalation defaults.",
        route: {
            path: "/plugins/approval-workflows/settings",
            render: () => _jsx(ApprovalWorkflowsPage, {}),
        },
    },
    {
        id: "approval-workflows-info",
        name: "Approval Info",
        status: basePluginStatus,
        description: "App information route for approval integration patterns and usage guidance.",
        route: {
            path: "/plugins/approval-workflows/info",
            render: () => _jsx(ApprovalWorkflowsPage, {}),
        },
    },
    {
        id: "policy-engine",
        name: "Policy Engine",
        status: basePluginStatus,
        description: "Policy engine with rules, gates, and evaluation capabilities for access control.",
        resource: { name: "policyEngine", list: "/plugins/policy-engine" },
        route: {
            path: "/plugins/policy-engine",
            render: () => _jsx(PolicyEnginePage, {}),
        },
    },
    {
        id: "queue-ops",
        name: "Queue Ops",
        status: basePluginStatus,
        description: "Queue and workflow operations controls with health and failed-job recovery actions.",
        resource: { name: "queueOps", list: "/plugins/queue-ops" },
        route: {
            path: "/plugins/queue-ops",
            render: () => _jsx(QueueOpsPage, {}),
        },
    },
    {
        id: "integration-hub",
        name: "Integration Hub",
        status: basePluginStatus,
        description: "Connector inventory, connectivity testing, and sync diagnostics for external pipeline systems.",
        resource: { name: "integrations", list: "/plugins/integrations" },
        route: {
            path: "/plugins/integrations",
            render: () => _jsx(IntegrationHubPage, {}),
        },
    },
    {
        id: "ai-workflow-orchestrator",
        name: "AI Workflow Orchestrator",
        status: basePluginStatus,
        description: "AI workflow control plane with LLM settings, brief analysis, and run orchestration.",
        dependencies: pluginDependencyMap["ai-workflow-orchestrator"],
        resource: { name: "aiWorkflows", list: "/plugins/ai-workflows" },
        route: {
            path: "/plugins/ai-workflows",
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
        },
    },
    {
        id: "ai-workflow-settings",
        name: "AI Workflow Settings",
        status: basePluginStatus,
        description: "Settings route for AI workflow provider and guardrail configuration.",
        dependencies: pluginDependencyMap["ai-workflow-orchestrator"],
        route: {
            path: "/plugins/ai-workflows/settings",
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
        },
    },
    {
        id: "ai-workflow-run-detail",
        name: "AI Workflow Run Detail",
        status: basePluginStatus,
        description: "Direct run detail route for AI workflow executions.",
        dependencies: pluginDependencyMap["ai-workflow-run-detail"],
        route: {
            path: "/plugins/ai-workflows/:id",
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
        },
    },
    {
        id: "ai-workflow-info",
        name: "AI Workflow Info",
        status: basePluginStatus,
        description: "App information route for AI workflow integration patterns and usage guidance.",
        dependencies: pluginDependencyMap["ai-workflow-orchestrator"],
        route: {
            path: "/plugins/ai-workflows/info",
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
        },
    },
    {
        id: "credentials-health",
        name: "Credentials Health",
        status: basePluginStatus,
        description: "Inventory credential metadata and identify expiry/rotation risks.",
        resource: { name: "credentials", list: "/plugins/credentials" },
        route: {
            path: "/plugins/credentials",
            render: () => _jsx(CredentialHealthPage, {}),
        },
    },
    {
        id: "credentials-health-settings",
        name: "Credentials Settings",
        status: basePluginStatus,
        description: "Settings route for credential rotation, ownership, and escalation defaults.",
        route: {
            path: "/plugins/credentials/settings",
            render: () => _jsx(CredentialHealthPage, {}),
        },
    },
    {
        id: "credentials-health-info",
        name: "Credentials Info",
        status: basePluginStatus,
        description: "App information route for credential governance integrations and usage guidance.",
        route: {
            path: "/plugins/credentials/info",
            render: () => _jsx(CredentialHealthPage, {}),
        },
    },
    {
        id: "compliance-center",
        name: "Audit & Compliance Center",
        status: basePluginStatus,
        description: "Unified audit explorer and controls dashboard with compliance exports.",
        resource: { name: "compliance", list: "/plugins/compliance" },
        route: {
            path: "/plugins/compliance",
            render: () => _jsx(ComplianceCenterPage, {}),
        },
    },
    {
        id: "compliance-center-settings",
        name: "Compliance Settings",
        status: basePluginStatus,
        description: "Settings route for compliance retention, export policy, and governance defaults.",
        route: {
            path: "/plugins/compliance/settings",
            render: () => _jsx(ComplianceCenterPage, {}),
        },
    },
    {
        id: "compliance-center-info",
        name: "Compliance Info",
        status: basePluginStatus,
        description: "App information route for compliance integrations and usage guidance.",
        route: {
            path: "/plugins/compliance/info",
            render: () => _jsx(ComplianceCenterPage, {}),
        },
    },
    {
        id: "tenant-management",
        name: "Tenant Management",
        status: basePluginStatus,
        description: "Tenant and environment inventory with scoped operations overview.",
        resource: { name: "tenancy", list: "/plugins/tenancy" },
        route: {
            path: "/plugins/tenancy",
            render: () => _jsx(TenancyPage, {}),
        },
    },
    {
        id: "change-management",
        name: "Change Management",
        status: basePluginStatus,
        description: "Change request lifecycle management with maintenance window coordination.",
        resource: { name: "changeManagement", list: "/plugins/change-management" },
        route: {
            path: "/plugins/change-management",
            render: () => _jsx(ChangeManagementPage, {}),
        },
    },
    {
        id: "change-management-settings",
        name: "Change Settings",
        status: basePluginStatus,
        description: "Settings route for change risk thresholds and maintenance defaults.",
        route: {
            path: "/plugins/change-management/settings",
            render: () => _jsx(ChangeManagementPage, {}),
        },
    },
    {
        id: "change-management-info",
        name: "Change Info",
        status: basePluginStatus,
        description: "App information route for change management integration and usage guidance.",
        route: {
            path: "/plugins/change-management/info",
            render: () => _jsx(ChangeManagementPage, {}),
        },
    },
    {
        id: "cronjobs",
        name: "Cronjob Orchestrator",
        status: basePluginStatus,
        description: "Recurring job scheduling with manual run controls and execution history.",
        resource: { name: "cronjobs", list: "/plugins/cronjobs" },
        route: {
            path: "/plugins/cronjobs",
            render: () => _jsx(CronjobsPage, {}),
        },
    },
    {
        id: "cronjobs-runs",
        name: "Cronjob Runs",
        status: basePluginStatus,
        description: "Dedicated run history view for cronjob executions.",
        dependencies: pluginDependencyMap["cronjobs-runs"],
        route: {
            path: "/plugins/cronjobs/runs",
            render: () => _jsx(CronjobRunsPage, {}),
        },
    },
    {
        id: "rag-knowledge",
        name: "RAG Knowledge",
        status: basePluginStatus,
        description: "Retrieval and indexing control plane with health, inspection, and query workflows.",
        dependencies: pluginDependencyMap["rag-knowledge"],
        resource: { name: "rag", list: "/plugins/rag" },
        route: {
            path: "/plugins/rag/*",
            render: () => _jsx(RagKnowledgePage, {}),
        },
    },
    {
        id: "campaign-pipelines",
        name: "Campaign Pipelines",
        status: basePluginStatus,
        description: "Low-code campaign workflow control plane for validation, gating, and stage configuration.",
        dependencies: pluginDependencyMap["campaign-pipelines"],
        resource: { name: "campaign", list: "/plugins/campaign-pipelines" },
        route: {
            path: "/plugins/campaign-pipelines/*",
            render: () => _jsx(CampaignPipelinesPage, {}),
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
            render: () => _jsx(DatabaseExplorerPage, {}),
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
            render: () => _jsx(DiscoveryStudioPage, { variant: "internal" }),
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
            render: () => _jsx(ApiGatewayManagerPage, {}),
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
            render: () => _jsx(WorkflowInteropPage, {}),
        },
    },
    {
        id: "qa-runner",
        name: "QA Runner",
        status: basePluginStatus,
        description: "Manual and AI-driven testing with Playwright integration.",
        resource: { name: "qa", list: "/qa" },
        route: {
            path: "/qa/*",
            render: () => _jsx(ManualTestingPage, {}),
        },
    },
];
