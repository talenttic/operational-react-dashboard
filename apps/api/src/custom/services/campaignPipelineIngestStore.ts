import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineIngestEventRef = {
  briefId: string;
};

export type CampaignPipelineIngestCursorState = {
  profileId: string;
  cursor: string | null;
  lastPolledAt: string | null;
  totalIngested: number;
};

export type CampaignPipelineTrelloPollerState = {
  profileId: string;
  cursor: string | null;
  lastPolledAt: string | null;
  totalIngested: number;
};

export const getCampaignPipelineIngestEventByIdempotencyKey = (
  db: DatabaseSync,
  idempotencyKey: string,
): CampaignPipelineIngestEventRef | null => {
  const row = db
    .prepare(
      `
        SELECT brief_id AS briefId
        FROM campaign_pipeline_ingest_events
        WHERE idempotency_key = ?
        LIMIT 1
      `,
    )
    .get(idempotencyKey) as { briefId: string } | undefined;
  if (!row) {
    return null;
  }
  return { briefId: row.briefId };
};

export const insertCampaignPipelineIngestEvent = (
  db: DatabaseSync,
  input: {
    id: string;
    sourceType: string;
    idempotencyKey: string;
    sourceRef: string | null;
    briefId: string;
    payload: Record<string, unknown>;
    createdAt: string;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_ingest_events (
          id, source_type, idempotency_key, source_ref, brief_id, payload_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      input.id,
      input.sourceType,
      input.idempotencyKey,
      input.sourceRef,
      input.briefId,
      JSON.stringify(input.payload),
      input.createdAt,
    );
};

export const getCampaignPipelineTrelloIngestCursorState = (
  db: DatabaseSync,
  profileId: string,
): CampaignPipelineIngestCursorState | null => {
  const row = db
    .prepare(
      `
        SELECT
          profile_id AS profileId,
          cursor,
          last_polled_at AS lastPolledAt,
          total_ingested AS totalIngested
        FROM campaign_pipeline_ingest_cursors
        WHERE source_type = 'trello' AND profile_id = ?
        LIMIT 1
      `,
    )
    .get(profileId) as
    | { profileId: string; cursor: string | null; lastPolledAt: string | null; totalIngested: number }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    profileId: row.profileId,
    cursor: row.cursor ?? null,
    lastPolledAt: row.lastPolledAt ?? null,
    totalIngested: Number(row.totalIngested ?? 0),
  };
};

export const getCampaignPipelineTrelloPollerState = (
  db: DatabaseSync,
  profileId: string,
): CampaignPipelineTrelloPollerState => {
  const row = getCampaignPipelineTrelloIngestCursorState(db, profileId);
  return {
    profileId,
    cursor: row?.cursor ?? null,
    lastPolledAt: row?.lastPolledAt ?? null,
    totalIngested: Number(row?.totalIngested ?? 0),
  };
};

export const upsertCampaignPipelineTrelloIngestCursorState = (
  db: DatabaseSync,
  input: {
    id: string;
    profileId: string;
    cursor: string | null;
    lastPolledAt: string;
    totalIngested: number;
    updatedAt: string;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_ingest_cursors (
          id, source_type, profile_id, cursor, last_polled_at, total_ingested, updated_at
        ) VALUES (?, 'trello', ?, ?, ?, ?, ?)
        ON CONFLICT(source_type, profile_id) DO UPDATE SET
          cursor = excluded.cursor,
          last_polled_at = excluded.last_polled_at,
          total_ingested = excluded.total_ingested,
          updated_at = excluded.updated_at
      `,
    )
    .run(input.id, input.profileId, input.cursor, input.lastPolledAt, input.totalIngested, input.updatedAt);
};
