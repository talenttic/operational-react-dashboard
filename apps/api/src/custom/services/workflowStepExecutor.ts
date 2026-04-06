import type { WorkflowRunEventType } from "@shared";
import {
  emitWorkflowActionDispatchedEvent,
  emitWorkflowStepStartedEvent,
  emitWorkflowStepTerminalEvent,
  type WorkflowRunEventEmitter,
} from "./workflowRunEventEmitter";

export type WorkflowStepExecutionStatus = "completed" | "failed" | "paused";

export type WorkflowStepExecutor = {
  emit: (input: { eventType: WorkflowRunEventType; payload: Record<string, unknown> }) => void;
  start: (payload: Record<string, unknown>) => void;
  actionDispatched: (payload: Record<string, unknown>) => void;
  finish: (status: WorkflowStepExecutionStatus, payload: Record<string, unknown>) => void;
  complete: (payload: Record<string, unknown>) => void;
  fail: (payload: Record<string, unknown>) => void;
  pause: (payload: Record<string, unknown>) => void;
};

export const createWorkflowStepExecutor = (input: {
  stepId: string;
  emitEvent: WorkflowRunEventEmitter;
}): WorkflowStepExecutor => {
  const emit = (eventType: WorkflowRunEventType, payload: Record<string, unknown>) => {
    input.emitEvent({
      eventType,
      stepId: input.stepId,
      payload,
    });
  };

  return {
    emit: ({ eventType, payload }) => emit(eventType, payload),
    start: (payload) => {
      emitWorkflowStepStartedEvent({
        emitEvent: input.emitEvent,
        stepId: input.stepId,
        payload,
      });
    },
    actionDispatched: (payload) => {
      emitWorkflowActionDispatchedEvent({
        emitEvent: input.emitEvent,
        stepId: input.stepId,
        payload,
      });
    },
    finish: (status, payload) => {
      emitWorkflowStepTerminalEvent({
        emitEvent: input.emitEvent,
        stepId: input.stepId,
        status,
        payload,
      });
    },
    complete: (payload) => {
      emitWorkflowStepTerminalEvent({
        emitEvent: input.emitEvent,
        stepId: input.stepId,
        status: "completed",
        payload,
      });
    },
    fail: (payload) => {
      emitWorkflowStepTerminalEvent({
        emitEvent: input.emitEvent,
        stepId: input.stepId,
        status: "failed",
        payload,
      });
    },
    pause: (payload) => {
      emitWorkflowStepTerminalEvent({
        emitEvent: input.emitEvent,
        stepId: input.stepId,
        status: "paused",
        payload,
      });
    },
  };
};
