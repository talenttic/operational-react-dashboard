import type { AppPluginDefinition } from "../../plugins/types";
import { AutomationsPage } from "../pages/AutomationsPage";
import { IncidentCenterPage } from "../pages/IncidentCenterPage";
import { ApprovalsPluginPage } from "../pages/ApprovalsPluginPage";
import { WebhooksPage } from "../pages/WebhooksPage";
import { NotificationsPage } from "../pages/NotificationsPage";
import { RetentionPage } from "../pages/RetentionPage";
import { IncidentManagementPage } from "../pages/IncidentManagementPage";
import { ApprovalWorkflowsPage } from "../pages/ApprovalWorkflowsPage";
import { PolicyEnginePage } from "../pages/PolicyEnginePage";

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
      path: "/plugins/webhooks",
      render: () => <WebhooksPage />,
    },
  },
  {
    id: "custom-notifications",
    name: "Notifications",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Notification rules and test-send controls.",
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
    resource: { name: "incidentManagement", list: "/plugins/incident-management" },
    route: {
      path: "/plugins/incident-management",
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
];
