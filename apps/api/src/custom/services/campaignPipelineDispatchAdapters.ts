import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

type DispatchResult = { ok: boolean; action: Record<string, unknown> };

export const dispatchCampaignApprovalRequest = (input: {
  db: DatabaseSync;
  hasTable: (tableName: string) => boolean;
  asString: (value: unknown) => string | null;
  nowIso: () => string;
  workflowId: string;
  approvalConfig: Record<string, unknown>;
  executionPayload: Record<string, unknown>;
}): DispatchResult => {
  if (!input.hasTable("approval_requests")) {
    return {
      ok: false,
      action: { type: "approval", status: "failed", error: "approval_plugin_unavailable" },
    };
  }
  const approvalWorkflowId = input.asString(input.approvalConfig.workflowId);
  if (!approvalWorkflowId) {
    return {
      ok: false,
      action: { type: "approval", status: "failed", error: "approval_workflow_id_missing" },
    };
  }
  const requestId = `approval_req_${randomUUID()}`;
  const now = input.nowIso();
  const action = input.asString(input.executionPayload.action) ?? "dispatch";
  input.db
    .prepare(
      `
        INSERT INTO approval_requests (
          id, workflow_id, resource_type, resource_id, action, requester_id, status, metadata, created_at, updated_at, approved_at, rejected_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, NULL, NULL)
      `,
    )
    .run(
      requestId,
      approvalWorkflowId,
      "campaign_workflow",
      input.workflowId,
      action,
      "system:campaign-pipelines",
      JSON.stringify({ executionPayload: input.executionPayload }),
      now,
      now,
    );
  return {
    ok: true,
    action: { type: "approval", status: "created", requestId, workflowId: approvalWorkflowId },
  };
};

export const dispatchCampaignNotification = (input: {
  db: DatabaseSync;
  hasTable: (tableName: string) => boolean;
  asString: (value: unknown) => string | null;
  nowIso: () => string;
  executionId: string;
  config: Record<string, unknown>;
  status: "completed" | "failed" | "paused";
  pauseReason: string | null;
}): DispatchResult => {
  if (!input.hasTable("notification_deliveries")) {
    return { ok: false, action: { type: "notifications", status: "failed", error: "notifications_plugin_unavailable" } };
  }
  const deliveryId = `notification_delivery_${randomUUID()}`;
  const channelId = input.asString(input.config.channelId) ?? "channel_default";
  const eventType = input.asString(input.config.eventType) ?? "campaign.workflow.execution";
  const severityRaw = input.asString(input.config.severity)?.toLowerCase();
  const severity = severityRaw === "warn" || severityRaw === "error" ? severityRaw : "info";
  const detail = `workflow execution ${input.executionId} status=${input.status}${input.pauseReason ? ` pause=${input.pauseReason}` : ""}`;
  input.db
    .prepare(
      `
        INSERT INTO notification_deliveries (id, rule_id, channel_id, event_type, severity, status, detail, created_at)
        VALUES (?, ?, ?, ?, ?, 'success', ?, ?)
      `,
    )
    .run(deliveryId, input.asString(input.config.ruleId), channelId, eventType, severity, detail, input.nowIso());
  return { ok: true, action: { type: "notifications", status: "sent", deliveryId, channelId, eventType } };
};

