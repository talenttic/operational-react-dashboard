import assert from "node:assert/strict";
import { test } from "node:test";
import {
  emitWorkflowActionDispatchedEvent,
  emitWorkflowRunPreludeEvents,
  emitWorkflowRunTerminalEvent,
  emitWorkflowStepStartedEvent,
  emitWorkflowStepTerminalEvent,
  type WorkflowRunEventEmission,
} from "./workflowRunEventEmitter";

test("emitWorkflowRunPreludeEvents emits canonical trigger/profile sequence", () => {
  const events: WorkflowRunEventEmission[] = [];

  emitWorkflowRunPreludeEvents({
    emitEvent: (event) => events.push(event),
    source: "queue-ops.create",
    triggerPayload: {
      queueName: "trello_ingest",
      state: "queued",
    },
    normalizedPayload: {
      queueName: "trello_ingest",
      workflowId: "wf_1",
    },
    profileId: "queue:trello_ingest",
    profilePayload: {
      queueName: "trello_ingest",
    },
  });

  assert.equal(events.length, 3);
  assert.equal(events[0].eventType, "trigger.received");
  assert.equal(events[0].payload.source, "queue-ops.create");
  assert.equal(events[1].eventType, "trigger.normalized");
  assert.equal(events[2].eventType, "profile.resolved");
  assert.equal(events[2].payload.profileId, "queue:trello_ingest");
});

test("emitWorkflow step/action/terminal helpers emit standardized event names", () => {
  const events: WorkflowRunEventEmission[] = [];

  emitWorkflowStepStartedEvent({
    emitEvent: (event) => events.push(event),
    stepId: "dispatch",
    payload: { queueName: "indesign_push" },
  });
  emitWorkflowActionDispatchedEvent({
    emitEvent: (event) => events.push(event),
    stepId: "dispatch",
    payload: { action: "retry" },
  });
  emitWorkflowStepTerminalEvent({
    emitEvent: (event) => events.push(event),
    stepId: "dispatch",
    status: "failed",
    payload: { reason: "max_attempts" },
  });
  emitWorkflowRunTerminalEvent({
    emitEvent: (event) => events.push(event),
    status: "paused",
    payload: { pauseReason: "approval_required" },
  });

  assert.deepEqual(
    events.map((event) => event.eventType),
    [
      "workflow.step.started",
      "workflow.action.dispatched",
      "workflow.step.failed",
      "workflow.run.paused",
    ],
  );
});
