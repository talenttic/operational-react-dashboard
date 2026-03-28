export type PluginStatus = "active" | "inactive";

export const requiredPluginIds = ["core-dashboard"] as const;

export const pluginDependencyMap: Record<string, string[]> = {
  "custom-notifications": ["custom-webhooks"],
  "incident-management-detail": ["incident-management"],
  "ai-workflow-orchestrator": ["integration-hub"],
  "ai-workflow-run-detail": ["ai-workflow-orchestrator"],
  "cronjobs-runs": ["cronjobs"],
};

export interface PluginDefinition {
  id: string;
  name: string;
  status: PluginStatus;
  description?: string;
  routes?: Array<{
    path: string;
    label: string;
  }>;
}
