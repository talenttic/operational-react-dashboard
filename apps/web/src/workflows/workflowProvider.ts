import { createLogEvent } from "@shared/logging";

export interface WorkflowExecuteInput {
  workflowId: string;
  input: Record<string, unknown>;
}

export interface WorkflowProvider {
  execute: (payload: WorkflowExecuteInput) => Promise<{ runId: string }>;
}

export const buildWorkflowProvider = (
  onLog: (entry: ReturnType<typeof createLogEvent>) => void,
): WorkflowProvider => {
  return {
    execute: async (payload) => {
      const correlationId = crypto.randomUUID();

      onLog(
        createLogEvent({
          direction: "out",
          source: "workflowProvider",
          event: "workflow_execute",
          payload,
          correlationId,
        }),
      );

      const response = { runId: crypto.randomUUID() };

      onLog(
        createLogEvent({
          direction: "in",
          source: "workflowProvider",
          event: "workflow_execute_response",
          payload: response,
          status: "ok",
          correlationId,
        }),
      );

      return response;
    },
  };
};
