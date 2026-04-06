import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineAutomationRunRecord<TStatus extends string = string> = {
  id: string;
  briefId: string;
  triggerType: string;
  status: TStatus;
  pauseReason: string | null;
  steps: string[];
  finalStatus: string;
  startedAt: string;
  finishedAt: string;
  createdAt: string;
};

export const insertCampaignPipelineAutomationRun = <TStatus extends string>(
  db: DatabaseSync,
  input: {
    briefId: string;
    triggerType: "manual_run" | "worker_tick";
    status: TStatus;
    pauseReason: string | null;
    finalStatus: string;
    steps: string[];
    startedAt: string;
    finishedAt: string;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_automation_runs (
          id, brief_id, trigger_type, status, pause_reason, steps_json, final_status,
          started_at, finished_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      `campaign_auto_run_${randomUUID()}`,
      input.briefId,
      input.triggerType,
      input.status,
      input.pauseReason,
      JSON.stringify(input.steps),
      input.finalStatus,
      input.startedAt,
      input.finishedAt,
      input.finishedAt,
    );
};

export const listCampaignPipelineAutomationRuns = <TStatus extends string>(
  db: DatabaseSync,
  input: {
    briefId: string;
    limit: number;
  },
): CampaignPipelineAutomationRunRecord<TStatus>[] => {
  const rows = db
    .prepare(
      `
        SELECT
          id,
          brief_id AS briefId,
          trigger_type AS triggerType,
          status,
          pause_reason AS pauseReason,
          steps_json AS stepsJson,
          final_status AS finalStatus,
          started_at AS startedAt,
          finished_at AS finishedAt,
          created_at AS createdAt
        FROM campaign_pipeline_automation_runs
        WHERE brief_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `,
    )
    .all(input.briefId, input.limit) as Array<{
    id: string;
    briefId: string;
    triggerType: string;
    status: TStatus;
    pauseReason: string | null;
    stepsJson: string;
    finalStatus: string;
    startedAt: string;
    finishedAt: string;
    createdAt: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    briefId: row.briefId,
    triggerType: row.triggerType,
    status: row.status,
    pauseReason: row.pauseReason,
    steps: JSON.parse(row.stepsJson) as string[],
    finalStatus: row.finalStatus,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    createdAt: row.createdAt,
  }));
};
