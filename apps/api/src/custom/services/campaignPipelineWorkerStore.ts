import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineWorkerConfigRecord = {
  id: string;
  profileId: string;
  enabled: boolean;
  intervalMs: number;
  autoConceptApprove: boolean;
  autoQaApprove: boolean;
  lastRunAt: string | null;
  updatedAt: string;
};

const WORKER_ID = "campaign_worker_default";

export const seedCampaignPipelineDefaultWorkerConfig = (
  db: DatabaseSync,
  input: { nowIso: () => string },
): void => {
  const now = input.nowIso();
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_worker_config (
          id, profile_id, enabled, interval_ms, auto_concept_approve, auto_qa_approve, last_run_at, updated_at
        ) VALUES ('campaign_worker_default', 'arc_default', 0, 60000, 1, 0, NULL, ?)
        ON CONFLICT(id) DO UPDATE SET
          profile_id = excluded.profile_id,
          updated_at = excluded.updated_at
      `,
    )
    .run(now);
};

export const getCampaignPipelineWorkerConfig = (
  db: DatabaseSync,
): CampaignPipelineWorkerConfigRecord | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          profile_id AS profileId,
          enabled,
          interval_ms AS intervalMs,
          auto_concept_approve AS autoConceptApprove,
          auto_qa_approve AS autoQaApprove,
          last_run_at AS lastRunAt,
          updated_at AS updatedAt
        FROM campaign_pipeline_worker_config
        WHERE id = ?
        LIMIT 1
      `,
    )
    .get(WORKER_ID) as
    | {
        id: string;
        profileId: string;
        enabled: number;
        intervalMs: number;
        autoConceptApprove: number;
        autoQaApprove: number;
        lastRunAt: string | null;
        updatedAt: string;
      }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    profileId: row.profileId,
    enabled: row.enabled === 1,
    intervalMs: Number(row.intervalMs),
    autoConceptApprove: row.autoConceptApprove === 1,
    autoQaApprove: row.autoQaApprove === 1,
    lastRunAt: row.lastRunAt,
    updatedAt: row.updatedAt,
  };
};

export const updateCampaignPipelineWorkerConfig = (
  db: DatabaseSync,
  input: {
    profileId: string;
    enabled: boolean;
    intervalMs: number;
    autoConceptApprove: boolean;
    autoQaApprove: boolean;
    nowIso: () => string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_worker_config
        SET
          profile_id = ?,
          enabled = ?,
          interval_ms = ?,
          auto_concept_approve = ?,
          auto_qa_approve = ?,
          updated_at = ?
        WHERE id = ?
      `,
    )
    .run(
      input.profileId,
      input.enabled ? 1 : 0,
      input.intervalMs,
      input.autoConceptApprove ? 1 : 0,
      input.autoQaApprove ? 1 : 0,
      input.nowIso(),
      WORKER_ID,
    );
};

export const touchCampaignPipelineWorkerLastRun = (
  db: DatabaseSync,
  input: { nowIso: () => string },
): string => {
  const now = input.nowIso();
  db
    .prepare(
      `
        UPDATE campaign_pipeline_worker_config
        SET last_run_at = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(now, now, WORKER_ID);
  return now;
};
