import assert from "node:assert/strict";
import { test } from "node:test";
import {
  planCampaignPipelineAutomationForBrief,
  runCampaignPipelineAutomationForBrief,
} from "./campaignPipelineAutomationOrchestration";

type BriefStatus =
  | "submitted"
  | "validation_failed"
  | "validated"
  | "concept_approved"
  | "production_in_progress"
  | "qa_review"
  | "qa_amend"
  | "distribution_in_progress"
  | "completed"
  | "failed";
type ConceptMode = "automated" | "manual";
type PauseReason =
  | "brief_not_found"
  | "validation_failed"
  | "concept_manual_required"
  | "concept_review_required"
  | "qa_approval_required"
  | "manual_intervention_required"
  | "unknown_state";

test("planCampaignPipelineAutomationForBrief returns not_found for missing brief", () => {
  const planned = planCampaignPipelineAutomationForBrief<BriefStatus, ConceptMode>({
    briefId: "brief_1",
    deps: {
      getBrief: () => null,
      getLatestConcept: () => null,
      getLatestQaReview: () => null,
    },
  });
  assert.equal(planned.status, "not_found");
  assert.equal(planned.pauseReason, "brief_not_found");
});

test("runCampaignPipelineAutomationForBrief continues then completes and records run", () => {
  const recorded: Array<{ status: string; finalStatus: string }> = [];
  let planCall = 0;
  const result = runCampaignPipelineAutomationForBrief<PauseReason, BriefStatus>({
    briefId: "brief_2",
    deps: {
      nowIso: () => "2026-04-04T00:00:00.000Z",
      planAutomationForBrief: () => {
        planCall += 1;
        if (planCall === 1) {
          return {
            briefId: "brief_2",
            status: "validated",
            suggestedAction: "generate_concept",
            pauseReason: null,
          };
        }
        return {
          briefId: "brief_2",
          status: "completed",
          suggestedAction: "noop_completed",
          pauseReason: null,
        };
      },
      executeAutomationAction: ({ steps }) => {
        steps.push("stage_b.concept_generated");
        return { outcome: "continued" };
      },
      finalizeRun: ({ briefId, mode, steps, finalStatusForRecord, triggerType, startedAt, finishedAt, pauseReasonForPaused }) => {
        if (mode === "completed") {
          return {
            result: {
              briefId,
              completed: true,
              pauseReason: null,
              steps,
              finalStatus: finalStatusForRecord!,
            },
            runRecord: {
              briefId,
              triggerType,
              status: "completed",
              pauseReason: pauseReasonForPaused ?? null,
              finalStatus: finalStatusForRecord!,
              steps,
              startedAt,
              finishedAt,
            },
          };
        }
        throw new Error("unexpected mode");
      },
      recordRun: (runRecord) => {
        recorded.push({ status: runRecord.status, finalStatus: runRecord.finalStatus });
      },
      getBriefStatus: () => "validated",
      buildFallbackResult: () => ({
        briefId: "brief_2",
        completed: false,
        pauseReason: "unknown_state",
        steps: [],
        finalStatus: "validated",
      }),
    },
  });

  assert.equal(result.completed, true);
  assert.equal(result.finalStatus, "completed");
  assert.deepEqual(result.steps, ["stage_b.concept_generated"]);
  assert.deepEqual(recorded, [{ status: "completed", finalStatus: "completed" }]);
});
