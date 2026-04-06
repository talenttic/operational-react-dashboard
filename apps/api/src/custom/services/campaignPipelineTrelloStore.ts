import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineTrelloStageKey =
  | "stage_a_validation"
  | "stage_b_concept"
  | "stage_b_gate"
  | "stage_d_qa"
  | "stage_e_distribution";

export type CampaignPipelineTrelloUpdateStatus = "pending" | "sent";

export type CampaignPipelineTrelloUpdateRecord = {
  id: string;
  briefId: string;
  stage: CampaignPipelineTrelloStageKey;
  status: CampaignPipelineTrelloUpdateStatus;
  message: string;
  payload: Record<string, unknown>;
  createdAt: string;
  sentAt: string | null;
};

export type CampaignPipelineSyncedTrelloUpdate = {
  id: string;
  stage: CampaignPipelineTrelloStageKey;
  message: string;
  payload: Record<string, unknown>;
  sentAt: string;
};

export type CampaignPipelineTrelloUpdatesListResult = CampaignPipelineTrelloUpdateRecord[];

export type CampaignPipelineTrelloUpdatesSyncResult = {
  syncedCount: number;
  updates: CampaignPipelineSyncedTrelloUpdate[];
};

export type CampaignPipelineQueueTrelloUpdateInput = {
  briefId: string;
  stage: CampaignPipelineTrelloStageKey;
  message: string;
  payload: Record<string, unknown>;
};

export const insertCampaignPipelinePendingTrelloUpdate = (
  db: DatabaseSync,
  input: CampaignPipelineQueueTrelloUpdateInput & { id: string; createdAt: string },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_trello_updates (id, brief_id, stage, status, message, payload_json, created_at, sent_at)
        VALUES (?, ?, ?, 'pending', ?, ?, ?, NULL)
      `,
    )
    .run(input.id, input.briefId, input.stage, input.message, JSON.stringify(input.payload), input.createdAt);
};

export const listCampaignPipelineTrelloUpdates = (
  db: DatabaseSync,
  briefId: string,
): CampaignPipelineTrelloUpdatesListResult => {
  const rows = db
    .prepare(
      `
        SELECT
          id,
          brief_id AS briefId,
          stage,
          status,
          message,
          payload_json AS payloadJson,
          created_at AS createdAt,
          sent_at AS sentAt
        FROM campaign_pipeline_trello_updates
        WHERE brief_id = ?
        ORDER BY created_at ASC
      `,
    )
    .all(briefId) as Array<{
    id: string;
    briefId: string;
    stage: CampaignPipelineTrelloStageKey;
    status: CampaignPipelineTrelloUpdateStatus;
    message: string;
    payloadJson: string;
    createdAt: string;
    sentAt: string | null;
  }>;

  return rows.map((row) => ({
    id: row.id,
    briefId: row.briefId,
    stage: row.stage,
    status: row.status,
    message: row.message,
    payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
    createdAt: row.createdAt,
    sentAt: row.sentAt,
  }));
};

export const syncPendingCampaignPipelineTrelloUpdates = (
  db: DatabaseSync,
  input: { briefId: string; sentAt: string },
): CampaignPipelineTrelloUpdatesSyncResult => {
  const pending = db
    .prepare(
      `
        SELECT id, stage, message, payload_json AS payloadJson
        FROM campaign_pipeline_trello_updates
        WHERE brief_id = ? AND status = 'pending'
        ORDER BY created_at ASC
      `,
    )
    .all(input.briefId) as Array<{ id: string; stage: CampaignPipelineTrelloStageKey; message: string; payloadJson: string }>;

  const updates = pending.map((row) => ({
    id: row.id,
    stage: row.stage,
    message: row.message,
    payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
    sentAt: input.sentAt,
  }));

  if (pending.length > 0) {
    for (const row of pending) {
      db
        .prepare(
          `
            UPDATE campaign_pipeline_trello_updates
            SET status = 'sent', sent_at = ?
            WHERE id = ?
          `,
        )
        .run(input.sentAt, row.id);
    }
  }

  return { syncedCount: updates.length, updates };
};
