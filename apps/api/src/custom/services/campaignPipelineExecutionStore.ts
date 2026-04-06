import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineExecutionRecord<TTrigger extends string = string, TStatus extends string = string> = {
  id: string;
  workflowId: string;
  triggerType: TTrigger;
  status: TStatus;
  pauseReason: string | null;
  steps: string[];
  actions: Array<Record<string, unknown>>;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type CampaignPipelineSampleExecutionRecord<TTrigger extends string = string, TStatus extends string = string> =
  CampaignPipelineExecutionRecord<TTrigger, TStatus> & {
    workflowName: string;
  };

const safeLimit = (limit: number): number => {
  return Number.isFinite(limit) ? Math.max(1, Math.min(200, Math.floor(limit))) : 20;
};

export const insertCampaignPipelineWorkflowExecution = <TTrigger extends string, TStatus extends string>(
  db: DatabaseSync,
  execution: CampaignPipelineExecutionRecord<TTrigger, TStatus>,
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_workflow_executions (
          id, workflow_id, trigger_type, status, pause_reason, steps_json, actions_json, payload_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      execution.id,
      execution.workflowId,
      execution.triggerType,
      execution.status,
      execution.pauseReason,
      JSON.stringify(execution.steps),
      JSON.stringify(execution.actions),
      JSON.stringify(execution.payload),
      execution.createdAt,
    );
};

export const getCampaignPipelineWorkflowExecution = <TTrigger extends string, TStatus extends string>(
  db: DatabaseSync,
  input: {
    workflowId: string;
    executionId: string;
  },
): CampaignPipelineExecutionRecord<TTrigger, TStatus> | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          workflow_id AS workflowId,
          trigger_type AS triggerType,
          status,
          pause_reason AS pauseReason,
          steps_json AS stepsJson,
          actions_json AS actionsJson,
          payload_json AS payloadJson,
          created_at AS createdAt
        FROM campaign_pipeline_workflow_executions
        WHERE workflow_id = ? AND id = ?
        LIMIT 1
      `,
    )
    .get(input.workflowId, input.executionId) as
    | {
        id: string;
        workflowId: string;
        triggerType: TTrigger;
        status: TStatus;
        pauseReason: string | null;
        stepsJson: string;
        actionsJson: string;
        payloadJson: string;
        createdAt: string;
      }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    workflowId: row.workflowId,
    triggerType: row.triggerType,
    status: row.status,
    pauseReason: row.pauseReason,
    steps: JSON.parse(row.stepsJson) as string[],
    actions: JSON.parse(row.actionsJson) as Array<Record<string, unknown>>,
    payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
    createdAt: row.createdAt,
  };
};

export const listCampaignPipelineWorkflowExecutions = <TTrigger extends string, TStatus extends string>(
  db: DatabaseSync,
  input: {
    workflowId: string;
    limit: number;
  },
): CampaignPipelineExecutionRecord<TTrigger, TStatus>[] => {
  const rows = db
    .prepare(
      `
        SELECT
          id,
          workflow_id AS workflowId,
          trigger_type AS triggerType,
          status,
          pause_reason AS pauseReason,
          steps_json AS stepsJson,
          actions_json AS actionsJson,
          payload_json AS payloadJson,
          created_at AS createdAt
        FROM campaign_pipeline_workflow_executions
        WHERE workflow_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `,
    )
    .all(input.workflowId, safeLimit(input.limit)) as Array<{
    id: string;
    workflowId: string;
    triggerType: TTrigger;
    status: TStatus;
    pauseReason: string | null;
    stepsJson: string;
    actionsJson: string;
    payloadJson: string;
    createdAt: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    workflowId: row.workflowId,
    triggerType: row.triggerType,
    status: row.status,
    pauseReason: row.pauseReason,
    steps: JSON.parse(row.stepsJson) as string[],
    actions: JSON.parse(row.actionsJson) as Array<Record<string, unknown>>,
    payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
    createdAt: row.createdAt,
  }));
};

export const listCampaignPipelineSampleExecutions = <TTrigger extends string, TStatus extends string>(
  db: DatabaseSync,
  input: {
    limit: number;
    sampleId?: string | null;
  },
): CampaignPipelineSampleExecutionRecord<TTrigger, TStatus>[] => {
  const normalizedSampleId = typeof input.sampleId === "string" ? input.sampleId.trim() : "";
  const rows = normalizedSampleId
    ? db
        .prepare(
          `
            SELECT
              e.id AS id,
              e.workflow_id AS workflowId,
              w.name AS workflowName,
              e.trigger_type AS triggerType,
              e.status AS status,
              e.pause_reason AS pauseReason,
              e.steps_json AS stepsJson,
              e.actions_json AS actionsJson,
              e.payload_json AS payloadJson,
              e.created_at AS createdAt
            FROM campaign_pipeline_workflow_executions e
            INNER JOIN campaign_pipeline_workflows w ON w.id = e.workflow_id
            WHERE (
              e.payload_json LIKE '%"source":"sample-pack"%'
              OR e.payload_json LIKE '%"sampleId":"%'
            )
            AND e.payload_json LIKE ?
            ORDER BY e.created_at DESC
            LIMIT ?
          `,
        )
        .all(`%"sampleId":"${normalizedSampleId}"%`, safeLimit(input.limit))
    : db
        .prepare(
          `
            SELECT
              e.id AS id,
              e.workflow_id AS workflowId,
              w.name AS workflowName,
              e.trigger_type AS triggerType,
              e.status AS status,
              e.pause_reason AS pauseReason,
              e.steps_json AS stepsJson,
              e.actions_json AS actionsJson,
              e.payload_json AS payloadJson,
              e.created_at AS createdAt
            FROM campaign_pipeline_workflow_executions e
            INNER JOIN campaign_pipeline_workflows w ON w.id = e.workflow_id
            WHERE (
              e.payload_json LIKE '%"source":"sample-pack"%'
              OR e.payload_json LIKE '%"sampleId":"%'
            )
            ORDER BY e.created_at DESC
            LIMIT ?
          `,
        )
        .all(safeLimit(input.limit));

  return (rows as Array<{
    id: string;
    workflowId: string;
    workflowName: string;
    triggerType: TTrigger;
    status: TStatus;
    pauseReason: string | null;
    stepsJson: string;
    actionsJson: string;
    payloadJson: string;
    createdAt: string;
  }>).map((row) => ({
    id: row.id,
    workflowId: row.workflowId,
    workflowName: row.workflowName,
    triggerType: row.triggerType,
    status: row.status,
    pauseReason: row.pauseReason,
    steps: JSON.parse(row.stepsJson) as string[],
    actions: JSON.parse(row.actionsJson) as Array<Record<string, unknown>>,
    payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
    createdAt: row.createdAt,
  }));
};
