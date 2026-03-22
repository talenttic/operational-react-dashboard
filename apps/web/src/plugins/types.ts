import type { ReactNode } from "react";

export interface AppPluginDefinition {
  id: string;
  name: string;
  status: "active" | "inactive";
  description: string;
  resource?: {
    name: string;
    list: string;
  };
  route: {
    path: string;
    render: (activePlugins: AppPluginDefinition[]) => ReactNode;
  };
}
