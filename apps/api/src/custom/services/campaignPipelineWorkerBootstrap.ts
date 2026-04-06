export const resolveCampaignPipelineWorkerIntervalMs = (rawValue: string | undefined): number => {
  const parsed = Number(rawValue ?? "60000");
  if (!Number.isFinite(parsed)) {
    return 60000;
  }
  return Math.max(1000, parsed);
};

export const startCampaignPipelineWorkerScheduler = <TStore extends {
  runWorkerIfDue: () => unknown;
}>(input: {
  env: Record<string, string | undefined>;
  createStore: () => TStore;
  deps: {
    asBoolean: (value: unknown) => boolean | null;
    setInterval: (fn: () => void, ms: number) => { unref?: () => void };
  };
}): {
  enabled: boolean;
  intervalMs: number;
} => {
  const intervalMs = resolveCampaignPipelineWorkerIntervalMs(input.env.CAMPAIGN_PIPELINES_WORKER_INTERVAL_MS);
  const enabled = input.deps.asBoolean(input.env.CAMPAIGN_PIPELINES_WORKER_ENABLED) === true;
  if (!enabled) {
    return { enabled: false, intervalMs };
  }

  const store = input.createStore();
  const timer = input.deps.setInterval(() => {
    try {
      store.runWorkerIfDue();
    } catch {
      // Ignore scheduler errors in process timer loop.
    }
  }, intervalMs);
  timer.unref?.();

  return { enabled: true, intervalMs };
};
