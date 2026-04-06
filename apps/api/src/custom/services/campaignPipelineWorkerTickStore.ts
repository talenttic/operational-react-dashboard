import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineWorkerTickItem<TPauseReason extends string, TBriefStatus extends string> = {
  briefId: string;
  completed: boolean;
  pauseReason: TPauseReason | null;
  finalStatus: TBriefStatus | "not_found";
};

export const listCampaignPipelineWorkerTickCandidateBriefIds = (
  db: DatabaseSync,
  input: {
    profileId: string;
    limit?: number;
  },
): string[] => {
  const safeLimit = Number.isFinite(input.limit) ? Math.max(1, Math.min(Number(input.limit), 100)) : 20;
  const rows = db
    .prepare(
      `
        SELECT id
        FROM campaign_pipeline_briefs
        WHERE profile_id = ?
          AND status IN ('validated', 'concept_approved', 'production_in_progress', 'qa_review', 'qa_amend', 'distribution_in_progress')
        ORDER BY updated_at ASC
        LIMIT ?
      `,
    )
    .all(input.profileId, safeLimit) as Array<{ id: string }>;

  return rows.map((row) => row.id);
};

export const summarizeCampaignPipelineWorkerTickResults = <TPauseReason extends string, TBriefStatus extends string>(
  items: CampaignPipelineWorkerTickItem<TPauseReason, TBriefStatus>[],
): {
  scannedCount: number;
  completedCount: number;
  pausedCount: number;
  failedCount: number;
  items: CampaignPipelineWorkerTickItem<TPauseReason, TBriefStatus>[];
} => {
  const completedCount = items.filter((item) => item.completed).length;
  const pausedCount = items.filter((item) => !item.completed && item.pauseReason && item.pauseReason !== "unknown_state").length;
  const failedCount = items.filter((item) => !item.completed && (!item.pauseReason || item.pauseReason === "unknown_state")).length;

  return {
    scannedCount: items.length,
    completedCount,
    pausedCount,
    failedCount,
    items: items.map((item) => ({
      briefId: item.briefId,
      completed: item.completed,
      pauseReason: item.pauseReason,
      finalStatus: item.finalStatus,
    })),
  };
};
