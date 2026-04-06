import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dispatchCampaignPipelineExternalOrchestratorRun,
  reconcileCampaignPipelineExternalOrchestratorCallback,
} from "./campaignPipelineInteropOrchestration";

test("dispatchCampaignPipelineExternalOrchestratorRun validates required correlation id", () => {
  const result = dispatchCampaignPipelineExternalOrchestratorRun({
    executorId: "n8n",
    workflowId: "wf_1",
    triggerType: "manual",
    correlationId: "   ",
    payload: {},
    dispatchPayload: {},
    requestedByUserId: "user_1",
    deps: {
      asString: () => null,
      runWorkflowExecution: () => ({ error: "workflow_not_found" }),
      createDispatchId: () => "dispatch_1",
      nextTimelineIndexForExecution: () => 1,
      recordEvent: () => undefined,
    },
  });
  assert.deepEqual(result, { error: "correlation_id_required" });
});

test("dispatchCampaignPipelineExternalOrchestratorRun returns workflow_not_found passthrough", () => {
  const result = dispatchCampaignPipelineExternalOrchestratorRun({
    executorId: "n8n",
    workflowId: "wf_missing",
    triggerType: "manual",
    correlationId: "corr_1",
    payload: {},
    dispatchPayload: {},
    requestedByUserId: "user_1",
    deps: {
      asString: () => null,
      runWorkflowExecution: () => ({ error: "workflow_not_found" }),
      createDispatchId: () => "dispatch_1",
      nextTimelineIndexForExecution: () => 1,
      recordEvent: () => undefined,
    },
  });
  assert.deepEqual(result, { error: "workflow_not_found" });
});

test("dispatchCampaignPipelineExternalOrchestratorRun emits interop dispatch metadata on success", () => {
  const events: Array<{ eventType: string }> = [];
  const result = dispatchCampaignPipelineExternalOrchestratorRun({
    executorId: "n8n",
    workflowId: "wf_1",
    triggerType: "manual",
    correlationId: "corr_1",
    payload: { source: "manual" },
    dispatchPayload: { run: "payload" },
    requestedByUserId: "user_1",
    deps: {
      asString: (value) => (typeof value === "string" ? value : null),
      runWorkflowExecution: () => ({ id: "exec_1", workflowId: "wf_1", status: "paused" }),
      createDispatchId: () => "dispatch_1",
      nextTimelineIndexForExecution: () => 5,
      recordEvent: (event) => {
        events.push({ eventType: event.eventType });
      },
    },
  });
  assert.ok(!("error" in result));
  assert.equal(result.interopDispatch.dispatchId, "dispatch_1");
  assert.equal(result.interopDispatch.run.executionId, "exec_1");
  assert.equal(events.length, 1);
});

test("reconcileCampaignPipelineExternalOrchestratorCallback handles not_found and mismatch", () => {
  const notFound = reconcileCampaignPipelineExternalOrchestratorCallback({
    executorId: "n8n",
    executionId: "exec_missing",
    correlationId: "corr_1",
    callbackStatus: "acknowledged",
    callbackEventType: "event",
    callbackPayload: {},
    reconciledByUserId: "user_1",
    deps: {
      getWorkflowExecutionRecordById: () => null,
      nextTimelineIndexForExecution: () => 1,
      recordEvent: () => undefined,
    },
  });
  assert.deepEqual(notFound, { error: "execution_not_found" });

  const mismatch = reconcileCampaignPipelineExternalOrchestratorCallback({
    executorId: "n8n",
    executionId: "exec_1",
    correlationId: "corr_wrong",
    callbackStatus: "acknowledged",
    callbackEventType: "event",
    callbackPayload: {},
    reconciledByUserId: "user_1",
    deps: {
      getWorkflowExecutionRecordById: () => ({
        executionId: "exec_1",
        workflowId: "wf_1",
        correlationId: "corr_1",
        status: "paused",
      }),
      nextTimelineIndexForExecution: () => 1,
      recordEvent: () => undefined,
    },
  });
  assert.deepEqual(mismatch, { error: "correlation_mismatch" });
});

test("reconcileCampaignPipelineExternalOrchestratorCallback emits and returns callback summary", () => {
  const events: Array<{ eventType: string }> = [];
  const result = reconcileCampaignPipelineExternalOrchestratorCallback({
    executorId: "n8n",
    executionId: "exec_2",
    correlationId: "corr_2",
    callbackStatus: "succeeded",
    callbackEventType: "event.done",
    callbackPayload: { ok: true },
    reconciledByUserId: "user_2",
    deps: {
      getWorkflowExecutionRecordById: () => ({
        executionId: "exec_2",
        workflowId: "wf_2",
        correlationId: "corr_2",
        status: "completed",
      }),
      nextTimelineIndexForExecution: () => 9,
      recordEvent: (event) => events.push({ eventType: event.eventType }),
    },
  });
  assert.ok(!("error" in result));
  assert.equal(result.executionId, "exec_2");
  assert.equal(result.callbackStatus, "succeeded");
  assert.equal(events.length, 2);
});
