import {
  type CampaignPipelineInteropCallbackStatus,
  recordCampaignPipelineInteropCallbackReconciled,
  recordCampaignPipelineInteropDispatchRequested,
} from "./campaignPipelineInteropEvents";

export type CampaignPipelineInteropDispatchResult<TExecution extends { id: string; workflowId: string; status: string }> =
  | {
      execution: TExecution;
      interopDispatch: {
        dispatchId: string;
        executorId: string;
        contractVersion: string;
        callback: { method: string; endpoint: string; requiredFields: string[] };
        run: { workflowId: string; executionId: string; correlationId: string; status: string };
        payload: Record<string, unknown>;
      };
    }
  | { error: "workflow_not_found" | "correlation_id_required" };

export const dispatchCampaignPipelineExternalOrchestratorRun = <
  TExecution extends { id: string; workflowId: string; status: string },
  TTriggerType extends string,
>(input: {
  executorId: string;
  workflowId: string;
  triggerType: TTriggerType;
  correlationId: string;
  payload: Record<string, unknown>;
  dispatchPayload: Record<string, unknown>;
  requestedByUserId: string;
  deps: {
    asString: (value: unknown) => string | null;
    runWorkflowExecution: (input: {
      workflowId: string;
      triggerType: TTriggerType;
      payload: Record<string, unknown>;
    }) => TExecution | { error: "workflow_not_found" };
    createDispatchId: () => string;
    nextTimelineIndexForExecution: (executionId: string) => number;
    recordEvent: (input: {
      briefId: string | null;
      eventType: string;
      payload: Record<string, unknown>;
    }) => void;
  };
}): CampaignPipelineInteropDispatchResult<TExecution> => {
  const correlationId = input.correlationId.trim();
  if (!correlationId) {
    return { error: "correlation_id_required" };
  }

  const payload = {
    ...input.payload,
    correlationId,
    source: input.deps.asString(input.payload.source) ?? "external-orchestrator",
    executorId: input.executorId,
  };

  const execution = input.deps.runWorkflowExecution({
    workflowId: input.workflowId,
    triggerType: input.triggerType,
    payload,
  });
  if ("error" in execution) {
    return execution;
  }

  const dispatchId = input.deps.createDispatchId();
  recordCampaignPipelineInteropDispatchRequested({
    workflowId: execution.workflowId,
    executionId: execution.id,
    correlationId,
    executorId: input.executorId,
    dispatchId,
    requestedByUserId: input.requestedByUserId,
    payload: input.dispatchPayload,
    nextTimelineIndex: () => input.deps.nextTimelineIndexForExecution(execution.id),
    recordEvent: input.deps.recordEvent,
  });

  return {
    execution,
    interopDispatch: {
      dispatchId,
      executorId: input.executorId,
      contractVersion: "1.0.0",
      callback: {
        method: "POST",
        endpoint: `/plugin/campaign-pipelines/interop/executors/${encodeURIComponent(input.executorId)}/callback`,
        requiredFields: ["executionId", "correlationId", "callbackStatus", "callbackEventType", "callbackPayload"],
      },
      run: {
        workflowId: execution.workflowId,
        executionId: execution.id,
        correlationId,
        status: execution.status,
      },
      payload: input.dispatchPayload,
    },
  };
};

export type CampaignPipelineInteropCallbackResult =
  | {
      executionId: string;
      workflowId: string;
      correlationId: string;
      callbackStatus: CampaignPipelineInteropCallbackStatus;
      callbackEventType: string;
    }
  | { error: "execution_not_found" | "correlation_mismatch" };

export const reconcileCampaignPipelineExternalOrchestratorCallback = (input: {
  executorId: string;
  executionId: string;
  correlationId: string;
  callbackStatus: CampaignPipelineInteropCallbackStatus;
  callbackEventType: string;
  callbackPayload: Record<string, unknown>;
  reconciledByUserId: string;
  deps: {
    getWorkflowExecutionRecordById: (executionId: string) => {
      executionId: string;
      workflowId: string;
      correlationId: string;
      status: string;
    } | null;
    nextTimelineIndexForExecution: (executionId: string) => number;
    recordEvent: (input: {
      briefId: string | null;
      eventType: string;
      payload: Record<string, unknown>;
    }) => void;
  };
}): CampaignPipelineInteropCallbackResult => {
  const execution = input.deps.getWorkflowExecutionRecordById(input.executionId);
  if (!execution) {
    return { error: "execution_not_found" };
  }
  if (execution.correlationId !== input.correlationId) {
    return { error: "correlation_mismatch" };
  }

  recordCampaignPipelineInteropCallbackReconciled({
    workflowId: execution.workflowId,
    executionId: execution.executionId,
    correlationId: execution.correlationId,
    executorId: input.executorId,
    callbackStatus: input.callbackStatus,
    callbackEventType: input.callbackEventType,
    callbackPayload: input.callbackPayload,
    reconciledByUserId: input.reconciledByUserId,
    executionStatus: execution.status,
    nextTimelineIndex: () => input.deps.nextTimelineIndexForExecution(execution.executionId),
    recordEvent: input.deps.recordEvent,
  });

  return {
    executionId: execution.executionId,
    workflowId: execution.workflowId,
    correlationId: execution.correlationId,
    callbackStatus: input.callbackStatus,
    callbackEventType: input.callbackEventType,
  };
};
