import {
  summarizeCampaignPipelineWorkerTickResults,
  type CampaignPipelineWorkerTickItem,
} from "./campaignPipelineWorkerTickStore";

export type CampaignPipelineWorkerTickExecutionResult<TPauseReason extends string, TBriefStatus extends string> = {
  profileId: string;
  scannedCount: number;
  completedCount: number;
  pausedCount: number;
  failedCount: number;
  items: Array<{
    briefId: string;
    completed: boolean;
    pauseReason: TPauseReason | null;
    finalStatus: TBriefStatus | "not_found";
  }>;
};

export const runCampaignPipelineWorkerTickExecution = <TPauseReason extends string, TBriefStatus extends string>(input: {
  profileId: string;
  limit?: number;
  autoConceptApprove?: boolean;
  autoQaApprove?: boolean;
  deps: {
    resolveProfileId: (profileId: string) => string | null;
    listCandidateBriefIds: (profileId: string, limit?: number) => string[];
    runAutomationForBrief: (briefId: string, options: {
      autoConceptApprove: boolean;
      autoQaApprove: boolean;
    }) => CampaignPipelineWorkerTickItem<TPauseReason, TBriefStatus>;
  };
}): CampaignPipelineWorkerTickExecutionResult<TPauseReason, TBriefStatus> => {
  const resolvedProfileId = input.deps.resolveProfileId(input.profileId);
  if (!resolvedProfileId) {
    return {
      profileId: input.profileId,
      scannedCount: 0,
      completedCount: 0,
      pausedCount: 0,
      failedCount: 0,
      items: [],
    };
  }

  const candidateIds = input.deps.listCandidateBriefIds(resolvedProfileId, input.limit);
  const items = candidateIds.map((briefId) =>
    input.deps.runAutomationForBrief(briefId, {
      autoConceptApprove: input.autoConceptApprove ?? true,
      autoQaApprove: input.autoQaApprove ?? false,
    }),
  );
  const summary = summarizeCampaignPipelineWorkerTickResults<TPauseReason, TBriefStatus>(items);

  return {
    profileId: resolvedProfileId,
    scannedCount: summary.scannedCount,
    completedCount: summary.completedCount,
    pausedCount: summary.pausedCount,
    failedCount: summary.failedCount,
    items: summary.items,
  };
};
