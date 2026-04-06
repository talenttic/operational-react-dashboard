export type PluginSurface = "api" | "web";

export interface PluginManifestEntry {
  id: string;
  surfaces: PluginSurface[];
  enabledInTemplate: boolean;
  forceActiveInTemplate?: boolean;
}

// Central manifest for plugin loading intent.
// Runtime registries still keep static plugin definitions as fallback safety.
export const pluginManifest: PluginManifestEntry[] = [
  { id: "core-dashboard", surfaces: ["web"], enabledInTemplate: true, forceActiveInTemplate: true },
  { id: "ai-workflows", surfaces: ["api", "web"], enabledInTemplate: true, forceActiveInTemplate: true },
  { id: "enterprise-logs", surfaces: ["web"], enabledInTemplate: true, forceActiveInTemplate: true },

  { id: "custom-automations", surfaces: ["api", "web"], enabledInTemplate: true, forceActiveInTemplate: true },
  { id: "integration-hub", surfaces: ["api", "web"], enabledInTemplate: true, forceActiveInTemplate: true },
  { id: "queue-ops", surfaces: ["api", "web"], enabledInTemplate: true, forceActiveInTemplate: true },
  { id: "campaign-pipelines", surfaces: ["api", "web"], enabledInTemplate: true, forceActiveInTemplate: true },
  { id: "capabilities-registry", surfaces: ["api"], enabledInTemplate: true },
  { id: "qa-runner", surfaces: ["api", "web"], enabledInTemplate: true, forceActiveInTemplate: true },
  { id: "rag-knowledge", surfaces: ["api", "web"], enabledInTemplate: true, forceActiveInTemplate: true },

  { id: "custom-incident-center", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "custom-plugin-approvals", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "custom-webhooks", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "custom-notifications", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "custom-notifications-settings", surfaces: ["web"], enabledInTemplate: false },
  { id: "custom-notifications-info", surfaces: ["web"], enabledInTemplate: false },
  { id: "custom-retention", surfaces: ["api", "web"], enabledInTemplate: false },

  { id: "incident-management", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "incident-management-settings", surfaces: ["web"], enabledInTemplate: false },
  { id: "incident-management-info", surfaces: ["web"], enabledInTemplate: false },
  { id: "incident-management-detail", surfaces: ["web"], enabledInTemplate: false },

  { id: "approval-workflows", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "approval-workflows-settings", surfaces: ["web"], enabledInTemplate: false },
  { id: "approval-workflows-info", surfaces: ["web"], enabledInTemplate: false },
  { id: "policy-engine", surfaces: ["api", "web"], enabledInTemplate: false },

  { id: "ai-workflow-orchestrator", surfaces: ["web"], enabledInTemplate: false },
  { id: "ai-workflow-settings", surfaces: ["web"], enabledInTemplate: false },
  { id: "ai-workflow-run-detail", surfaces: ["web"], enabledInTemplate: false },
  { id: "ai-workflow-info", surfaces: ["web"], enabledInTemplate: false },

  { id: "credentials-health", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "credentials-health-settings", surfaces: ["web"], enabledInTemplate: false },
  { id: "credentials-health-info", surfaces: ["web"], enabledInTemplate: false },
  { id: "compliance-center", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "compliance-center-settings", surfaces: ["web"], enabledInTemplate: false },
  { id: "compliance-center-info", surfaces: ["web"], enabledInTemplate: false },
  { id: "change-management", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "change-management-settings", surfaces: ["web"], enabledInTemplate: false },
  { id: "change-management-info", surfaces: ["web"], enabledInTemplate: false },
  { id: "cronjobs", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "cronjobs-runs", surfaces: ["web"], enabledInTemplate: false },
  { id: "database-explorer", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "api-gateway-manager", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "workflow-interop", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "discovery-studio", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "email-provider", surfaces: ["api", "web"], enabledInTemplate: false },
  { id: "pdf-generator", surfaces: ["api"], enabledInTemplate: false },

  // API-only plugins currently without matching web registration IDs.
  { id: "tenancy-management", surfaces: ["api"], enabledInTemplate: false },
];
