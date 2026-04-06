import { asRecord, asString, asStringArray } from "./campaignPipelinesPrimitives";

export type CampaignWorkflowStageMode = "automatic" | "manual" | "hybrid";

export type CampaignWorkflowStage = {
  id: "A" | "B" | "C" | "D" | "E" | "F";
  title: string;
  mode: CampaignWorkflowStageMode;
  dependencies: string[];
};

export type CampaignWorkflowStatus = "active" | "inactive";

export type ParsedWorkflowInput = {
  name: string | null;
  description: string | null;
  status: CampaignWorkflowStatus | null;
  profileId: string | null;
  stages: CampaignWorkflowStage[];
  dependencies: string[];
  hasStages: boolean;
  hasDependencies: boolean;
};

const workflowStageIds = new Set(["A", "B", "C", "D", "E", "F"]);

const cloneStages = (defaultStages: CampaignWorkflowStage[]): CampaignWorkflowStage[] => {
  return defaultStages.map((stage) => ({ ...stage, dependencies: [...stage.dependencies] }));
};

export const parseCampaignWorkflowStages = (
  value: unknown,
  defaultStages: CampaignWorkflowStage[],
): CampaignWorkflowStage[] => {
  if (!Array.isArray(value)) {
    return cloneStages(defaultStages);
  }

  const stages = value
    .map((item) => {
      const row = asRecord(item);
      if (!row) {
        return null;
      }
      const stageId = asString(row.id)?.toUpperCase() ?? "";
      const title = asString(row.title);
      const mode = asString(row.mode)?.toLowerCase();
      if (!workflowStageIds.has(stageId) || !title) {
        return null;
      }
      if (mode !== "automatic" && mode !== "manual" && mode !== "hybrid") {
        return null;
      }
      return {
        id: stageId as CampaignWorkflowStage["id"],
        title,
        mode: mode as CampaignWorkflowStageMode,
        dependencies: asStringArray(row.dependencies),
      };
    })
    .filter((stage): stage is CampaignWorkflowStage => Boolean(stage));

  if (stages.length === 0) {
    return cloneStages(defaultStages);
  }

  return stages;
};

export const parseCampaignWorkflowInput = (
  input: unknown,
  defaultStages: CampaignWorkflowStage[],
): ParsedWorkflowInput => {
  const row = asRecord(input) ?? {};
  const statusRaw = asString(row.status)?.toLowerCase();
  const hasStages = Array.isArray(row.stages);
  const hasDependencies = Array.isArray(row.dependencies);

  return {
    name: asString(row.name),
    description: asString(row.description),
    status: statusRaw ? (statusRaw === "inactive" ? "inactive" : "active") : null,
    profileId: asString(row.profileId),
    stages: hasStages ? parseCampaignWorkflowStages(row.stages, defaultStages) : [],
    dependencies: hasDependencies ? asStringArray(row.dependencies) : [],
    hasStages,
    hasDependencies,
  };
};
