import type { CampaignAutomationSuggestedAction } from "./campaignPipelineAutomationPlanning";

type CampaignAutomationBriefForProduction = {
  id: string;
  parsed: {
    brandAssets: {
      cantoRef: string;
    };
    requiredFormats: string[];
    campaignName: string;
    assetTier: string;
  };
};

type CampaignAutomationExecutionDeps = {
  getBrief: (briefId: string) => CampaignAutomationBriefForProduction | null;
  generateConcept: (briefId: string) => boolean;
  approveConcept: (briefId: string) => boolean;
  dispatchProduction: (input: {
    briefId: string;
    payload: {
      masterAsset: string;
      targets: Array<{
        formatKey: string;
      }>;
      campaignContext: {
        campaignId: string;
        campaignName: string;
        tier: string;
      };
    };
  }) => {
    jobId: string;
  } | null;
  executeProductionJob: (jobId: string) => {
    status: string;
  } | null;
  getLatestSucceededProductionJobId: (briefId: string) => string | null;
  createQaReview: (input: { briefId: string; productionJobId: string }) => boolean;
  approveQa: (briefId: string) => boolean;
  publishDistribution: (briefId: string) => boolean;
};

export type CampaignAutomationActionExecutionResult<TBriefStatus extends string> =
  | {
      outcome: "continued";
    }
  | {
      outcome: "terminal";
      mode: "not_found" | "failed";
      briefId: string;
      finalStatusForRecord?: TBriefStatus;
    };

export const executeCampaignPipelineAutomationAction = (input: {
  plan: {
    briefId: string;
    status: string | "not_found";
    suggestedAction: CampaignAutomationSuggestedAction;
  };
  steps: string[];
  deps: CampaignAutomationExecutionDeps;
}): CampaignAutomationActionExecutionResult<string> => {
  const { plan, steps, deps } = input;
  const failTerminal: CampaignAutomationActionExecutionResult<string> = {
    outcome: "terminal",
    mode: "failed",
    briefId: plan.briefId,
    finalStatusForRecord: plan.status === "not_found" ? undefined : plan.status,
  };

  if (plan.suggestedAction === "generate_concept") {
    if (!deps.generateConcept(plan.briefId)) {
      return failTerminal;
    }
    steps.push("stage_b.concept_generated");
    return { outcome: "continued" };
  }

  if (plan.suggestedAction === "approve_concept") {
    if (!deps.approveConcept(plan.briefId)) {
      return failTerminal;
    }
    steps.push("stage_b.concept_approved");
    return { outcome: "continued" };
  }

  if (plan.suggestedAction === "dispatch_and_execute_production") {
    const brief = deps.getBrief(plan.briefId);
    if (!brief) {
      return {
        outcome: "terminal",
        mode: "not_found",
        briefId: plan.briefId,
      };
    }

    const dispatch = deps.dispatchProduction({
      briefId: plan.briefId,
      payload: {
        masterAsset: `${brief.parsed.brandAssets.cantoRef}/master.indd`,
        targets: brief.parsed.requiredFormats.map((formatKey) => ({ formatKey })),
        campaignContext: {
          campaignId: brief.id,
          campaignName: brief.parsed.campaignName,
          tier: brief.parsed.assetTier,
        },
      },
    });
    if (!dispatch) {
      return failTerminal;
    }

    const executed = deps.executeProductionJob(dispatch.jobId);
    if (!executed || executed.status !== "succeeded") {
      return failTerminal;
    }

    steps.push("stage_c.production_succeeded");
    return { outcome: "continued" };
  }

  if (plan.suggestedAction === "create_qa_review") {
    const jobId = deps.getLatestSucceededProductionJobId(plan.briefId);
    if (!jobId) {
      return failTerminal;
    }
    if (!deps.createQaReview({ briefId: plan.briefId, productionJobId: jobId })) {
      return failTerminal;
    }
    steps.push("stage_d.qa_review_created");
    return { outcome: "continued" };
  }

  if (plan.suggestedAction === "approve_qa") {
    if (!deps.approveQa(plan.briefId)) {
      return failTerminal;
    }
    steps.push("stage_d.qa_approved");
    return { outcome: "continued" };
  }

  if (plan.suggestedAction === "publish_distribution") {
    if (!deps.publishDistribution(plan.briefId)) {
      return failTerminal;
    }
    steps.push("stage_e.distribution_published");
    return { outcome: "continued" };
  }

  return failTerminal;
};
