import { CAMPAIGN_PIPELINE_EVENT_TYPES } from "./campaignPipelineEventTypes";

export type CampaignPipelineInteropCallbackStatus = "acknowledged" | "succeeded" | "failed" | "paused";

export const recordCampaignPipelineInteropDispatchRequested = (input: {
  workflowId: string;
  executionId: string;
  correlationId: string;
  executorId: string;
  dispatchId: string;
  requestedByUserId: string;
  payload: Record<string, unknown>;
  nextTimelineIndex: () => number;
  recordEvent: (input: { briefId: string | null; eventType: string; payload: Record<string, unknown> }) => void;
}): void => {
  input.recordEvent({
    briefId: null,
    eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.WORKFLOW_INTEROP_DISPATCH_REQUESTED,
    payload: {
      workflowId: input.workflowId,
      executionId: input.executionId,
      correlationId: input.correlationId,
      executorId: input.executorId,
      dispatchId: input.dispatchId,
      requestedByUserId: input.requestedByUserId,
      payload: input.payload,
      timelineIndex: input.nextTimelineIndex(),
    },
  });
};

export const recordCampaignPipelineInteropCallbackReconciled = (input: {
  workflowId: string;
  executionId: string;
  correlationId: string;
  executorId: string;
  callbackStatus: CampaignPipelineInteropCallbackStatus;
  callbackEventType: string;
  callbackPayload: Record<string, unknown>;
  reconciledByUserId: string;
  executionStatus: string;
  nextTimelineIndex: () => number;
  recordEvent: (input: { briefId: string | null; eventType: string; payload: Record<string, unknown> }) => void;
}): void => {
  input.recordEvent({
    briefId: null,
    eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.WORKFLOW_INTEROP_CALLBACK_RECONCILED,
    payload: {
      workflowId: input.workflowId,
      executionId: input.executionId,
      correlationId: input.correlationId,
      executorId: input.executorId,
      callbackStatus: input.callbackStatus,
      callbackEventType: input.callbackEventType,
      callbackPayload: input.callbackPayload,
      reconciledByUserId: input.reconciledByUserId,
      timelineIndex: input.nextTimelineIndex(),
    },
  });

  const mappedEventType =
    input.callbackStatus === "succeeded"
      ? "workflow.run.completed"
      : input.callbackStatus === "failed"
        ? "workflow.run.failed"
        : input.callbackStatus === "paused"
          ? "workflow.run.paused"
          : null;

  if (!mappedEventType) {
    return;
  }

  input.recordEvent({
    briefId: null,
    eventType: mappedEventType,
    payload: {
      workflowId: input.workflowId,
      executionId: input.executionId,
      correlationId: input.correlationId,
      status: input.executionStatus,
      source: "external-orchestrator-callback",
      callbackStatus: input.callbackStatus,
      timelineIndex: input.nextTimelineIndex(),
    },
  });
};
