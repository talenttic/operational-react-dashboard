import assert from "node:assert/strict";
import { test } from "node:test";
import { runCampaignWorkflowExecutionWithQa } from "./campaignPipelineWorkflowExecutionQaOrchestration";

type QaTestType = "ui_functional" | "security";

test("runCampaignWorkflowExecutionWithQa returns qa_generation_unavailable when jobs table is missing", () => {
  const result = runCampaignWorkflowExecutionWithQa<{ id: string }, "manual", QaTestType>({
    workflowId: "wf_1",
    triggerType: "manual",
    payload: {},
    requestedByUserId: "user_1",
    qa: {},
    deps: {
      hasTable: () => false,
      runWorkflowExecution: () => ({ id: "exec_1" }),
      generateQaCasesFromPrompt: () => ({ suiteName: "suite", cases: [] }),
      normalizeSelectedTestTypes: ({ defaultType }) => [defaultType],
      buildGeneratedTests: () => [],
      defaultTestType: "ui_functional",
      baseTagByType: { ui_functional: "@ui", security: "@security" },
      createId: () => "t_1",
      createGenerationJobId: () => "job_1",
      nowIso: () => "2026-04-03T00:00:00.000Z",
      persistGenerationJob: () => undefined,
    },
  });
  assert.deepEqual(result, { error: "qa_generation_unavailable" });
});

test("runCampaignWorkflowExecutionWithQa persists completed generation job and returns qa metadata", () => {
  const persisted: Array<Record<string, unknown>> = [];
  const result = runCampaignWorkflowExecutionWithQa<{ id: string }, "manual", QaTestType>({
    workflowId: "wf_2",
    triggerType: "manual",
    payload: { trigger: "sample" },
    requestedByUserId: "user_2",
    qa: {
      selectedTestTypes: ["ui_functional", "security"],
      scopePluginIds: ["campaign-pipelines", "qa-runner"],
      scopeRoutes: ["/a", "/b"],
    },
    deps: {
      hasTable: () => true,
      runWorkflowExecution: () => ({ id: "exec_2" }),
      generateQaCasesFromPrompt: ({ prompt, scope }) => {
        assert.match(prompt, /Validate workflow execution exec_2/);
        assert.equal(scope.pluginIds?.length, 2);
        return {
          suiteName: "Generated QA - campaign-pipelines",
          cases: [
            {
              title: "happy",
              useCase: "core flow",
              expectedResult: "success",
              priority: "high",
              steps: ["open", "submit", "verify"],
              playwrightTags: ["@smoke"],
            },
          ],
        };
      },
      normalizeSelectedTestTypes: ({ types, defaultType }) => types ?? [defaultType],
      buildGeneratedTests: ({ selectedTestTypes, createId }) =>
        selectedTestTypes.map(() => ({
          id: `gen_test_${createId()}`,
        })),
      defaultTestType: "ui_functional",
      baseTagByType: { ui_functional: "@ui", security: "@security" },
      createId: () => "abc123",
      createGenerationJobId: () => "qa_gen_1",
      nowIso: () => "2026-04-03T12:00:00.000Z",
      persistGenerationJob: (persistInput) => {
        persisted.push(persistInput);
      },
    },
  });

  if ("error" in result) {
    assert.fail(`expected success but got error: ${result.error}`);
  }
  assert.equal(result.execution.id, "exec_2");
  assert.equal(result.qa.generationJobId, "qa_gen_1");
  assert.equal(result.qa.loadedCount, 2);
  assert.equal(result.qa.loadedAt, "2026-04-03T12:00:00.000Z");
  assert.deepEqual(result.qa.selectedTestTypes, ["ui_functional", "security"]);
  assert.equal(persisted.length, 1);
  assert.equal(String(persisted[0]?.prompt).includes("exec_2"), true);
});
