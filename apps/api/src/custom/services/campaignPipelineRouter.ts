import { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { createCampaignContractRefs } from "./campaignPipelineContracts";
import { registerCampaignPipelineAutomationRoutes } from "./campaignPipelineAutomationRoutes";
import { registerCampaignPipelineBriefRoutes } from "./campaignPipelineBriefRoutes";
import { registerCampaignPipelineInteropRoutes } from "./campaignPipelineInteropRoutes";
import { registerCampaignPipelineOpsRoutes } from "./campaignPipelineOpsRoutes";
import { registerCampaignPipelineProductionQaRoutes } from "./campaignPipelineProductionQaRoutes";
import { registerCampaignPipelineSampleRoutes } from "./campaignPipelineSampleRoutes";
import { registerCampaignPipelineSettingsRoutes } from "./campaignPipelineSettingsRoutes";
import { registerCampaignPipelineSignalsRoutes } from "./campaignPipelineSignalsRoutes";
import { registerCampaignPipelineWorkflowRoutes } from "./campaignPipelineWorkflowRoutes";

export type CampaignPipelineRouterStore =
  & Parameters<typeof registerCampaignPipelineSettingsRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineSampleRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineWorkflowRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineOpsRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineInteropRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineAutomationRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineBriefRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineProductionQaRoutes>[0]["store"]
  & Parameters<typeof registerCampaignPipelineSignalsRoutes>[0]["store"];

export const buildCampaignPipelineRouter = (input: {
  context: ApiPluginContext;
  store: CampaignPipelineRouterStore;
}): Router => {
  const { context, store } = input;
  const router = Router();
  const campaignContractRefs = createCampaignContractRefs();

  registerCampaignPipelineSettingsRoutes({
    router,
    context,
    store,
    campaignContractRefs,
  });

  registerCampaignPipelineSampleRoutes({
    router,
    context,
    store,
    campaignContractRefs,
  });

  registerCampaignPipelineWorkflowRoutes({
    router,
    context,
    store,
    campaignContractRefs,
  });

  registerCampaignPipelineOpsRoutes({
    router,
    context,
    store,
    campaignContractRefs,
  });

  registerCampaignPipelineInteropRoutes({
    router,
    context,
    store,
  });

  registerCampaignPipelineAutomationRoutes({
    router,
    context,
    store,
  });

  registerCampaignPipelineBriefRoutes({
    router,
    context,
    store,
  });

  registerCampaignPipelineProductionQaRoutes({
    router,
    context,
    store,
  });

  registerCampaignPipelineSignalsRoutes({
    router,
    context,
    store,
  });

  return router;
};
