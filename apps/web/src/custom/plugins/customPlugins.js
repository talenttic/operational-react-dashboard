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
// Project-owned plugins belong in this file so core updates can be pulled safely.
export const customPlugins = [
    {
        id: "custom-automations",
        name: "Automations",
        status: templateModeEnabled ? "inactive" : "active",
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
        status: templateModeEnabled ? "inactive" : "active",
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
        status: templateModeEnabled ? "inactive" : "active",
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
        status: templateModeEnabled ? "inactive" : "active",
        description: "Outbound webhook endpoints and delivery tracking for activity events.",
        resource: { name: "webhooks", list: "/plugins/webhooks" },
        route: {
            path: "/plugins/webhooks/*",
            render: () => _jsx(WebhooksPage, {}),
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
            render: () => _jsx(NotificationsPage, {}),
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
            render: () => _jsx(NotificationsPage, {}),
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
            render: () => _jsx(NotificationsPage, {}),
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
            render: () => _jsx(RetentionPage, {}),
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
            render: () => _jsx(IncidentManagementPage, {}),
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
            render: () => _jsx(IncidentManagementPage, {}),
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
            render: () => _jsx(IncidentManagementPage, {}),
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
            render: () => _jsx(IncidentManagementPage, {}),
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
            render: () => _jsx(ApprovalWorkflowsPage, {}),
        },
    },
    {
        id: "approval-workflows-settings",
        name: "Approval Settings",
        status: templateModeEnabled ? "inactive" : "active",
        description: "Settings route for approval chains, queue behavior, and escalation defaults.",
        route: {
            path: "/plugins/approval-workflows/settings",
            render: () => _jsx(ApprovalWorkflowsPage, {}),
        },
    },
    {
        id: "approval-workflows-info",
        name: "Approval Info",
        status: templateModeEnabled ? "inactive" : "active",
        description: "App information route for approval integration patterns and usage guidance.",
        route: {
            path: "/plugins/approval-workflows/info",
            render: () => _jsx(ApprovalWorkflowsPage, {}),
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
            render: () => _jsx(PolicyEnginePage, {}),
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
            render: () => _jsx(QueueOpsPage, {}),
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
            render: () => _jsx(IntegrationHubPage, {}),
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
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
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
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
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
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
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
            render: () => _jsx(AiWorkflowOrchestratorPage, {}),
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
            render: () => _jsx(CredentialHealthPage, {}),
        },
    },
    {
        id: "credentials-health-settings",
        name: "Credentials Settings",
        status: templateModeEnabled ? "inactive" : "active",
        description: "Settings route for credential rotation, ownership, and escalation defaults.",
        route: {
            path: "/plugins/credentials/settings",
            render: () => _jsx(CredentialHealthPage, {}),
        },
    },
    {
        id: "credentials-health-info",
        name: "Credentials Info",
        status: templateModeEnabled ? "inactive" : "active",
        description: "App information route for credential governance integrations and usage guidance.",
        route: {
            path: "/plugins/credentials/info",
            render: () => _jsx(CredentialHealthPage, {}),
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
            render: () => _jsx(ComplianceCenterPage, {}),
        },
    },
    {
        id: "compliance-center-settings",
        name: "Compliance Settings",
        status: templateModeEnabled ? "inactive" : "active",
        description: "Settings route for compliance retention, export policy, and governance defaults.",
        route: {
            path: "/plugins/compliance/settings",
            render: () => _jsx(ComplianceCenterPage, {}),
        },
    },
    {
        id: "compliance-center-info",
        name: "Compliance Info",
        status: templateModeEnabled ? "inactive" : "active",
        description: "App information route for compliance integrations and usage guidance.",
        route: {
            path: "/plugins/compliance/info",
            render: () => _jsx(ComplianceCenterPage, {}),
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
            render: () => _jsx(TenancyPage, {}),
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
            render: () => _jsx(ChangeManagementPage, {}),
        },
    },
    {
        id: "change-management-settings",
        name: "Change Settings",
        status: templateModeEnabled ? "inactive" : "active",
        description: "Settings route for change risk thresholds and maintenance defaults.",
        route: {
            path: "/plugins/change-management/settings",
            render: () => _jsx(ChangeManagementPage, {}),
        },
    },
    {
        id: "change-management-info",
        name: "Change Info",
        status: templateModeEnabled ? "inactive" : "active",
        description: "App information route for change management integration and usage guidance.",
        route: {
            path: "/plugins/change-management/info",
            render: () => _jsx(ChangeManagementPage, {}),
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
            render: () => _jsx(CronjobsPage, {}),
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
            render: () => _jsx(CronjobRunsPage, {}),
        },
    },
];
