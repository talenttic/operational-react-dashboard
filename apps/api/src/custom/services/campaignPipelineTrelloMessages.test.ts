import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCampaignTrelloConceptAmendOrEscalatedUpdate,
  buildCampaignTrelloConceptApprovedUpdate,
  buildCampaignTrelloConceptGeneratedUpdate,
  buildCampaignTrelloDistributionPublishedUpdate,
  buildCampaignTrelloQaApprovedUpdate,
  buildCampaignTrelloQaReviewCreatedUpdate,
  buildCampaignTrelloQaReworkOrEscalatedUpdate,
  buildCampaignTrelloSignalUpdate,
  buildCampaignTrelloValidationUpdate,
} from "./campaignPipelineTrelloMessages";

test("validation builder handles failed and successful validation payloads", () => {
  const failed = buildCampaignTrelloValidationUpdate({
    briefId: "brief_1",
    status: "validation_failed",
    validationErrors: ["campaignName", "keyMessaging"],
    nextStage: "stage_a_rework",
  });
  assert.equal(failed.stage, "stage_a_validation");
  assert.match(failed.message, /Brief validation failed/);
  assert.deepEqual(failed.payload.missingFields, ["campaignName", "keyMessaging"]);

  const success = buildCampaignTrelloValidationUpdate({
    briefId: "brief_1",
    status: "validated",
    validationErrors: [],
    nextStage: "stage_b_ready",
  });
  assert.equal(success.message, "Brief validated and moved to Stage B.");
  assert.equal(success.payload.nextStage, "stage_b_ready");
});

test("concept builders generate deterministic stage and status payloads", () => {
  const generated = buildCampaignTrelloConceptGeneratedUpdate({
    briefId: "brief_2",
    conceptId: "concept_2",
    conceptMode: "automated",
    amendRound: 1,
    maxAmendRounds: 2,
  });
  assert.equal(generated.stage, "stage_b_concept");
  assert.match(generated.message, /Automated concept generated/);
  assert.equal(generated.payload.nextStage, "stage_b_review");

  const approved = buildCampaignTrelloConceptApprovedUpdate({
    briefId: "brief_2",
    conceptId: "concept_2",
  });
  assert.equal(approved.payload.status, "approved");
  assert.equal(approved.payload.nextStage, "stage_c_ready");

  const escalated = buildCampaignTrelloConceptAmendOrEscalatedUpdate({
    briefId: "brief_2",
    conceptId: "concept_2",
    escalated: true,
    status: "escalated_manual",
    nextStage: "manual_intervention_required",
    amendRound: 2,
  });
  assert.match(escalated.message, /Escalated to manual intervention/);
  assert.equal(escalated.payload.status, "escalated_manual");
});

test("signal, qa, and distribution builders map to expected stage contracts", () => {
  const signal = buildCampaignTrelloSignalUpdate({
    briefId: "brief_3",
    message: "Signal evaluated.",
    decision: "pause",
    reasonCode: "conflict",
    escalationTarget: null,
    nextStage: "stage_b_review",
  });
  assert.equal(signal.stage, "stage_b_gate");
  assert.equal(signal.payload.escalationTarget, null);

  const qaCreated = buildCampaignTrelloQaReviewCreatedUpdate({
    briefId: "brief_3",
    reviewId: "qa_1",
    productionJobId: "prod_1",
    amendRound: 1,
    maxAmendRounds: 3,
  });
  assert.equal(qaCreated.stage, "stage_d_qa");

  const qaApproved = buildCampaignTrelloQaApprovedUpdate({
    briefId: "brief_3",
    reviewId: "qa_1",
  });
  assert.equal(qaApproved.payload.nextStage, "stage_e_ready");

  const qaRework = buildCampaignTrelloQaReworkOrEscalatedUpdate({
    briefId: "brief_3",
    reviewId: "qa_1",
    escalated: false,
    status: "rework_required",
    nextStage: "stage_c_rework",
    amendRound: 2,
  });
  assert.match(qaRework.message, /QA requested rework/);

  const distribution = buildCampaignTrelloDistributionPublishedUpdate({
    briefId: "brief_3",
    provider: "canto",
    distributionId: "dist_1",
    folderPath: "folder/path",
    assetCount: 6,
  });
  assert.equal(distribution.stage, "stage_e_distribution");
  assert.equal(distribution.payload.status, "campaign_complete");
});
