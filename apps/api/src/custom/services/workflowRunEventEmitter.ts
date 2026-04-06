import { getWorkflowRunTerminalEventType } from "@shared";
import type { WorkflowRunEventType, WorkflowRunStatus } from "@shared";

export type WorkflowRunEventPayload = Record<string, unknown>;

export type WorkflowRunEventEmission = {
  eventType: WorkflowRunEventType;
  stepId?: string | null;
  payload: WorkflowRunEventPayload;
};

export type WorkflowRunEventEmitter = (event: WorkflowRunEventEmission) => void;

export type WorkflowRunTerminalStatus = Extract<WorkflowRunStatus, "completed" | "failed" | "paused">;

export const emitWorkflowRunPreludeEvents = (input: {
  emitEvent: WorkflowRunEventEmitter;
  source: string;
  triggerPayload: WorkflowRunEventPayload;
  normalizedPayload: WorkflowRunEventPayload;
  profileId: string;
  profilePayload?: WorkflowRunEventPayload;
}) => {
  input.emitEvent({
    eventType: "trigger.received",
    payload: {
      source: input.source,
      ...input.triggerPayload,
    },
  });

  input.emitEvent({
    eventType: "trigger.normalized",
    payload: input.normalizedPayload,
  });

  input.emitEvent({
    eventType: "profile.resolved",
    payload: {
      profileId: input.profileId,
      ...(input.profilePayload ?? {}),
    },
  });
};

export const emitWorkflowStepStartedEvent = (input: {
  emitEvent: WorkflowRunEventEmitter;
  stepId: string;
  payload: WorkflowRunEventPayload;
}) => {
  input.emitEvent({
    eventType: "workflow.step.started",
    stepId: input.stepId,
    payload: input.payload,
  });
};

export const emitWorkflowActionDispatchedEvent = (input: {
  emitEvent: WorkflowRunEventEmitter;
  stepId?: string;
  payload: WorkflowRunEventPayload;
}) => {
  input.emitEvent({
    eventType: "workflow.action.dispatched",
    stepId: input.stepId ?? null,
    payload: input.payload,
  });
};

export const emitWorkflowStepTerminalEvent = (input: {
  emitEvent: WorkflowRunEventEmitter;
  stepId: string;
  status: WorkflowRunTerminalStatus;
  payload: WorkflowRunEventPayload;
}) => {
  const eventType: WorkflowRunEventType =
    input.status === "completed"
      ? "workflow.step.completed"
      : input.status === "failed"
        ? "workflow.step.failed"
        : "workflow.step.paused";

  input.emitEvent({
    eventType,
    stepId: input.stepId,
    payload: input.payload,
  });
};

export const emitWorkflowRunTerminalEvent = (input: {
  emitEvent: WorkflowRunEventEmitter;
  status: WorkflowRunTerminalStatus;
  payload: WorkflowRunEventPayload;
}) => {
  input.emitEvent({
    eventType: getWorkflowRunTerminalEventType(input.status),
    payload: input.payload,
  });
};
