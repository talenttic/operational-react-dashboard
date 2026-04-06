export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue };

export type WorkflowRunStatus = "running" | "paused" | "completed" | "failed";

export type WorkflowRunEventType =
  | "trigger.received"
  | "trigger.normalized"
  | "profile.resolved"
  | "workflow.step.started"
  | "workflow.step.completed"
  | "workflow.step.failed"
  | "workflow.step.paused"
  | "workflow.action.dispatched"
  | "policy.evaluated"
  | "approval.required"
  | "workflow.run.completed"
  | "workflow.run.failed"
  | "workflow.run.paused";

export const WORKFLOW_RUN_EVENT_SEQUENCE: readonly WorkflowRunEventType[] = [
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
] as const;

export interface SchemaRef {
  schema: string;
  version: string;
}

export interface PluginCapabilityTrigger {
  key: string;
  displayName: string;
  description: string;
  inputSchema: SchemaRef;
  supportsIdempotencyKey: boolean;
}

export interface PluginCapabilityAction {
  key: string;
  displayName: string;
  description: string;
  inputSchema: SchemaRef;
  outputSchema: SchemaRef;
  supportsSync: boolean;
  supportsAsync: boolean;
  supportsRetry: boolean;
}

export interface PluginCapabilityHealthCheck {
  key: string;
  displayName: string;
  description: string;
  successCriteria: string;
}

export interface PluginCapabilitySettingsSchema {
  schema: string;
  version: string;
}

export interface PluginCapabilityDescriptor {
  pluginId: string;
  version: string;
  triggers: PluginCapabilityTrigger[];
  actions: PluginCapabilityAction[];
  healthChecks: PluginCapabilityHealthCheck[];
  settingsSchema: PluginCapabilitySettingsSchema;
}

export interface WorkflowStepDefinition {
  id: string;
  title: string;
  mode: "automatic" | "manual" | "hybrid";
  actionRef: string;
  onSuccess?: string;
  onFailure?: string;
  onPause?: string;
  retryPolicy?: {
    maxAttempts: number;
    backoffSeconds: number;
  };
}

export interface WorkflowDefinition {
  id: string;
  version: string;
  name: string;
  description: string;
  initialStepId: string;
  steps: WorkflowStepDefinition[];
  terminalStates: {
    completed: string[];
    failed: string[];
    paused: string[];
  };
}

export interface PipelineProfileBinding {
  profileId: string;
  workflowId: string;
  workflowVersion: string;
  connectorBindings: Array<{
    pluginId: string;
    triggerKeys?: string[];
    actionKeys?: string[];
    configRef: string;
  }>;
  policyBindings: {
    policyId?: string;
    approvalWorkflowId?: string;
  };
  executionDefaults: {
    timezone: string;
    retryLimit: number;
    requiresCorrelationId: boolean;
  };
}

export interface WorkflowRunEvent {
  id: string;
  runId: string;
  correlationId: string;
  eventType: WorkflowRunEventType;
  stepId: string | null;
  timestamp: string;
  payload: JsonValue;
}

export interface WorkflowRunState {
  runId: string;
  workflowId: string;
  workflowVersion: string;
  profileId: string;
  status: WorkflowRunStatus;
  currentStepId: string | null;
  startedAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";

export const isWorkflowRunStatus = (value: unknown): value is WorkflowRunStatus =>
  value === "running" || value === "paused" || value === "completed" || value === "failed";

export const isWorkflowRunEventType = (value: unknown): value is WorkflowRunEventType =>
  value === "trigger.received" ||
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

export const getWorkflowRunTerminalEventType = (
  status: Exclude<WorkflowRunStatus, "running">,
): "workflow.run.completed" | "workflow.run.failed" | "workflow.run.paused" =>
  status === "completed" ? "workflow.run.completed" : status === "failed" ? "workflow.run.failed" : "workflow.run.paused";

export const isWorkflowRunEvent = (value: unknown): value is WorkflowRunEvent => {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isString(value.id) &&
    isString(value.runId) &&
    isString(value.correlationId) &&
    isWorkflowRunEventType(value.eventType) &&
    (value.stepId === null || isString(value.stepId)) &&
    isString(value.timestamp)
  );
};
