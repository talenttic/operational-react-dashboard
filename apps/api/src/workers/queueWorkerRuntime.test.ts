import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultQueueHandlerRegistry,
  isTerminalAttempt,
  normalizeQueueWorkerJobData,
  queueNames,
  resolveQueueHandler,
  resolveQueueIdempotencyKey,
} from "./queueWorkerRuntime";

test("queue worker runtime exposes handler defaults for all supported queues", () => {
  const registry = createDefaultQueueHandlerRegistry(0);
  for (const queueName of queueNames) {
    assert.equal(typeof registry[queueName].default, "function");
  }
});

test("resolveQueueHandler falls back to default handler for unknown step", async () => {
  const registry = createDefaultQueueHandlerRegistry(0);
  const fallback = resolveQueueHandler(registry, "ai_processing", "unknown_step");
  const result = await fallback(
    {
      workflowId: "wf_1",
    },
    {
      queueName: "ai_processing",
      stepName: "unknown_step",
      jobId: "job_1",
      attempt: 1,
      maxAttempts: 3,
      correlationId: "corr_1",
      idempotencyKey: "ai_processing:wf_1:unknown_step:corr_1",
    },
  );
  assert.equal(result.status, "completed");
});

test("resolveQueueIdempotencyKey prefers explicit idempotency key", () => {
  const key = resolveQueueIdempotencyKey("trello_ingest", "job_1", "sync_card", {
    workflowId: "wf_1",
    correlationId: "corr_1",
    idempotencyKey: "idemp_1",
  });
  assert.equal(key, "trello_ingest:idemp_1");
});

test("resolveQueueIdempotencyKey falls back to workflow + correlation", () => {
  const key = resolveQueueIdempotencyKey("rag_enrichment", "job_1", "index", {
    workflowId: "wf_rag",
    correlationId: "corr_x",
  });
  assert.equal(key, "rag_enrichment:wf_rag:index:corr_x");
});

test("normalizeQueueWorkerJobData parses payload JSON", () => {
  const data = normalizeQueueWorkerJobData({
    workflowId: "wf_1",
    payload: JSON.stringify({ nested: { ok: true } }),
  });
  assert.deepEqual(data.payload, { nested: { ok: true } });
});

test("isTerminalAttempt is deterministic", () => {
  assert.equal(isTerminalAttempt(1, 3), false);
  assert.equal(isTerminalAttempt(2, 3), false);
  assert.equal(isTerminalAttempt(3, 3), true);
  assert.equal(isTerminalAttempt(5, 3), true);
});
