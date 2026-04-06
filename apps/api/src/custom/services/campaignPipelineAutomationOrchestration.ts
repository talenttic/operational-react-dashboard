import {
  planCampaignPipelineAutomationStep,
  type CampaignAutomationPlanningResult,
  type CampaignAutomationPauseReason,
} from "./campaignPipelineAutomationPlanning";
import type { CampaignAutomationSuggestedAction } from "./campaignPipelineAutomationPlanning";
import type { CampaignAutomationActionExecutionResult } from "./campaignPipelineAutomationExecution";
import type { CampaignAutomationRunRecord } from "./campaignPipelineAutomationRunFinalize";

export type CampaignAutomationRunResult<TPauseReason extends string, TBriefStatus extends string> = {
  briefId: string;
  completed: boolean;
  pauseReason: TPauseReason | null;
  steps: string[];
  finalStatus: TBriefStatus | "not_found";
};

export const planCampaignPipelineAutomationForBrief = <TBriefStatus extends string, TConceptMode extends string>(input: {
  briefId: string;
  autoConceptApprove?: boolean;
  autoQaApprove?: boolean;
  deps: {
    getBrief: (briefId: string) => {
      id: string;
      status: TBriefStatus;
      conceptMode: TConceptMode | null;
    } | null;
    getLatestConcept: (briefId: string) => { status: string } | null;
    getLatestQaReview: (briefId: string) => { status: string } | null;
  };
}): CampaignAutomationPlanningResult<TBriefStatus, TConceptMode> => {
  const brief = input.deps.getBrief(input.briefId);
  const concept = input.deps.getLatestConcept(brief?.id ?? input.briefId);
  const qa = input.deps.getLatestQaReview(brief?.id ?? input.briefId);
  return planCampaignPipelineAutomationStep<TBriefStatus, TConceptMode>({
    briefId: input.briefId,
    brief,
    concept,
    qa,
    autoConceptApprove: input.autoConceptApprove,
    autoQaApprove: input.autoQaApprove,
  });
};

export const runCampaignPipelineAutomationForBrief = <TPauseReason extends string, TBriefStatus extends string>(input: {
  briefId: string;
  autoConceptApprove?: boolean;
  autoQaApprove?: boolean;
  triggerType?: "manual_run" | "worker_tick";
  deps: {
    nowIso: () => string;
    planAutomationForBrief: (input: {
      briefId: string;
      autoConceptApprove?: boolean;
      autoQaApprove?: boolean;
    }) => {
      briefId: string;
      status: TBriefStatus | "not_found";
      suggestedAction: CampaignAutomationSuggestedAction;
      pauseReason: TPauseReason | null;
    };
    executeAutomationAction: (input: {
      plan: {
        briefId: string;
        status: TBriefStatus | "not_found";
        suggestedAction: CampaignAutomationSuggestedAction;
      };
      steps: string[];
    }) => CampaignAutomationActionExecutionResult<TBriefStatus>;
    finalizeRun: (input: {
      briefId: string;
      mode: "not_found" | "paused" | "completed" | "failed";
      triggerType: "manual_run" | "worker_tick";
      steps: string[];
      startedAt: string;
      finishedAt: string;
      pauseReasonForPaused?: TPauseReason;
      finalStatusForRecord?: TBriefStatus;
    }) => {
      result: CampaignAutomationRunResult<TPauseReason, TBriefStatus>;
      runRecord: CampaignAutomationRunRecord<TPauseReason, TBriefStatus> | null;
    };
    recordRun: (runRecord: CampaignAutomationRunRecord<TPauseReason, TBriefStatus>) => void;
    getBriefStatus: (briefId: string) => TBriefStatus | null;
    buildFallbackResult: (input: { briefId: string; briefStatus: TBriefStatus | null; steps: string[] }) => CampaignAutomationRunResult<TPauseReason, TBriefStatus>;
  };
}): CampaignAutomationRunResult<TPauseReason, TBriefStatus> => {
  const steps: string[] = [];
  const autoConceptApprove = input.autoConceptApprove ?? true;
  const autoQaApprove = input.autoQaApprove ?? false;
  const triggerType = input.triggerType ?? "manual_run";
  const startedAt = input.deps.nowIso();

  const finalize = (terminalInput: {
    briefId: string;
    mode: "not_found" | "paused" | "completed" | "failed";
    pauseReasonForPaused?: TPauseReason;
    finalStatusForRecord?: TBriefStatus;
  }): CampaignAutomationRunResult<TPauseReason, TBriefStatus> => {
    const finalized = input.deps.finalizeRun({
      ...terminalInput,
      triggerType,
      steps,
      startedAt,
      finishedAt: input.deps.nowIso(),
    });
    if (finalized.runRecord) {
      input.deps.recordRun(finalized.runRecord);
    }
    return finalized.result;
  };

  for (let iteration = 0; iteration < 20; iteration += 1) {
    const plan = input.deps.planAutomationForBrief({
      briefId: input.briefId,
      autoConceptApprove,
      autoQaApprove,
    });

    if (plan.status === "not_found") {
      return finalize({
        briefId: input.briefId,
        mode: "not_found",
      });
    }

    if (plan.pauseReason) {
      return finalize({
        briefId: plan.briefId,
        mode: "paused",
        pauseReasonForPaused: plan.pauseReason,
        finalStatusForRecord: plan.status,
      });
    }

    if (plan.suggestedAction === "noop_completed") {
      return finalize({
        briefId: plan.briefId,
        mode: "completed",
        finalStatusForRecord: "completed" as TBriefStatus,
      });
    }

    const execution = input.deps.executeAutomationAction({
      plan,
      steps,
    });
    if (execution.outcome === "continued") {
      continue;
    }
    if (execution.mode === "not_found") {
      return finalize({
        briefId: execution.briefId,
        mode: "not_found",
      });
    }
    return finalize({
      briefId: execution.briefId,
      mode: "failed",
      finalStatusForRecord: execution.finalStatusForRecord,
    });
  }

  const briefStatus = input.deps.getBriefStatus(input.briefId);
  return input.deps.buildFallbackResult({
    briefId: input.briefId,
    briefStatus,
    steps,
  });
};

export type { CampaignAutomationPauseReason };
