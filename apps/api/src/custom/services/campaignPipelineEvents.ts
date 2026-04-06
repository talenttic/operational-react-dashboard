type WorkflowExecutionStatus = "completed" | "failed" | "paused";

type WorkflowExecution = {
  id: string;
  workflowId: string;
  triggerType: "manual" | "webhook" | "cron";
  status: WorkflowExecutionStatus;
  payload: Record<string, unknown>;
  steps: string[];
  actions: Array<Record<string, unknown>>;
};

type SharedWorkflowDefinitionMeta = {
  id: string;
  version: string;
  initialStepId: string;
};

type SharedProfileBindingMeta = {
  profileId: string;
  workflowVersion: string;
  connectorBindings: unknown[];
};

type CampaignEventRecordInput = {
  briefId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
};

type CampaignEventRecorder = (input: CampaignEventRecordInput) => void;

export const emitCampaignWorkflowExecutionEvents = (input: {
  execution: WorkflowExecution;
  correlationId: string;
  sharedWorkflowDefinition: SharedWorkflowDefinitionMeta;
  sharedProfileBinding: SharedProfileBindingMeta;
  pauseReason: string | null;
  rulesEnabled: boolean;
  recordEvent: CampaignEventRecorder;
  resolveTerminalEventType: (status: WorkflowExecutionStatus) => string;
}) => {
  const {
    execution,
    correlationId,
    sharedWorkflowDefinition,
    sharedProfileBinding,
    pauseReason,
    rulesEnabled,
    recordEvent,
    resolveTerminalEventType,
  } = input;
  let timelineIndex = 0;
  const recordTimelineEvent = (eventType: string, payload: Record<string, unknown>): void => {
    timelineIndex += 1;
    recordEvent({
      briefId: null,
      eventType,
      payload: {
        ...payload,
        timelineIndex,
      },
    });
  };

  recordTimelineEvent("trigger.received", {
    workflowId: execution.workflowId,
    executionId: execution.id,
    correlationId,
    triggerType: execution.triggerType,
  });

  recordTimelineEvent("trigger.normalized", {
    workflowId: execution.workflowId,
    executionId: execution.id,
    correlationId,
    payload: execution.payload,
  });

  recordTimelineEvent("profile.resolved", {
    workflowId: execution.workflowId,
    executionId: execution.id,
    correlationId,
    profileId: sharedProfileBinding.profileId,
    workflowVersion: sharedWorkflowDefinition.version,
  });

  for (let index = 0; index < execution.steps.length; index += 1) {
    const stepName = execution.steps[index];
    const isLast = index === execution.steps.length - 1;
    const stepEventType =
      isLast && execution.status === "failed"
        ? "workflow.step.failed"
        : isLast && execution.status === "paused"
          ? "workflow.step.paused"
          : "workflow.step.completed";

    recordTimelineEvent("workflow.step.started", {
      workflowId: execution.workflowId,
      executionId: execution.id,
      correlationId,
      step: stepName,
      stepIndex: index,
      triggerType: execution.triggerType,
    });

    recordTimelineEvent(stepEventType, {
      workflowId: execution.workflowId,
      executionId: execution.id,
      correlationId,
      step: stepName,
      stepIndex: index,
      status: execution.status,
      triggerType: execution.triggerType,
    });

    recordTimelineEvent("workflow.execution.step", {
      workflowId: execution.workflowId,
      executionId: execution.id,
      correlationId,
      step: stepName,
      stepIndex: index,
      status: execution.status,
      triggerType: execution.triggerType,
    });
  }

  for (let index = 0; index < execution.actions.length; index += 1) {
    recordTimelineEvent("workflow.action.dispatched", {
      workflowId: execution.workflowId,
      executionId: execution.id,
      correlationId,
      actionIndex: index,
      action: execution.actions[index],
      status: execution.status,
      triggerType: execution.triggerType,
    });

    recordTimelineEvent("workflow.execution.action", {
      workflowId: execution.workflowId,
      executionId: execution.id,
      correlationId,
      actionIndex: index,
      action: execution.actions[index],
      status: execution.status,
      triggerType: execution.triggerType,
    });
  }

  if (rulesEnabled) {
    recordTimelineEvent("policy.evaluated", {
      workflowId: execution.workflowId,
      executionId: execution.id,
      correlationId,
      status: execution.status,
      pauseReason,
    });
  }

  if (pauseReason === "approval_required") {
    recordTimelineEvent("approval.required", {
      workflowId: execution.workflowId,
      executionId: execution.id,
      correlationId,
      status: execution.status,
    });
  }

  recordTimelineEvent(resolveTerminalEventType(execution.status), {
    workflowId: execution.workflowId,
    executionId: execution.id,
    correlationId,
    status: execution.status,
    pauseReason,
  });

  recordTimelineEvent("workflow.execution.created", {
    workflowId: execution.workflowId,
    executionId: execution.id,
    correlationId,
    status: execution.status,
    triggerType: execution.triggerType,
    sharedWorkflowDefinition: {
      id: sharedWorkflowDefinition.id,
      version: sharedWorkflowDefinition.version,
      initialStepId: sharedWorkflowDefinition.initialStepId,
    },
    sharedProfileBinding: {
      profileId: sharedProfileBinding.profileId,
      workflowVersion: sharedProfileBinding.workflowVersion,
      connectorCount: sharedProfileBinding.connectorBindings.length,
    },
  });
};
