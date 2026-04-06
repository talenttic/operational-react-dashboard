import assert from "node:assert/strict";
import { test } from "node:test";
import {
  emitQueueJobLifecycleEvents,
  type QueueOpsWorkflowLifecycleJob,
} from "./queueOpsWorkflowEvents";
import type { WorkflowRunEventEmission } from "./workflowRunEventEmitter";

const buildJob = (state: QueueOpsWorkflowLifecycleJob["state"]): QueueOpsWorkflowLifecycleJob => ({
  id: "job_1",
  queueName: "trello_ingest",
  workflowId: "wf_1",
  stepName: "ingest",
  state,
  attempts: 2,
  maxAttempts: 3,
  error: state === "failed" ? "timeout" : null,
  payload: JSON.stringify({ correlationId: "corr_1" }),
});

test("emitQueueJobLifecycleEvents emits failed sequence including run terminal failed", () => {
  const events: WorkflowRunEventEmission[] = [];

  emitQueueJobLifecycleEvents({
    emitEvent: (event) => events.push(event),
    job: buildJob("failed"),
    source: "queue-ops.retry",
  });

  assert.deepEqual(
    events.map((event) => event.eventType),
    [
      "trigger.received",
      "trigger.normalized",
      "profile.resolved",
      "workflow.step.started",
      "workflow.step.failed",
      "workflow.run.failed",
    ],
  );
});

test("emitQueueJobLifecycleEvents emits completed sequence including run terminal completed", () => {
  const events: WorkflowRunEventEmission[] = [];

  emitQueueJobLifecycleEvents({
    emitEvent: (event) => events.push(event),
    job: buildJob("completed"),
    source: "queue-ops.create",
  });

  assert.deepEqual(
    events.map((event) => event.eventType),
    [
      "trigger.received",
      "trigger.normalized",
      "profile.resolved",
      "workflow.step.started",
      "workflow.step.completed",
      "workflow.run.completed",
    ],
  );
});

test("emitQueueJobLifecycleEvents emits paused terminal sequence for cancelled jobs", () => {
  const events: WorkflowRunEventEmission[] = [];

  emitQueueJobLifecycleEvents({
    emitEvent: (event) => events.push(event),
    job: buildJob("cancelled"),
    source: "queue-ops.create",
  });

  assert.deepEqual(
    events.map((event) => event.eventType),
    [
      "trigger.received",
      "trigger.normalized",
      "profile.resolved",
      "workflow.step.started",
      "workflow.step.paused",
      "workflow.run.paused",
    ],
  );
});
