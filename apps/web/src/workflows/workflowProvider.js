import { createLogEvent } from "@shared/logging";
export const buildWorkflowProvider = (onLog) => {
    return {
        execute: async (payload) => {
            const correlationId = crypto.randomUUID();
            onLog(createLogEvent({
                direction: "out",
                source: "workflowProvider",
                event: "workflow_execute",
                payload,
                correlationId,
            }));
            const response = { runId: crypto.randomUUID() };
            onLog(createLogEvent({
                direction: "in",
                source: "workflowProvider",
                event: "workflow_execute_response",
                payload: response,
                status: "ok",
                correlationId,
            }));
            return response;
        },
    };
};
