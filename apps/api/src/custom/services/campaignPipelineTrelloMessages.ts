import type { CampaignPipelineQueueTrelloUpdateInput } from "./campaignPipelineTrelloStore";

export const buildCampaignTrelloValidationUpdate = (input: {
  briefId: string;
  status: string;
  validationErrors: string[];
  nextStage: string;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_a_validation",
  message:
    input.validationErrors.length > 0
      ? `Brief validation failed. Missing fields: ${input.validationErrors.join(", ")}`
      : "Brief validated and moved to Stage B.",
  payload: {
    status: input.status,
    missingFields: input.validationErrors,
    nextStage: input.nextStage,
  },
});

export const buildCampaignTrelloConceptGeneratedUpdate = (input: {
  briefId: string;
  conceptId: string;
  conceptMode: string;
  amendRound: number;
  maxAmendRounds: number;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_b_concept",
  message:
    input.conceptMode === "automated"
      ? `Automated concept generated (round ${input.amendRound}/${input.maxAmendRounds}).`
      : `Manual concept assignment created (round ${input.amendRound}/${input.maxAmendRounds}).`,
  payload: {
    conceptId: input.conceptId,
    conceptMode: input.conceptMode,
    amendRound: input.amendRound,
    maxAmendRounds: input.maxAmendRounds,
    nextStage: "stage_b_review",
  },
});

export const buildCampaignTrelloConceptApprovedUpdate = (input: {
  briefId: string;
  conceptId: string;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_b_concept",
  message: "Concept approved. Moving to Stage C production.",
  payload: {
    conceptId: input.conceptId,
    status: "approved",
    nextStage: "stage_c_ready",
  },
});

export const buildCampaignTrelloConceptAmendOrEscalatedUpdate = (input: {
  briefId: string;
  conceptId: string;
  escalated: boolean;
  status: "amend_requested" | "escalated_manual";
  nextStage: "stage_b_review" | "manual_intervention_required";
  amendRound: number;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_b_concept",
  message: input.escalated
    ? "Concept amend limit reached. Escalated to manual intervention."
    : "Concept amend requested. Regenerate concept for next round.",
  payload: {
    conceptId: input.conceptId,
    status: input.status,
    nextStage: input.nextStage,
    amendRound: input.amendRound,
  },
});

export const buildCampaignTrelloSignalUpdate = (input: {
  briefId: string;
  message: string;
  decision: string;
  reasonCode: string;
  escalationTarget: string | null;
  nextStage: string;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_b_gate",
  message: input.message,
  payload: {
    decision: input.decision,
    reasonCode: input.reasonCode,
    escalationTarget: input.escalationTarget,
    nextStage: input.nextStage,
  },
});

export const buildCampaignTrelloQaReviewCreatedUpdate = (input: {
  briefId: string;
  reviewId: string;
  productionJobId: string;
  amendRound: number;
  maxAmendRounds: number;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_d_qa",
  message: `QA review created (round ${input.amendRound}/${input.maxAmendRounds}).`,
  payload: {
    reviewId: input.reviewId,
    productionJobId: input.productionJobId,
    amendRound: input.amendRound,
    maxAmendRounds: input.maxAmendRounds,
  },
});

export const buildCampaignTrelloQaApprovedUpdate = (input: {
  briefId: string;
  reviewId: string;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_d_qa",
  message: "Stakeholder QA approved. Ready for Stage E distribution publish.",
  payload: {
    reviewId: input.reviewId,
    status: "approved",
    nextStage: "stage_e_ready",
  },
});

export const buildCampaignTrelloQaReworkOrEscalatedUpdate = (input: {
  briefId: string;
  reviewId: string;
  escalated: boolean;
  status: "rework_required" | "escalated_manual";
  nextStage: "stage_c_rework" | "manual_intervention_required";
  amendRound: number;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_d_qa",
  message: input.escalated
    ? "QA rework limit reached. Escalated to manual intervention."
    : "QA requested rework. Returning to Stage C production.",
  payload: {
    reviewId: input.reviewId,
    status: input.status,
    nextStage: input.nextStage,
    amendRound: input.amendRound,
  },
});

export const buildCampaignTrelloDistributionPublishedUpdate = (input: {
  briefId: string;
  provider: string;
  distributionId: string;
  folderPath: string;
  assetCount: number;
}): CampaignPipelineQueueTrelloUpdateInput => ({
  briefId: input.briefId,
  stage: "stage_e_distribution",
  message: `Assets published to ${input.provider} at ${input.folderPath}. Campaign marked complete.`,
  payload: {
    distributionId: input.distributionId,
    folderPath: input.folderPath,
    assetCount: input.assetCount,
    status: "campaign_complete",
  },
});
