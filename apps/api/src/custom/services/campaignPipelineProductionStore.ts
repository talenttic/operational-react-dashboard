import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineProductionJobRecord<
  TStatus extends string = string,
  TExecutorMode extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> = {
  id: string;
  briefId: string;
  status: TStatus;
  executorMode: TExecutorMode;
  payload: TPayload;
  result: Record<string, unknown> | null;
  errorCode: string | null;
  errorDetail: string | null;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export const insertCampaignPipelineQueuedProductionJob = (
  db: DatabaseSync,
  input: {
    id: string;
    briefId: string;
    executorMode: string;
    payload: Record<string, unknown>;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_production_jobs (
          id, brief_id, status, executor_mode, payload_json, result_json, error_code, error_detail,
          attempts, max_attempts, created_at, updated_at, started_at, finished_at
        ) VALUES (?, ?, 'queued', ?, ?, NULL, NULL, NULL, 0, 3, ?, ?, NULL, NULL)
      `,
    )
    .run(input.id, input.briefId, input.executorMode, JSON.stringify(input.payload), input.nowIso, input.nowIso);
};

export const getCampaignPipelineProductionJob = <
  TStatus extends string,
  TExecutorMode extends string,
  TPayload extends Record<string, unknown>,
>(
  db: DatabaseSync,
  jobId: string,
): CampaignPipelineProductionJobRecord<TStatus, TExecutorMode, TPayload> | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          brief_id AS briefId,
          status,
          executor_mode AS executorMode,
          payload_json AS payloadJson,
          result_json AS resultJson,
          error_code AS errorCode,
          error_detail AS errorDetail,
          attempts,
          max_attempts AS maxAttempts,
          created_at AS createdAt,
          updated_at AS updatedAt,
          started_at AS startedAt,
          finished_at AS finishedAt
        FROM campaign_pipeline_production_jobs
        WHERE id = ?
        LIMIT 1
      `,
    )
    .get(jobId) as
    | {
        id: string;
        briefId: string;
        status: TStatus;
        executorMode: TExecutorMode;
        payloadJson: string;
        resultJson: string | null;
        errorCode: string | null;
        errorDetail: string | null;
        attempts: number;
        maxAttempts: number;
        createdAt: string;
        updatedAt: string;
        startedAt: string | null;
        finishedAt: string | null;
      }
    | undefined;
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    briefId: row.briefId,
    status: row.status,
    executorMode: row.executorMode,
    payload: JSON.parse(row.payloadJson) as TPayload,
    result: row.resultJson ? (JSON.parse(row.resultJson) as Record<string, unknown>) : null,
    errorCode: row.errorCode,
    errorDetail: row.errorDetail,
    attempts: Number(row.attempts),
    maxAttempts: Number(row.maxAttempts),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
  };
};

export const markCampaignPipelineProductionJobRunning = (
  db: DatabaseSync,
  input: {
    id: string;
    attempts: number;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_production_jobs
        SET status = 'running', attempts = ?, started_at = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(input.attempts, input.nowIso, input.nowIso, input.id);
};

export const markCampaignPipelineProductionJobFailed = (
  db: DatabaseSync,
  input: {
    id: string;
    errorCode: string;
    errorDetail: string;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_production_jobs
        SET status = 'failed', error_code = ?, error_detail = ?, finished_at = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(input.errorCode, input.errorDetail, input.nowIso, input.nowIso, input.id);
};

export const markCampaignPipelineProductionJobSucceeded = (
  db: DatabaseSync,
  input: {
    id: string;
    result: Record<string, unknown>;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_production_jobs
        SET status = 'succeeded', result_json = ?, error_code = NULL, error_detail = NULL, finished_at = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(JSON.stringify(input.result), input.nowIso, input.nowIso, input.id);
};

export const getCampaignPipelineLatestSucceededProductionJobId = (
  db: DatabaseSync,
  briefId: string,
): string | null => {
  const row = db
    .prepare(
      `
        SELECT id
        FROM campaign_pipeline_production_jobs
        WHERE brief_id = ? AND status = 'succeeded'
        ORDER BY updated_at DESC
        LIMIT 1
      `,
    )
    .get(briefId) as { id: string } | undefined;
  return row?.id ?? null;
};
