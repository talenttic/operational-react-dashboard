import {
  emitWorkflowRunPreludeEvents,
  emitWorkflowRunTerminalEvent,
  emitWorkflowStepStartedEvent,
  emitWorkflowStepTerminalEvent,
  type WorkflowRunEventEmitter,
} from "./workflowRunEventEmitter";

export type QueueOpsWorkflowLifecycleState = "queued" | "running" | "failed" | "completed" | "cancelled";

export type QueueOpsWorkflowLifecycleJob = {
  id: string;
  queueName: string;
  workflowId: string;
  stepName: string;
  state: QueueOpsWorkflowLifecycleState;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  payload: string | null;
};

export const emitQueueJobLifecycleEvents = (input: {
  emitEvent: WorkflowRunEventEmitter;
  job: QueueOpsWorkflowLifecycleJob;
  source: string;
}) => {
  const { job } = input;

  emitWorkflowRunPreludeEvents({
    emitEvent: input.emitEvent,
    source: input.source,
    triggerPayload: {
      queueName: job.queueName,
      workflowId: job.workflowId,
      state: job.state,
    },
    normalizedPayload: {
      queueName: job.queueName,
      workflowId: job.workflowId,
      stepName: job.stepName,
      payload: job.payload,
    },
    profileId: `queue:${job.queueName}`,
    profilePayload: {
      queueName: job.queueName,
    },
  });

  emitWorkflowStepStartedEvent({
    emitEvent: input.emitEvent,
    stepId: job.stepName,
    payload: {
      queueName: job.queueName,
      state: job.state,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
    },
  });

  if (job.state === "failed") {
    emitWorkflowStepTerminalEvent({
      emitEvent: input.emitEvent,
      stepId: job.stepName,
      status: "failed",
      payload: {
        queueName: job.queueName,
        error: job.error,
        attempts: job.attempts,
      },
    });
    emitWorkflowRunTerminalEvent({
      emitEvent: input.emitEvent,
      status: "failed",
      payload: {
        queueName: job.queueName,
        state: job.state,
      },
    });
    return;
  }

  if (job.state === "completed") {
    emitWorkflowStepTerminalEvent({
      emitEvent: input.emitEvent,
      stepId: job.stepName,
      status: "completed",
      payload: {
        queueName: job.queueName,
        attempts: job.attempts,
      },
    });
    emitWorkflowRunTerminalEvent({
      emitEvent: input.emitEvent,
      status: "completed",
      payload: {
        queueName: job.queueName,
        state: job.state,
      },
    });
    return;
  }

  if (job.state === "cancelled") {
    emitWorkflowStepTerminalEvent({
      emitEvent: input.emitEvent,
      stepId: job.stepName,
      status: "paused",
      payload: {
        queueName: job.queueName,
        state: job.state,
      },
    });
    emitWorkflowRunTerminalEvent({
      emitEvent: input.emitEvent,
      status: "paused",
      payload: {
        queueName: job.queueName,
        state: job.state,
      },
    });
  }
};
