import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorkflowStepExecutor } from "./workflowStepExecutor";
import type { WorkflowRunEventEmission } from "./workflowRunEventEmitter";

test("workflow step executor emits start, custom, action, and terminal events with shared step id", () => {
  const events: WorkflowRunEventEmission[] = [];
  const executor = createWorkflowStepExecutor({
    stepId: "dispatch_guardrails",
    emitEvent: (event) => events.push(event),
  });

  executor.start({ targetSystem: "indesign" });
  executor.emit({ eventType: "policy.evaluated", payload: { outcome: "allow" } });
  executor.actionDispatched({ action: "dispatch" });
  executor.complete({ outcome: "allow" });

  assert.deepEqual(
    events.map((event) => event.eventType),
    [
      "workflow.step.started",
      "policy.evaluated",
      "workflow.action.dispatched",
      "workflow.step.completed",
    ],
  );
  assert.equal(events.every((event) => event.stepId === "dispatch_guardrails"), true);
});

test("workflow step executor maps finish status to terminal lifecycle event", () => {
  const events: WorkflowRunEventEmission[] = [];
  const executor = createWorkflowStepExecutor({
    stepId: "dispatch",
    emitEvent: (event) => events.push(event),
  });

  executor.finish("paused", { reason: "approval_required" });
  executor.finish("failed", { reason: "policy_denied" });

  assert.deepEqual(
    events.map((event) => event.eventType),
    ["workflow.step.paused", "workflow.step.failed"],
  );
});
