import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createSqliteWorkflowRunEventStore } from "./workflowRunEventStore";

test("workflow run event store records and lists events with explicit correlation id", () => {
  const db = new DatabaseSync(":memory:");
  const store = createSqliteWorkflowRunEventStore({
    db,
    tableName: "workflow_run_events_test_a",
    idPrefix: "evt",
  });

  store.record({
    runId: "run_1",
    correlationId: "corr_1",
    eventType: "trigger.received",
    payload: { source: "unit" },
  });

  const events = store.list("run_1", 10);
  assert.equal(events.length, 1);
  assert.equal(events[0].correlationId, "corr_1");
  assert.equal(events[0].eventType, "trigger.received");
});

test("workflow run event store reuses last correlation id when enabled", () => {
  const db = new DatabaseSync(":memory:");
  const store = createSqliteWorkflowRunEventStore({
    db,
    tableName: "workflow_run_events_test_b",
    idPrefix: "evt",
    reuseLastCorrelationId: true,
  });

  store.record({
    runId: "run_2",
    correlationId: "corr_existing",
    eventType: "trigger.received",
    payload: { source: "unit" },
  });
  store.record({
    runId: "run_2",
    eventType: "workflow.step.started",
    payload: { step: "dispatch" },
  });

  const events = store.list("run_2", 10);
  const started = events.find((event) => event.eventType === "workflow.step.started");
  assert.equal(started?.correlationId, "corr_existing");
});

test("workflow run event store derives correlation id from source payload json", () => {
  const db = new DatabaseSync(":memory:");
  const store = createSqliteWorkflowRunEventStore({
    db,
    tableName: "workflow_run_events_test_c",
    idPrefix: "evt",
  });

  store.record({
    runId: "run_3",
    eventType: "trigger.received",
    payload: { source: "unit" },
    correlationSourceJson: JSON.stringify({ correlationId: "corr_payload" }),
  });

  const events = store.list("run_3", 10);
  assert.equal(events.length, 1);
  assert.equal(events[0].correlationId, "corr_payload");
});
