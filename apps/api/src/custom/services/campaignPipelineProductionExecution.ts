export type CampaignPipelineDispatchProductionResult<TStatus extends string, TExecutorMode extends string, TPayload extends Record<string, unknown>> =
  | {
      jobId: string;
      briefId: string;
      status: TStatus;
      executorMode: TExecutorMode;
      payload: TPayload;
      nextStage: "production_in_progress";
    }
  | { error: "brief_not_found" | "brief_not_ready" | "invalid_payload"; errors?: string[] };

export const dispatchCampaignPipelineProductionJob = <
  TBrief extends { id: string; status: string },
  TPayload extends Record<string, unknown>,
  TExecutorMode extends string,
  TStatus extends string,
>(input: {
  briefId: string;
  payload: unknown;
  executorMode?: TExecutorMode;
  deps: {
    getBrief: (briefId: string) => TBrief | null;
    parsePayload: (candidate: unknown, brief: TBrief | null) => {
      payload: TPayload | null;
      errors: string[];
    };
    nowIso: () => string;
    generateJobId: () => string;
    defaultExecutorMode: TExecutorMode;
    insertQueuedProductionJob: (input: {
      id: string;
      briefId: string;
      executorMode: TExecutorMode;
      payload: TPayload;
      nowIso: string;
    }) => void;
    updateBriefStatus: (input: { briefId: string; status: string; nowIso: string }) => void;
    recordDispatched: (input: { briefId: string; jobId: string; executorMode: TExecutorMode }) => void;
  };
}): CampaignPipelineDispatchProductionResult<TStatus, TExecutorMode, TPayload> => {
  const brief = input.deps.getBrief(input.briefId);
  if (!brief) {
    return { error: "brief_not_found" };
  }
  if (brief.status !== "concept_approved" && brief.status !== "qa_amend") {
    return { error: "brief_not_ready" };
  }

  const parsedPayload = input.deps.parsePayload(input.payload, brief);
  if (!parsedPayload.payload || parsedPayload.errors.length > 0) {
    return { error: "invalid_payload", errors: parsedPayload.errors };
  }

  const now = input.deps.nowIso();
  const id = input.deps.generateJobId();
  const executorMode = input.executorMode ?? input.deps.defaultExecutorMode;
  input.deps.insertQueuedProductionJob({
    id,
    briefId: input.briefId,
    executorMode,
    payload: parsedPayload.payload,
    nowIso: now,
  });
  input.deps.updateBriefStatus({
    briefId: input.briefId,
    status: "production_in_progress",
    nowIso: now,
  });
  input.deps.recordDispatched({
    briefId: input.briefId,
    jobId: id,
    executorMode,
  });

  return {
    jobId: id,
    briefId: input.briefId,
    status: "queued" as TStatus,
    executorMode,
    payload: parsedPayload.payload,
    nextStage: "production_in_progress",
  };
};

export type CampaignPipelineExecuteProductionResult<TStatus extends string> = {
  id: string;
  status: TStatus;
  result: Record<string, unknown> | null;
  errorCode: string | null;
  errorDetail: string | null;
  attempts: number;
  finishedAt: string | null;
} | null;

export const executeCampaignPipelineProductionJob = <TStatus extends string, TExecutorMode extends string, TPayload extends {
  simulateFailure?: boolean;
  targets: Array<{ formatKey: string; outputExt?: string }>;
  rules: Record<string, { dimensions: { width: number; height: number }; qaChecks?: string[] }>;
  campaignContext: { campaignName: string };
}>(input: {
  jobId: string;
  deps: {
    getProductionJob: (jobId: string) => {
      id: string;
      briefId: string;
      status: TStatus;
      executorMode: TExecutorMode;
      payload: TPayload;
      result: Record<string, unknown> | null;
      errorCode: string | null;
      errorDetail: string | null;
      attempts: number;
      finishedAt: string | null;
    } | null;
    nowIso: () => string;
    markRunning: (input: { id: string; attempts: number; nowIso: string }) => void;
    markFailed: (input: { id: string; errorCode: string; errorDetail: string; nowIso: string }) => void;
    markSucceeded: (input: { id: string; result: Record<string, unknown>; nowIso: string }) => void;
    recordFailed: (input: { briefId: string; jobId: string; errorCode: string }) => void;
    recordSucceeded: (input: { briefId: string; jobId: string; artifactCount: number }) => void;
  };
}): CampaignPipelineExecuteProductionResult<TStatus> => {
  let current = input.deps.getProductionJob(input.jobId);
  if (!current) {
    return null;
  }
  if (current.status === ("succeeded" as TStatus) || current.status === ("failed" as TStatus)) {
    return {
      id: current.id,
      status: current.status,
      result: current.result,
      errorCode: current.errorCode,
      errorDetail: current.errorDetail,
      attempts: current.attempts,
      finishedAt: current.finishedAt,
    };
  }

  const startedAt = input.deps.nowIso();
  const attempts = current.attempts + 1;
  input.deps.markRunning({
    id: current.id,
    attempts,
    nowIso: startedAt,
  });

  if (current.payload.simulateFailure === true) {
    const finishedAt = input.deps.nowIso();
    input.deps.markFailed({
      id: current.id,
      errorCode: "INDESIGN_DESKTOP_BRIDGE_FAILURE",
      errorDetail: "Desktop bridge execution failed (simulated).",
      nowIso: finishedAt,
    });
    input.deps.recordFailed({
      briefId: current.briefId,
      jobId: current.id,
      errorCode: "INDESIGN_DESKTOP_BRIDGE_FAILURE",
    });
    current = input.deps.getProductionJob(current.id);
    if (!current) {
      return null;
    }
    return {
      id: current.id,
      status: current.status,
      result: current.result,
      errorCode: current.errorCode,
      errorDetail: current.errorDetail,
      attempts: current.attempts,
      finishedAt: current.finishedAt,
    };
  }

  const runningJob = current;
  const artifacts = runningJob.payload.targets.map((target) => {
    const rule = runningJob.payload.rules[target.formatKey];
    const ext = (target.outputExt ?? "jpg").replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
    const safeCampaignName = runningJob.payload.campaignContext.campaignName.replace(/[^a-z0-9]+/gi, "");
    return {
      formatKey: target.formatKey,
      fileName: `${safeCampaignName}_${target.formatKey}_${rule.dimensions.width}x${rule.dimensions.height}_v1.${ext}`,
      dimensions: rule.dimensions,
    };
  });

  const result = {
    executor: runningJob.executorMode,
    runMode: "desktop_bridge_stub",
    artifacts,
    qualityChecks: {
      passed: true,
      checks: runningJob.payload.targets.flatMap((target) => runningJob.payload.rules[target.formatKey]?.qaChecks ?? []),
    },
  };

  const finishedAt = input.deps.nowIso();
  input.deps.markSucceeded({
    id: runningJob.id,
    result,
    nowIso: finishedAt,
  });
  input.deps.recordSucceeded({
    briefId: runningJob.briefId,
    jobId: runningJob.id,
    artifactCount: artifacts.length,
  });

  current = input.deps.getProductionJob(runningJob.id);
  if (!current) {
    return null;
  }
  return {
    id: current.id,
    status: current.status,
    result: current.result,
    errorCode: current.errorCode,
    errorDetail: current.errorDetail,
    attempts: current.attempts,
    finishedAt: current.finishedAt,
  };
};
