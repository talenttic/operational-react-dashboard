export type PluginStatus = "active" | "inactive";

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
