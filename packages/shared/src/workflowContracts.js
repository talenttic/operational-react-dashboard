export const WORKFLOW_RUN_EVENT_SEQUENCE = [
    "trigger.received",
    "trigger.normalized",
    "profile.resolved",
    "workflow.step.started",
    "workflow.step.completed",
    "workflow.step.failed",
    "workflow.step.paused",
    "workflow.action.dispatched",
    "policy.evaluated",
    "approval.required",
    "workflow.run.completed",
    "workflow.run.failed",
    "workflow.run.paused",
];
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value) => typeof value === "string";
export const isWorkflowRunStatus = (value) => value === "running" || value === "paused" || value === "completed" || value === "failed";
export const isWorkflowRunEventType = (value) => value === "trigger.received" ||
    value === "trigger.normalized" ||
    value === "profile.resolved" ||
    value === "workflow.step.started" ||
    value === "workflow.step.completed" ||
    value === "workflow.step.failed" ||
    value === "workflow.step.paused" ||
    value === "workflow.action.dispatched" ||
    value === "policy.evaluated" ||
    value === "approval.required" ||
    value === "workflow.run.completed" ||
    value === "workflow.run.failed" ||
    value === "workflow.run.paused";
export const getWorkflowRunTerminalEventType = (status) => status === "completed" ? "workflow.run.completed" : status === "failed" ? "workflow.run.failed" : "workflow.run.paused";
export const isWorkflowRunEvent = (value) => {
    if (!isRecord(value)) {
        return false;
    }
    return (isString(value.id) &&
        isString(value.runId) &&
        isString(value.correlationId) &&
        isWorkflowRunEventType(value.eventType) &&
        (value.stepId === null || isString(value.stepId)) &&
        isString(value.timestamp));
};
