export const createQaGenerationTestsJob = <
  TGenerationInput extends {
    requestedByUserId: string;
  },
  TGenerationJob extends {
    id: string;
    result: {
      selectedTestTypes?: string[];
      tests?: unknown[];
    } | null;
  },
>(
  input: {
    payload: TGenerationInput;
    createGenerationJob: (input: TGenerationInput) => TGenerationJob;
    recordQaEvent: (event: {
      runId: string;
      action: string;
      actorUserId?: string | null;
      payload?: Record<string, unknown>;
    }) => void;
  },
): TGenerationJob => {
  const job = input.createGenerationJob(input.payload);
  input.recordQaEvent({
    runId: `generation_${job.id}`,
    action: "qa.generation.tests.completed",
    actorUserId: input.payload.requestedByUserId,
    payload: {
      jobId: job.id,
      selectedTestTypes: job.result?.selectedTestTypes ?? ["ui_functional"],
      generatedTests: job.result?.tests?.length ?? 0,
    },
  });
  return job;
};
