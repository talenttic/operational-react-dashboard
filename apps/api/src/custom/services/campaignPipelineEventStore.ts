import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineEventRow = {
  id: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

const safeLimit = (limit: number): number => {
  return Number.isFinite(limit) ? Math.max(1, Math.min(200, Math.floor(limit))) : 50;
};

export const listCampaignPipelineEventsByWorkflowId = (
  db: DatabaseSync,
  workflowId: string,
  limit: number,
): CampaignPipelineEventRow[] => {
  const rows = db
    .prepare(
      `
        SELECT
          id,
          event_type AS eventType,
          payload_json AS payloadJson,
          created_at AS createdAt
        FROM campaign_pipeline_events
        WHERE payload_json LIKE ?
        ORDER BY created_at DESC
        LIMIT ?
      `,
    )
    .all(`%"workflowId":"${workflowId}"%`, safeLimit(limit)) as Array<{
    id: string;
    eventType: string;
    payloadJson: string;
    createdAt: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    eventType: row.eventType,
    payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
    createdAt: row.createdAt,
  }));
};

export const recordCampaignPipelineEvent = (
  db: DatabaseSync,
  input: {
    briefId: string | null;
    eventType: string;
    payload: Record<string, unknown>;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_events (id, brief_id, event_type, payload_json, created_at)
        VALUES (?, ?, ?, ?, ?)
      `,
    )
    .run(`campaign_event_${randomUUID()}`, input.briefId, input.eventType, JSON.stringify(input.payload), new Date().toISOString());
};
