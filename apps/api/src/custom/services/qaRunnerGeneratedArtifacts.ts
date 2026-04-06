type PromptGeneratedCase = {
  title: string;
  useCase: string;
  expectedResult: string;
  priority: string;
  steps: string[];
  playwrightTags?: string[];
};

export const generateQaCasesFromPrompt = (input: {
  prompt: string;
  scope: { pluginIds?: string[]; routes?: string[] };
}): { suiteName: string; cases: PromptGeneratedCase[] } => {
  const prompt = input.prompt.trim();
  const pluginHint = (input.scope.pluginIds ?? []).slice(0, 2).join(", ");
  const routeHint = (input.scope.routes ?? []).slice(0, 2).join(", ");
  const focusHint = pluginHint || routeHint || "core flows";
  const normalizedPrompt = prompt.length > 140 ? `${prompt.slice(0, 137)}...` : prompt;
  const suiteName = `Generated QA - ${focusHint}`;
  const basePrefix = normalizedPrompt || "User flow";
  return {
    suiteName,
    cases: [
      {
        title: "Primary Happy Path",
        useCase: `${basePrefix}: execute intended success path end-to-end.`,
        expectedResult: "Flow completes successfully and target state is visible.",
        priority: "high",
        steps: ["Open target screen", "Complete required user actions", "Verify success outcome"],
        playwrightTags: ["@smoke", "@generated"],
      },
      {
        title: "Input Validation Path",
        useCase: `${basePrefix}: validate invalid or incomplete input handling.`,
        expectedResult: "Validation message is shown and action is blocked.",
        priority: "medium",
        steps: ["Enter invalid or partial input", "Submit action", "Verify clear validation feedback"],
        playwrightTags: ["@generated", "@validation"],
      },
      {
        title: "Recovery and Retry Path",
        useCase: `${basePrefix}: recover from transient failure and retry.`,
        expectedResult: "User can retry and successfully complete the flow.",
        priority: "medium",
        steps: ["Trigger a recoverable failure", "Use retry/reload action", "Verify flow completes after retry"],
        playwrightTags: ["@generated", "@resilience"],
      },
    ],
  };
};

export const normalizeQaSelectedTestTypes = <T extends string>(input: {
  types: T[] | undefined;
  defaultType: T;
}): T[] => {
  if (!input.types || input.types.length === 0) {
    return [input.defaultType];
  }
  const unique: T[] = [];
  for (const type of input.types) {
    if (!unique.includes(type)) {
      unique.push(type);
    }
  }
  return unique.length > 0 ? unique : [input.defaultType];
};

export const buildQaGeneratedTests = <TCase extends PromptGeneratedCase, TTestType extends string>(input: {
  suiteName: string;
  cases: TCase[];
  selectedTestTypes: TTestType[];
  defaultTestType: TTestType;
  baseTagByType: Record<TTestType, string>;
  slugify: (input: string) => string;
  createId: () => string;
}): Array<{
  id: string;
  title: string;
  testType: TTestType;
  riskLevel: "low" | "medium" | "high";
  tags: string[];
  featureKey: string;
  filePath: string;
  testIdSelectors: string[];
}> => {
  const scopeSlug = input.slugify(input.suiteName) || "qa-generated";
  return input.cases.map((testCase, index) => {
    const selectedType = input.selectedTestTypes[index % input.selectedTestTypes.length] ?? input.defaultTestType;
    const caseSlug = input.slugify(testCase.title) || `case-${index + 1}`;
    const featureKey = `${scopeSlug}-${caseSlug}`;
    return {
      id: `gen_test_${input.createId()}`,
      title: `${testCase.title} (${selectedType})`,
      testType: selectedType,
      riskLevel: testCase.priority === "critical" || testCase.priority === "high" ? "high" : "medium",
      tags: [
        input.baseTagByType[selectedType],
        "@generated",
        ...((testCase.playwrightTags ?? []).map((tag) => tag.trim()).filter(Boolean)),
      ],
      featureKey,
      filePath: `e2e/ui/tests/generated/${featureKey}.spec.ts`,
      testIdSelectors: [`qa-${featureKey}-root`, `qa-${featureKey}-primary-action`, `qa-${featureKey}-result`],
    };
  });
};
