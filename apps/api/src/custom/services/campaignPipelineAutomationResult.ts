export type CampaignAutomationResult<TPauseReason extends string, TBriefStatus extends string> = {
  briefId: string;
  completed: boolean;
  pauseReason: TPauseReason | null;
  steps: string[];
  finalStatus: TBriefStatus | "not_found";
};

export const buildCampaignAutomationNotFoundResult = <TPauseReason extends string, TBriefStatus extends string>(input: {
  briefId: string;
  steps: string[];
  notFoundPauseReason: TPauseReason;
}): CampaignAutomationResult<TPauseReason, TBriefStatus> => ({
  briefId: input.briefId,
  completed: false,
  pauseReason: input.notFoundPauseReason,
  steps: input.steps,
  finalStatus: "not_found",
});

export const buildCampaignAutomationPausedResult = <TPauseReason extends string, TBriefStatus extends string>(input: {
  briefId: string;
  steps: string[];
  pauseReason: TPauseReason;
  finalStatus: TBriefStatus;
}): CampaignAutomationResult<TPauseReason, TBriefStatus> => ({
  briefId: input.briefId,
  completed: false,
  pauseReason: input.pauseReason,
  steps: input.steps,
  finalStatus: input.finalStatus,
});

export const buildCampaignAutomationCompletedResult = <TPauseReason extends string, TBriefStatus extends string>(input: {
  briefId: string;
  steps: string[];
  finalStatus: TBriefStatus;
}): CampaignAutomationResult<TPauseReason, TBriefStatus> => ({
  briefId: input.briefId,
  completed: true,
  pauseReason: null,
  steps: input.steps,
  finalStatus: input.finalStatus,
});

export const buildCampaignAutomationFailedResult = <TPauseReason extends string, TBriefStatus extends string>(input: {
  briefId: string;
  steps: string[];
  failedPauseReason: TPauseReason;
  finalStatus: TBriefStatus;
}): CampaignAutomationResult<TPauseReason, TBriefStatus> => ({
  briefId: input.briefId,
  completed: false,
  pauseReason: input.failedPauseReason,
  steps: input.steps,
  finalStatus: input.finalStatus,
});

export const buildCampaignAutomationFallbackResult = <TPauseReason extends string, TBriefStatus extends string>(input: {
  briefId: string;
  briefStatus: TBriefStatus | null;
  steps: string[];
  failedPauseReason: TPauseReason;
}): CampaignAutomationResult<TPauseReason, TBriefStatus> => {
  if (input.briefStatus === null) {
    return buildCampaignAutomationNotFoundResult({
      briefId: input.briefId,
      steps: input.steps,
      notFoundPauseReason: input.failedPauseReason,
    });
  }
  if (input.briefStatus === "completed") {
    return buildCampaignAutomationCompletedResult({
      briefId: input.briefId,
      steps: input.steps,
      finalStatus: input.briefStatus,
    });
  }
  return buildCampaignAutomationFailedResult({
    briefId: input.briefId,
    steps: input.steps,
    failedPauseReason: input.failedPauseReason,
    finalStatus: input.briefStatus,
  });
};
