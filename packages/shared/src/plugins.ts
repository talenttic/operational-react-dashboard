export type PluginStatus = "active" | "inactive";

export const requiredPluginIds = ["core-dashboard"] as const;

export const pluginDependencyMap: Record<string, string[]> = {
  "custom-notifications": ["custom-webhooks"],
  "incident-management-detail": ["incident-management"],
  "ai-workflow-orchestrator": ["integration-hub"],
  "ai-workflow-run-detail": ["ai-workflow-orchestrator"],
  "cronjobs-runs": ["cronjobs"],
  "rag-knowledge": ["integration-hub", "queue-ops"],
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
