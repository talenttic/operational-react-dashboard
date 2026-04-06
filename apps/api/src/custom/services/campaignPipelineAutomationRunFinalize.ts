import {
  buildCampaignAutomationCompletedResult,
  buildCampaignAutomationFailedResult,
  buildCampaignAutomationNotFoundResult,
  buildCampaignAutomationPausedResult,
  type CampaignAutomationResult,
} from "./campaignPipelineAutomationResult";

export type CampaignAutomationRunRecord<TPauseReason extends string, TBriefStatus extends string> = {
  briefId: string;
  triggerType: "manual_run" | "worker_tick";
  status: "completed" | "paused" | "failed";
  pauseReason: TPauseReason | null;
  finalStatus: TBriefStatus;
  steps: string[];
  startedAt: string;
  finishedAt: string;
};

export const finalizeCampaignAutomationRun = <TPauseReason extends string, TBriefStatus extends string>(input: {
  briefId: string;
  mode: "not_found" | "paused" | "completed" | "failed";
  triggerType: "manual_run" | "worker_tick";
  steps: string[];
  startedAt: string;
  finishedAt: string;
  notFoundPauseReason: TPauseReason;
  pauseReasonForPaused?: TPauseReason;
  failedPauseReason: TPauseReason;
  finalStatusForRecord?: TBriefStatus;
}): {
  result: CampaignAutomationResult<TPauseReason, TBriefStatus>;
  runRecord: CampaignAutomationRunRecord<TPauseReason, TBriefStatus> | null;
} => {
  if (input.mode === "not_found") {
    return {
      result: buildCampaignAutomationNotFoundResult<TPauseReason, TBriefStatus>({
        briefId: input.briefId,
        steps: input.steps,
        notFoundPauseReason: input.notFoundPauseReason,
      }),
      runRecord: null,
    };
  }

  if (!input.finalStatusForRecord) {
    throw new Error("finalStatusForRecord is required for recorded automation run modes");
  }

  if (input.mode === "completed") {
    return {
      result: buildCampaignAutomationCompletedResult<TPauseReason, TBriefStatus>({
        briefId: input.briefId,
        steps: input.steps,
        finalStatus: input.finalStatusForRecord,
      }),
      runRecord: {
        briefId: input.briefId,
        triggerType: input.triggerType,
        status: "completed",
        pauseReason: null,
        finalStatus: input.finalStatusForRecord,
        steps: input.steps,
        startedAt: input.startedAt,
        finishedAt: input.finishedAt,
      },
    };
  }

  if (input.mode === "paused") {
    const pauseReason = input.pauseReasonForPaused ?? input.failedPauseReason;
    return {
      result: buildCampaignAutomationPausedResult<TPauseReason, TBriefStatus>({
        briefId: input.briefId,
        steps: input.steps,
        pauseReason,
        finalStatus: input.finalStatusForRecord,
      }),
      runRecord: {
        briefId: input.briefId,
        triggerType: input.triggerType,
        status: "paused",
        pauseReason,
        finalStatus: input.finalStatusForRecord,
        steps: input.steps,
        startedAt: input.startedAt,
        finishedAt: input.finishedAt,
      },
    };
  }

  return {
    result: buildCampaignAutomationFailedResult<TPauseReason, TBriefStatus>({
      briefId: input.briefId,
      steps: input.steps,
      failedPauseReason: input.failedPauseReason,
      finalStatus: input.finalStatusForRecord,
    }),
    runRecord: {
      briefId: input.briefId,
      triggerType: input.triggerType,
      status: "failed",
      pauseReason: input.failedPauseReason,
      finalStatus: input.finalStatusForRecord,
      steps: input.steps,
      startedAt: input.startedAt,
      finishedAt: input.finishedAt,
    },
  };
};