export const dispatchCampaignWebhook = (input: {
  db: DatabaseSync;
  hasTable: (tableName: string) => boolean;
  asString: (value: unknown) => string | null;
  nowIso: () => string;
  executionId: string;
  config: Record<string, unknown>;
  payload: Record<string, unknown>;
}): DispatchResult => {
  if (!input.hasTable("webhook_endpoints") || !input.hasTable("webhook_deliveries")) {
    return { ok: false, action: { type: "webhook", status: "failed", error: "webhooks_plugin_unavailable" } };
  }
  const endpointId = input.asString(input.config.endpointId);
  if (!endpointId) {
    return { ok: false, action: { type: "webhook", status: "failed", error: "endpoint_id_missing" } };
  }
  const endpoint = input.db
    .prepare(
      `
        SELECT id, name, max_attempts AS maxAttempts
        FROM webhook_endpoints
        WHERE id = ? AND enabled = 1
        LIMIT 1
      `,
    )
    .get(endpointId) as { id: string; name: string; maxAttempts: number } | undefined;
  if (!endpoint) {
    return { ok: false, action: { type: "webhook", status: "failed", error: "endpoint_not_found", endpointId } };
  }
  const deliveryId = `webhook_delivery_${randomUUID()}`;
  const eventName = input.asString(input.config.eventName) ?? "campaign.workflow.execution";
  const now = input.nowIso();
  input.db
    .prepare(
      `
        INSERT INTO webhook_deliveries (
          id, endpoint_id, endpoint_name, event_name, status, attempts, max_attempts, response_status,
          last_error, payload, created_at, updated_at, last_attempt_at, next_attempt_at
        ) VALUES (?, ?, ?, ?, 'pending', 0, ?, NULL, NULL, ?, ?, ?, NULL, ?)
      `,
    )
    .run(
      deliveryId,
      endpoint.id,
      endpoint.name,
      eventName,
      Math.max(1, Number(endpoint.maxAttempts ?? 3)),
      JSON.stringify({ executionId: input.executionId, payload: input.payload }),
      now,
      now,
      now,
    );
  return { ok: true, action: { type: "webhook", status: "queued", deliveryId, endpointId } };
};

export const dispatchCampaignCron = (input: {
  db: DatabaseSync;
  hasTable: (tableName: string) => boolean;
  asString: (value: unknown) => string | null;
  nowIso: () => string;
  config: Record<string, unknown>;
}): DispatchResult => {
  if (!input.hasTable("cron_jobs") || !input.hasTable("cron_runs") || !input.hasTable("cron_dispatches")) {
    return { ok: false, action: { type: "cron", status: "failed", error: "cron_plugin_unavailable" } };
  }
  const jobId = input.asString(input.config.jobId);
  if (!jobId) {
    return { ok: true, action: { type: "cron", status: "skipped", reason: "cron_job_id_missing" } };
  }
  const job = input.db
    .prepare(`SELECT id, retry_limit AS retryLimit FROM cron_jobs WHERE id = ? AND enabled = 1 LIMIT 1`)
    .get(jobId) as { id: string; retryLimit: number } | undefined;
  if (!job) {
    return { ok: false, action: { type: "cron", status: "failed", error: "cron_job_not_found", jobId } };
  }

  const now = input.nowIso();
  const runId = `cron_run_${randomUUID()}`;
  const idempotencyKey = `campaign-workflow:${job.id}:${new Date().toISOString().slice(0, 16)}`;
  input.db
    .prepare(
      `
        INSERT INTO cron_runs (
          id, job_id, status, idempotency_key, started_at, finished_at, attempts, max_attempts, error, result_json, created_at, updated_at
        ) VALUES (?, ?, 'succeeded', ?, ?, ?, 1, ?, NULL, ?, ?, ?)
      `,
    )
    .run(
      runId,
      job.id,
      idempotencyKey,
      now,
      now,
      Math.max(1, Number(job.retryLimit ?? 0) + 1),
      JSON.stringify({ source: "campaign_workflow_dispatch" }),
      now,
      now,
    );
  input.db
    .prepare(
      `
        INSERT OR REPLACE INTO cron_dispatches (
          id, run_id, job_id, idempotency_key, status, attempts, max_attempts, error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'succeeded', 1, ?, NULL, ?, ?)
      `,
    )
    .run(
      `cron_dispatch_${randomUUID()}`,
      runId,
      job.id,
      idempotencyKey,
      Math.max(1, Number(job.retryLimit ?? 0) + 1),
      now,
      now,
    );
  return { ok: true, action: { type: "cron", status: "dispatched", runId, jobId: job.id } };
};
