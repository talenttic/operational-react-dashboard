import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export type CampaignWorkflowRecord<TStage = unknown> = {
  id: string;
  profileId: string;
  name: string;
  status: "active" | "inactive";
  description: string | null;
  stages: TStage[];
  dependencies: string[];
  createdAt: string;
  updatedAt: string;
};

export type CampaignWorkflowIntegrationsRecord = {
  workflowId: string;
  webhook: Record<string, unknown> | null;
  notifications: Record<string, unknown> | null;
  cron: Record<string, unknown> | null;
  approval: Record<string, unknown> | null;
  rules: Record<string, unknown> | null;
  updatedAt: string;
};

export const listCampaignPipelineWorkflows = <TStage>(
  db: DatabaseSync,
  input: {
    profileId?: string | null;
    normalizeProfileId: (value: unknown) => string | null;
    parseStages: (value: unknown) => TStage[];
    parseStringArray: (value: unknown) => string[];
  },
): CampaignWorkflowRecord<TStage>[] => {
  const filterProfileId = input.normalizeProfileId(input.profileId);
  const rows = (filterProfileId
    ? db
        .prepare(
          `
            SELECT
              id,
              profile_id AS profileId,
              name,
              status,
              description,
              stages_json AS stagesJson,
              dependencies_json AS dependenciesJson,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM campaign_pipeline_workflows
            WHERE profile_id = ?
            ORDER BY updated_at DESC, id ASC
          `,
        )
        .all(filterProfileId)
    : db
        .prepare(
          `
            SELECT
              id,
              profile_id AS profileId,
              name,
              status,
              description,
              stages_json AS stagesJson,
              dependencies_json AS dependenciesJson,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM campaign_pipeline_workflows
            ORDER BY updated_at DESC, id ASC
          `,
        )
        .all()) as Array<{
    id: string;
    profileId: string;
    name: string;
    status: "active" | "inactive";
    description: string | null;
    stagesJson: string;
    dependenciesJson: string;
    createdAt: string;
    updatedAt: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    profileId: row.profileId,
    name: row.name,
    status: row.status,
    description: row.description,
    stages: input.parseStages(JSON.parse(row.stagesJson) as unknown),
    dependencies: input.parseStringArray(JSON.parse(row.dependenciesJson) as unknown),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
};

export const createCampaignPipelineWorkflow = <TStage>(
  db: DatabaseSync,
  input: {
    payload: {
      name: string | null;
      description: string | null;
      status: "active" | "inactive" | null;
      profileId: string | null;
      stages: TStage[];
      dependencies: string[];
      hasStages: boolean;
      hasDependencies: boolean;
    };
    getProfile: (profileId: string) => { id: string } | null;
    defaultStages: TStage[];
    nowIso: () => string;
    listWorkflows: () => CampaignWorkflowRecord<TStage>[];
    recordEvent: (eventType: string, payload: Record<string, unknown>) => void;
  },
): CampaignWorkflowRecord<TStage> | { error: "profile_not_found" | "name_required" } => {
  if (!input.payload.name) {
    return { error: "name_required" };
  }
  const profileId = input.payload.profileId ?? "arc_default";
  if (!input.getProfile(profileId)) {
    return { error: "profile_not_found" };
  }

  const id = `campaign_workflow_${randomUUID()}`;
  const now = input.nowIso();
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_workflows (
          id, profile_id, name, status, description, stages_json, dependencies_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      id,
      profileId,
      input.payload.name,
      input.payload.status ?? "active",
      input.payload.description,
      JSON.stringify(input.payload.hasStages ? input.payload.stages : input.defaultStages),
      JSON.stringify(input.payload.hasDependencies ? input.payload.dependencies : []),
      now,
      now,
    );

  const created = input.listWorkflows().find((item) => item.id === id);
  if (!created) {
    throw new Error("Failed to create workflow");
  }

  input.recordEvent("workflow.created", { workflowId: created.id, profileId: created.profileId });
  return created;
};

export const updateCampaignPipelineWorkflow = <TStage>(
  db: DatabaseSync,
  input: {
    workflowIdRaw: string;
    normalizeString: (value: unknown) => string | null;
    payload: {
      name: string | null;
      description: string | null;
      status: "active" | "inactive" | null;
      profileId: string | null;
      stages: TStage[];
      dependencies: string[];
      hasStages: boolean;
      hasDependencies: boolean;
    };
    getProfile: (profileId: string) => { id: string } | null;
    listWorkflows: () => CampaignWorkflowRecord<TStage>[];
    nowIso: () => string;
    recordEvent: (eventType: string, payload: Record<string, unknown>) => void;
  },
): CampaignWorkflowRecord<TStage> | { error: "workflow_not_found" | "profile_not_found" | "name_required" } => {
  const workflowId = input.normalizeString(input.workflowIdRaw);
  if (!workflowId) {
    return { error: "workflow_not_found" };
  }

  const current = input.listWorkflows().find((item) => item.id === workflowId);
  if (!current) {
    return { error: "workflow_not_found" };
  }

  const profileId = input.payload.profileId ?? current.profileId;
  if (!input.getProfile(profileId)) {
    return { error: "profile_not_found" };
  }

  const name = input.payload.name ?? current.name;
  if (!name) {
    return { error: "name_required" };
  }

  const next: CampaignWorkflowRecord<TStage> = {
    ...current,
    profileId,
    name,
    status: input.payload.status ?? current.status,
    description: input.payload.description ?? current.description,
    stages: input.payload.hasStages ? input.payload.stages : current.stages,
    dependencies: input.payload.hasDependencies ? input.payload.dependencies : current.dependencies,
    updatedAt: input.nowIso(),
  };

  db
    .prepare(
      `
        UPDATE campaign_pipeline_workflows
        SET profile_id = ?, name = ?, status = ?, description = ?, stages_json = ?, dependencies_json = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(
      next.profileId,
      next.name,
      next.status,
      next.description,
      JSON.stringify(next.stages),
      JSON.stringify(next.dependencies),
      next.updatedAt,
      workflowId,
    );

  input.recordEvent("workflow.updated", { workflowId, profileId: next.profileId });
  return next;
};

export const deleteCampaignPipelineWorkflow = (
  db: DatabaseSync,
  input: {
    workflowIdRaw: string;
    normalizeString: (value: unknown) => string | null;
    recordEvent: (eventType: string, payload: Record<string, unknown>) => void;
  },
): boolean => {
  const workflowId = input.normalizeString(input.workflowIdRaw);
  if (!workflowId) {
    return false;
  }

  const result = db.prepare(`DELETE FROM campaign_pipeline_workflows WHERE id = ?`).run(workflowId);
  if (Number(result.changes ?? 0) <= 0) {
    return false;
  }

  input.recordEvent("workflow.deleted", { workflowId });
  return true;
};

export const getCampaignPipelineWorkflowIntegrations = <TStage>(
  db: DatabaseSync,
  input: {
    workflowId: string;
    listWorkflows: () => CampaignWorkflowRecord<TStage>[];
    nowIso: () => string;
  },
): CampaignWorkflowIntegrationsRecord | { error: "workflow_not_found" } => {
  const workflow = input.listWorkflows().find((item) => item.id === input.workflowId);
  if (!workflow) {
    return { error: "workflow_not_found" };
  }

  const row = db
    .prepare(
      `
        SELECT
          workflow_id AS workflowId,
          webhook_json AS webhookJson,
          notifications_json AS notificationsJson,
          cron_json AS cronJson,
          approval_json AS approvalJson,
          rules_json AS rulesJson,
          updated_at AS updatedAt
        FROM campaign_pipeline_workflow_integrations
        WHERE workflow_id = ?
        LIMIT 1
      `,
    )
    .get(input.workflowId) as
    | {
        workflowId: string;
        webhookJson: string | null;
        notificationsJson: string | null;
        cronJson: string | null;
        approvalJson: string | null;
        rulesJson: string | null;
        updatedAt: string;
      }
    | undefined;

  if (!row) {
    return {
      workflowId: input.workflowId,
      webhook: null,
      notifications: null,
      cron: null,
      approval: null,
      rules: null,
      updatedAt: input.nowIso(),
    };
  }

  return {
    workflowId: row.workflowId,
    webhook: row.webhookJson ? (JSON.parse(row.webhookJson) as Record<string, unknown>) : null,
    notifications: row.notificationsJson ? (JSON.parse(row.notificationsJson) as Record<string, unknown>) : null,
    cron: row.cronJson ? (JSON.parse(row.cronJson) as Record<string, unknown>) : null,
    approval: row.approvalJson ? (JSON.parse(row.approvalJson) as Record<string, unknown>) : null,
    rules: row.rulesJson ? (JSON.parse(row.rulesJson) as Record<string, unknown>) : null,
    updatedAt: row.updatedAt,
  };
};

export const updateCampaignPipelineWorkflowIntegrations = <TStage>(
  db: DatabaseSync,
  input: {
    workflowId: string;
    raw: unknown;
    asRecord: (value: unknown) => Record<string, unknown> | null;
    listWorkflows: () => CampaignWorkflowRecord<TStage>[];
    nowIso: () => string;
    recordEvent: (eventType: string, payload: Record<string, unknown>) => void;
  },
): CampaignWorkflowIntegrationsRecord | { error: "workflow_not_found" } => {
  const workflow = input.listWorkflows().find((item) => item.id === input.workflowId);
  if (!workflow) {
    return { error: "workflow_not_found" };
  }

  const payload = input.asRecord(input.raw) ?? {};
  const next: CampaignWorkflowIntegrationsRecord = {
    workflowId: input.workflowId,
    webhook: input.asRecord(payload.webhook),
    notifications: input.asRecord(payload.notifications),
    cron: input.asRecord(payload.cron),
    approval: input.asRecord(payload.approval),
    rules: input.asRecord(payload.rules),
    updatedAt: input.nowIso(),
  };

  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_workflow_integrations (
          workflow_id, webhook_json, notifications_json, cron_json, approval_json, rules_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(workflow_id) DO UPDATE SET
          webhook_json = excluded.webhook_json,
          notifications_json = excluded.notifications_json,
          cron_json = excluded.cron_json,
          approval_json = excluded.approval_json,
          rules_json = excluded.rules_json,
          updated_at = excluded.updated_at
      `,
    )
    .run(
      input.workflowId,
      next.webhook ? JSON.stringify(next.webhook) : null,
      next.notifications ? JSON.stringify(next.notifications) : null,
      next.cron ? JSON.stringify(next.cron) : null,
      next.approval ? JSON.stringify(next.approval) : null,
      next.rules ? JSON.stringify(next.rules) : null,
      next.updatedAt,
    );

  input.recordEvent("workflow.integrations.updated", { workflowId: input.workflowId });
  return next;
};
