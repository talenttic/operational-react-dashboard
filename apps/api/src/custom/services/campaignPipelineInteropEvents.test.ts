import assert from "node:assert/strict";
import { test } from "node:test";
import {
  recordCampaignPipelineInteropCallbackReconciled,
  recordCampaignPipelineInteropDispatchRequested,
} from "./campaignPipelineInteropEvents";
import { CAMPAIGN_PIPELINE_EVENT_TYPES } from "./campaignPipelineEventTypes";

type RecordedEvent = {
  briefId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
};

test("recordCampaignPipelineInteropDispatchRequested emits dispatch event with timeline index", () => {
  const events: RecordedEvent[] = [];
  recordCampaignPipelineInteropDispatchRequested({
    workflowId: "wf_1",
    executionId: "exec_1",
    correlationId: "corr_1",
    executorId: "n8n",
    dispatchId: "dispatch_1",
    requestedByUserId: "user_1",
    payload: { run: "payload" },
    nextTimelineIndex: () => 3,
    recordEvent: (event) => events.push(event),
  });

  assert.equal(events.length, 1);
  assert.equal(events[0].eventType, CAMPAIGN_PIPELINE_EVENT_TYPES.WORKFLOW_INTEROP_DISPATCH_REQUESTED);
  assert.equal(events[0].payload.timelineIndex, 3);
  assert.equal(events[0].payload.executorId, "n8n");
});

test("recordCampaignPipelineInteropCallbackReconciled emits reconcile and mapped terminal events", () => {
  const events: RecordedEvent[] = [];
  let timeline = 10;
  recordCampaignPipelineInteropCallbackReconciled({
    workflowId: "wf_2",
    executionId: "exec_2",
    correlationId: "corr_2",
    executorId: "n8n",
    callbackStatus: "succeeded",
    callbackEventType: "callback.completed",
    callbackPayload: { ok: true },
    reconciledByUserId: "user_2",
    executionStatus: "completed",
    nextTimelineIndex: () => {
      timeline += 1;
      return timeline;
    },
    recordEvent: (event) => events.push(event),
  });

  assert.equal(events.length, 2);
  assert.equal(events[0].eventType, CAMPAIGN_PIPELINE_EVENT_TYPES.WORKFLOW_INTEROP_CALLBACK_RECONCILED);
  assert.equal(events[1].eventType, "workflow.run.completed");
  assert.equal(events[0].payload.timelineIndex, 11);
  assert.equal(events[1].payload.timelineIndex, 12);
  assert.equal(events[1].payload.source, "external-orchestrator-callback");
});

test("recordCampaignPipelineInteropCallbackReconciled does not emit mapped terminal event for acknowledged status", () => {
  const events: RecordedEvent[] = [];
  recordCampaignPipelineInteropCallbackReconciled({
    workflowId: "wf_3",
    executionId: "exec_3",
    correlationId: "corr_3",
    executorId: "n8n",
    callbackStatus: "acknowledged",
    callbackEventType: "callback.ack",
    callbackPayload: { ok: true },
    reconciledByUserId: "user_3",
    executionStatus: "paused",
    nextTimelineIndex: () => 1,
    recordEvent: (event) => events.push(event),
  });

  assert.equal(events.length, 1);
  assert.equal(events[0].eventType, CAMPAIGN_PIPELINE_EVENT_TYPES.WORKFLOW_INTEROP_CALLBACK_RECONCILED);
});
