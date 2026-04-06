import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveCampaignPipelineWorkerIntervalMs, startCampaignPipelineWorkerScheduler } from "./campaignPipelineWorkerBootstrap";

test("resolveCampaignPipelineWorkerIntervalMs clamps invalid and too-small values", () => {
  assert.equal(resolveCampaignPipelineWorkerIntervalMs(undefined), 60000);
  assert.equal(resolveCampaignPipelineWorkerIntervalMs("not-a-number"), 60000);
  assert.equal(resolveCampaignPipelineWorkerIntervalMs("250"), 1000);
  assert.equal(resolveCampaignPipelineWorkerIntervalMs("15000"), 15000);
});

test("startCampaignPipelineWorkerScheduler returns disabled without creating timer", () => {
  let created = 0;
  let intervalCalls = 0;
  const result = startCampaignPipelineWorkerScheduler({
    env: { CAMPAIGN_PIPELINES_WORKER_ENABLED: "false" },
    createStore: () => {
      created += 1;
      return { runWorkerIfDue: () => undefined };
    },
    deps: {
      asBoolean: (value) => String(value).toLowerCase() === "true",
      setInterval: () => {
        intervalCalls += 1;
        return {};
      },
    },
  });
  assert.deepEqual(result, { enabled: false, intervalMs: 60000 });
  assert.equal(created, 0);
  assert.equal(intervalCalls, 0);
});

test("startCampaignPipelineWorkerScheduler starts timer and runs worker safely", () => {
  let runCalls = 0;
  let unrefCalls = 0;
  const result = startCampaignPipelineWorkerScheduler({
    env: {
      CAMPAIGN_PIPELINES_WORKER_ENABLED: "true",
      CAMPAIGN_PIPELINES_WORKER_INTERVAL_MS: "12000",
    },
    createStore: () => ({
      runWorkerIfDue: () => {
        runCalls += 1;
        throw new Error("boom");
      },
    }),
    deps: {
      asBoolean: (value) => String(value).toLowerCase() === "true",
      setInterval: (fn, ms) => {
        assert.equal(ms, 12000);
        fn();
        return {
          unref: () => {
            unrefCalls += 1;
          },
        };
      },
    },
  });

  assert.deepEqual(result, { enabled: true, intervalMs: 12000 });
  assert.equal(runCalls, 1);
  assert.equal(unrefCalls, 1);
});
