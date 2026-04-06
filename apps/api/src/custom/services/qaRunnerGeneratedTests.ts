type GenerationJobLike<TTest> = {
  id: string;
  status: string;
  result: {
    tests?: TTest[];
  } | null;
};

export const loadQaGeneratedTests = <TTest>(input: {
  generationJobId: string;
  loadedByUserId: string;
  runId?: string;
  getGenerationJob: (generationJobId: string) => GenerationJobLike<TTest>;
  ensureRunExists: (runId: string) => void;
  recordQaEvent: (event: {
    runId: string;
    action: string;
    actorUserId?: string | null;
    payload?: Record<string, unknown>;
  }) => void;
}): {
  generationJobId: string;
  loadedCount: number;
  tests: TTest[];
  loadedAt: string;
} => {
  const job = input.getGenerationJob(input.generationJobId);
  if (job.status !== "completed" || !job.result) {
    throw new Error("qa_generation_job_not_ready");
  }
  if (input.runId) {
    input.ensureRunExists(input.runId);
  }
  const loadedAt = new Date().toISOString();
  const tests = job.result.tests ?? [];
  input.recordQaEvent({
    runId: input.runId ?? `generation_${job.id}`,
    action: "qa.tests.loaded",
    actorUserId: input.loadedByUserId,
    payload: { generationJobId: job.id, loadedCount: tests.length },
  });
  return {
    generationJobId: job.id,
    loadedCount: tests.length,
    tests,
    loadedAt,
  };
};
