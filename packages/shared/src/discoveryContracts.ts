export type DiscoveryTriggerChannel = "email" | "whatsapp" | "telegram" | "phone" | "form" | "spreadsheet" | "other";

export interface DiscoveryEvidence {
  id: string;
  label: string;
  type: "screenshot" | "message_sample" | "document" | "other";
  uri: string;
}

export interface DiscoveryStep {
  id: string;
  title: string;
  description?: string;
  actor?: string;
  systems?: string[];
  decision?: {
    condition: string;
    outcome: string;
  };
}

export interface DiscoverySessionInput {
  name: string;
  trigger: {
    channel: DiscoveryTriggerChannel;
    description?: string;
  };
  steps: DiscoveryStep[];
  outputs: string[];
  painPoints?: string[];
  evidence?: DiscoveryEvidence[];
}

export interface DiscoveryBlueprint {
  id: string;
  sessionId: string;
  title: string;
  trigger: DiscoverySessionInput["trigger"];
  steps: DiscoveryStep[];
  outputs: string[];
  policies?: Array<{
    id: string;
    rule: string;
  }>;
}

export interface DiscoveryBlueprintExportRequest {
  blueprintId: string;
  target: "workflow-interop";
  dryRun?: boolean;
}
