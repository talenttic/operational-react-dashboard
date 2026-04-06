export type CampaignPipelineWorkerIfDueResult<TWorkerConfig, TRunResult> = {
  executed: boolean;
  reason: "disabled" | "not_due" | "ran";
  worker: TWorkerConfig;
  run: TRunResult | null;
  nextDueAt: string | null;
};

export const runCampaignPipelineWorkerIfDue = <TWorkerConfig extends {
  profileId: string;
  enabled: boolean;
  intervalMs: number;
  autoConceptApprove: boolean;
  autoQaApprove: boolean;
  lastRunAt: string | null;
}, TRunResult>(input: {
  force?: boolean;
  deps: {
    getWorkerConfig: () => TWorkerConfig;
    runAutomationWorkerTick: (input: {
      profileId: string;
      autoConceptApprove: boolean;
      autoQaApprove: boolean;
      limit: number;
    }) => TRunResult;
    touchWorkerLastRun: () => string;
    nowMs: () => number;
  };
}): CampaignPipelineWorkerIfDueResult<TWorkerConfig, TRunResult> => {
  const worker = input.deps.getWorkerConfig();
  if (!worker.enabled && input.force !== true) {
    return {
      executed: false,
      reason: "disabled",
      worker,
      run: null,
      nextDueAt: null,
    };
  }

  const nowMs = input.deps.nowMs();
  const lastRunMs = worker.lastRunAt ? new Date(worker.lastRunAt).getTime() : null;
  const dueMs = lastRunMs === null ? 0 : lastRunMs + worker.intervalMs;
  if (input.force !== true && nowMs < dueMs) {
    return {
      executed: false,
      reason: "not_due",
      worker,
      run: null,
      nextDueAt: new Date(dueMs).toISOString(),
    };
  }

  const run = input.deps.runAutomationWorkerTick({
    profileId: worker.profileId,
    autoConceptApprove: worker.autoConceptApprove,
    autoQaApprove: worker.autoQaApprove,
    limit: 50,
  });
  const touchedAt = input.deps.touchWorkerLastRun();

  const updatedWorker = input.deps.getWorkerConfig();
  const nextDueAt = new Date(new Date(touchedAt).getTime() + updatedWorker.intervalMs).toISOString();

  return {
    executed: true,
    reason: "ran",
    worker: updatedWorker,
    run,
    nextDueAt,
  };
};
