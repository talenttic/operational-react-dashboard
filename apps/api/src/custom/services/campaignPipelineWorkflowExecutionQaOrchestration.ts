type PromptGeneratedCase = {
  title: string;
  useCase: string;
  expectedResult: string;
  priority: string;
  steps: string[];
  playwrightTags?: string[];
};

export const runCampaignWorkflowExecutionWithQa = <
  TExecution extends { id: string },
  TTrigger extends string,
  TTestType extends string,
>(input: {
  workflowId: string;
  triggerType: TTrigger;
  payload: Record<string, unknown>;
  requestedByUserId: string;
  qa: {
    prompt?: string;
    selectedTestTypes?: TTestType[];
    scopePluginIds?: string[];
    scopeRoutes?: string[];
  };
  deps: {
    hasTable: (tableName: string) => boolean;
    runWorkflowExecution: (runInput: {
      workflowId: string;
      triggerType: TTrigger;
      payload: Record<string, unknown>;
    }) => TExecution | { error: "workflow_not_found" };
    generateQaCasesFromPrompt: (promptInput: {
      prompt: string;
      scope: { pluginIds?: string[]; routes?: string[] };
    }) => { suiteName: string; cases: PromptGeneratedCase[] };
    normalizeSelectedTestTypes: (normalizeInput: {
      types: TTestType[] | undefined;
      defaultType: TTestType;
    }) => TTestType[];
    buildGeneratedTests: (testsInput: {
      suiteName: string;
      cases: PromptGeneratedCase[];
      selectedTestTypes: TTestType[];
      defaultTestType: TTestType;
      baseTagByType: Record<TTestType, string>;
      slugify: (value: string) => string;
      createId: () => string;
    }) => Array<{ id: string }>;
    defaultTestType: TTestType;
    baseTagByType: Record<TTestType, string>;
    createId: () => string;
    createGenerationJobId: () => string;
    nowIso: () => string;
    persistGenerationJob: (persistInput: {
      generationJobId: string;
      requestedByUserId: string;
      prompt: string;
      scope: {
        pluginIds: string[];
        routes: string[];
      };
      suiteName: string;
      cases: PromptGeneratedCase[];
      tests: Array<{ id: string }>;
      selectedTestTypes: TTestType[];
      now: string;
    }) => void;
  };
}):
  | {
      execution: TExecution;
      qa: {
        generationJobId: string;
        loadedCount: number;
        loadedAt: string;
        selectedTestTypes: TTestType[];
        suiteName: string;
      };
    }
  | { error: "workflow_not_found" | "qa_generation_unavailable" } => {
  if (!input.deps.hasTable("qa_generation_jobs")) {
    return { error: "qa_generation_unavailable" };
  }
  const execution = input.deps.runWorkflowExecution({
    workflowId: input.workflowId,
    triggerType: input.triggerType,
    payload: input.payload,
  });
  if ("error" in execution) {
    return execution;
  }

  const prompt =
    (input.qa.prompt ?? "").trim() ||
    `Validate workflow execution ${execution.id} for ${input.workflowId} with sample-integrated pipeline checks.`;
  const scope = {
    pluginIds: (input.qa.scopePluginIds ?? []).map((item) => String(item).trim()).filter(Boolean),
    routes: (input.qa.scopeRoutes ?? []).map((item) => String(item).trim()).filter(Boolean),
  };
  const generated = input.deps.generateQaCasesFromPrompt({ prompt, scope });
  const selectedTestTypes = input.deps.normalizeSelectedTestTypes({
    types: input.qa.selectedTestTypes,
    defaultType: input.deps.defaultTestType,
  });
  const slugify = (value: string): string =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
  const tests = input.deps.buildGeneratedTests({
    suiteName: generated.suiteName,
    cases: generated.cases,
    selectedTestTypes,
    defaultTestType: input.deps.defaultTestType,
    baseTagByType: input.deps.baseTagByType,
    slugify,
    createId: input.deps.createId,
  });

  const now = input.deps.nowIso();
  const generationJobId = input.deps.createGenerationJobId();
  input.deps.persistGenerationJob({
    generationJobId,
    requestedByUserId: input.requestedByUserId,
    prompt,
    scope,
    suiteName: generated.suiteName,
    cases: generated.cases,
    tests,
    selectedTestTypes,
    now,
  });

  return {
    execution,
    qa: {
      generationJobId,
      loadedCount: tests.length,
      loadedAt: now,
      selectedTestTypes,
      suiteName: generated.suiteName,
    },
  };
};
