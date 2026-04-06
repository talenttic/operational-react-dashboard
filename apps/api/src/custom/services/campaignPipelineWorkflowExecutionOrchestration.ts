export type CampaignWorkflowExecutionOrchestrationStatus = "completed" | "failed" | "paused";
export type CampaignWorkflowExecutionOrchestrationTrigger = "manual" | "webhook" | "cron";

export type CampaignWorkflowExecutionOrchestrationResult = {
  execution: {
    id: string;
    workflowId: string;
    triggerType: CampaignWorkflowExecutionOrchestrationTrigger;
    status: CampaignWorkflowExecutionOrchestrationStatus;
    pauseReason: string | null;
    steps: string[];
    actions: Array<Record<string, unknown>>;
    payload: Record<string, unknown>;
    createdAt: string;
  };
  correlationId: string;
  pauseReason: string | null;
  rulesEnabled: boolean;
};

export const orchestrateCampaignWorkflowExecution = (input: {
  workflowId: string;
  triggerType: CampaignWorkflowExecutionOrchestrationTrigger;
  payload: Record<string, unknown>;
  integrations: {
    webhook: Record<string, unknown> | null;
    notifications: Record<string, unknown> | null;
    cron: Record<string, unknown> | null;
    approval: Record<string, unknown> | null;
    rules: Record<string, unknown> | null;
  };
  deps: {
    asRecord: (value: unknown) => Record<string, unknown> | null;
    asString: (value: unknown) => string | null;
    asBoolean: (value: unknown) => boolean | null;
    nowIso: () => string;
    generateExecutionId: () => string;
    generateCorrelationId: () => string;
    dispatchApprovalRequest: (input: {
      workflowId: string;
      approvalConfig: Record<string, unknown>;
      executionPayload: Record<string, unknown>;
    }) => { ok: boolean; action: Record<string, unknown> };
    dispatchWebhook: (input: {
      executionId: string;
      config: Record<string, unknown>;
      payload: Record<string, unknown>;
    }) => { ok: boolean; action: Record<string, unknown> };
    dispatchNotification: (input: {
      executionId: string;
      config: Record<string, unknown>;
      status: CampaignWorkflowExecutionOrchestrationStatus;
      pauseReason: string | null;
    }) => { ok: boolean; action: Record<string, unknown> };
    dispatchCron: (input: {
      config: Record<string, unknown>;
    }) => { ok: boolean; action: Record<string, unknown> };
  };
}): CampaignWorkflowExecutionOrchestrationResult => {
  const executionId = input.deps.generateExecutionId();
  const payloadCorrelationId = input.deps.asString(input.payload.correlationId)?.trim() ?? "";
  const correlationId = payloadCorrelationId || input.deps.generateCorrelationId();
  const executionPayload = {
    ...input.payload,
    correlationId,
  };

  const steps: string[] = [];
  const actions: Array<Record<string, unknown>> = [];
  let status: CampaignWorkflowExecutionOrchestrationStatus = "completed";
  let pauseReason: string | null = null;

  if (input.triggerType === "webhook") {
    if (!input.integrations.webhook) {
      status = "paused";
      pauseReason = "webhook_not_configured";
      steps.push("webhook.missing");
    } else {
      steps.push("webhook.accepted");
    }
  }
  if (input.triggerType === "cron") {
    const cronEnabled = input.deps.asBoolean(input.deps.asRecord(input.integrations.cron)?.enabled) ?? false;
    if (!cronEnabled) {
      status = "paused";
      pauseReason = "cron_disabled";
      steps.push("cron.disabled");
    } else {
      steps.push("cron.accepted");
    }
  }

  if (status === "completed" && input.integrations.rules) {
    const rulesRow = input.deps.asRecord(input.integrations.rules) ?? {};
    const outcomeRaw =
      input.deps.asString(input.payload.policyOutcome)?.toLowerCase() ??
      input.deps.asString(rulesRow.defaultOutcome)?.toLowerCase() ??
      "allow";
    steps.push("rules.evaluated");
    if (outcomeRaw === "deny" || outcomeRaw === "block") {
      status = "failed";
      pauseReason = "policy_denied";
      steps.push("rules.denied");
    } else if (outcomeRaw === "require_approval") {
      status = "paused";
      pauseReason = "approval_required";
      steps.push("rules.require_approval");
    } else {
      steps.push("rules.allowed");
    }
  }

  if (status === "completed" && input.integrations.approval) {
    const approvalRow = input.deps.asRecord(input.integrations.approval) ?? {};
    const approvalRequired = input.deps.asBoolean(approvalRow.required) ?? false;
    if (approvalRequired) {
      const decision = input.deps.asString(input.payload.approvalDecision)?.toLowerCase();
      if (decision === "approve" || decision === "approved") {
        steps.push("approval.approved");
      } else {
        status = "paused";
        pauseReason = "approval_required";
        steps.push("approval.pending");
      }
    }
  }

  if (status === "paused" && pauseReason === "approval_required" && input.integrations.approval) {
    const approvalDispatch = input.deps.dispatchApprovalRequest({
      workflowId: input.workflowId,
      approvalConfig: input.deps.asRecord(input.integrations.approval) ?? {},
      executionPayload,
    });
    actions.push(approvalDispatch.action);
    if (approvalDispatch.ok) {
      steps.push("approval.request_created");
    } else {
      status = "failed";
      pauseReason = "approval_dispatch_failed";
      steps.push("approval.request_failed");
    }
  }

  if (status === "completed" && input.integrations.webhook) {
    const webhookDispatch = input.deps.dispatchWebhook({
      executionId,
      config: input.deps.asRecord(input.integrations.webhook) ?? {},
      payload: executionPayload,
    });
    actions.push(webhookDispatch.action);
    if (webhookDispatch.ok) {
      steps.push("webhook.dispatched");
    } else {
      status = "failed";
      pauseReason = "webhook_dispatch_failed";
      steps.push("webhook.dispatch_failed");
    }
  }

  if (status === "completed" && input.integrations.notifications) {
    const notificationDispatch = input.deps.dispatchNotification({
      executionId,
      config: input.deps.asRecord(input.integrations.notifications) ?? {},
      status,
      pauseReason,
    });
    actions.push(notificationDispatch.action);
    if (notificationDispatch.ok) {
      steps.push("notifications.dispatched");
    } else {
      status = "failed";
      pauseReason = "notification_dispatch_failed";
      steps.push("notifications.dispatch_failed");
    }
  }

  if (status === "completed" && input.integrations.cron) {
    const cronDispatch = input.deps.dispatchCron({
      config: input.deps.asRecord(input.integrations.cron) ?? {},
    });
    actions.push(cronDispatch.action);
    if (cronDispatch.ok) {
      steps.push("cron.dispatched");
    } else {
      status = "failed";
      pauseReason = "cron_dispatch_failed";
      steps.push("cron.dispatch_failed");
    }
  }

  if (status === "completed") {
    steps.push("workflow.completed");
  }

  return {
    execution: {
      id: executionId,
      workflowId: input.workflowId,
      triggerType: input.triggerType,
      status,
      pauseReason,
      steps,
      actions,
      payload: executionPayload,
      createdAt: input.deps.nowIso(),
    },
    correlationId,
    pauseReason,
    rulesEnabled: Boolean(input.integrations.rules),
  };
};
