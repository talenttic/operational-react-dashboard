export const CAMPAIGN_PIPELINE_EVENT_TYPES = {
  BRIEF_VALIDATED: "brief.validated",
  CONCEPT_GENERATED: "concept.generated",
  CONCEPT_APPROVED: "concept.approved",
  CONCEPT_AMEND_REQUESTED: "concept.amend_requested",
  CONCEPT_ESCALATED_MANUAL: "concept.escalated_manual",
  TRELLO_INGEST_RECEIVED: "trello.ingest.received",
  TRELLO_POLL_COMPLETED: "trello.poll.completed",
  WORKFLOW_INTEROP_DISPATCH_REQUESTED: "workflow.interop.dispatch.requested",
  WORKFLOW_INTEROP_CALLBACK_RECONCILED: "workflow.interop.callback.reconciled",
  SIGNALS_EVALUATED: "signals.evaluated",
  PRODUCTION_DISPATCHED: "production.dispatched",
  PRODUCTION_FAILED: "production.failed",
  PRODUCTION_SUCCEEDED: "production.succeeded",
  AUTOMATION_WORKER_CONFIG_UPDATED: "automation.worker.config.updated",
  QA_REVIEW_CREATED: "qa.review.created",
  QA_APPROVED: "qa.approved",
  QA_REWORK_REQUIRED: "qa.rework_required",
  QA_ESCALATED_MANUAL: "qa.escalated_manual",
  DISTRIBUTION_PUBLISHED: "distribution.published",
} as const;

export type CampaignPipelineEventTypeValue =
  (typeof CAMPAIGN_PIPELINE_EVENT_TYPES)[keyof typeof CAMPAIGN_PIPELINE_EVENT_TYPES];
