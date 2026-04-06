import assert from "node:assert/strict";
import { test } from "node:test";
import { CAMPAIGN_PIPELINE_EVENT_TYPES } from "./campaignPipelineEventTypes";

test("campaign pipeline event type constants keep expected compatibility values", () => {
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.BRIEF_VALIDATED, "brief.validated");
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.CONCEPT_GENERATED, "concept.generated");
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.TRELLO_INGEST_RECEIVED, "trello.ingest.received");
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.TRELLO_POLL_COMPLETED, "trello.poll.completed");
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.WORKFLOW_INTEROP_DISPATCH_REQUESTED, "workflow.interop.dispatch.requested");
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.WORKFLOW_INTEROP_CALLBACK_RECONCILED, "workflow.interop.callback.reconciled");
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.QA_REVIEW_CREATED, "qa.review.created");
  assert.equal(CAMPAIGN_PIPELINE_EVENT_TYPES.DISTRIBUTION_PUBLISHED, "distribution.published");
});
