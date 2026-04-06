type SuggestionModelMetadata = {
  provider: string;
  model: string;
  mode: "llm" | "hybrid" | "heuristic";
};

type ReviewIssue = {
  ruleId: string;
  filePath: string;
};

type ReviewLike = {
  score: number;
  issues: ReviewIssue[];
};

type TestLike = {
  filePath: string;
};

type IntelligentReviewSuggestion = {
  id: string;
  category:
    | "selector_stability"
    | "timing_stability"
    | "security_hygiene"
    | "assertion_quality"
    | "test_architecture";
  priority: "high" | "medium" | "low";
  confidence: number;
  rationale: string;
  suggestion: string;
  affectedFiles: string[];
  retestScope: "single_spec" | "affected_specs" | "full_suite";
};

export const getQaSuggestionModelMetadata = (env: NodeJS.ProcessEnv): SuggestionModelMetadata => {
  const provider = String(env.QA_RUNNER_SUGGESTION_PROVIDER ?? "").trim() || "internal-heuristic";
  const model = String(env.QA_RUNNER_SUGGESTION_MODEL ?? "").trim() || "qa-review-ruleset-v1";
  const rawMode = String(env.QA_RUNNER_SUGGESTION_MODE ?? "")
    .trim()
    .toLowerCase();
  const mode: SuggestionModelMetadata["mode"] =
    rawMode === "llm" || rawMode === "hybrid" || rawMode === "heuristic" ? rawMode : "heuristic";
  return {
    provider,
    model,
    mode,
  };
};

export const buildQaIntelligentReview = <TReview extends ReviewLike, TTest extends TestLike>(input: {
  review: TReview;
  tests: TTest[];
  maxSuggestions: number;
  createSuggestionId: () => string;
  metadata: SuggestionModelMetadata;
}) => {
  const suggestions: IntelligentReviewSuggestion[] = [];
  const addSuggestion = (suggestion: IntelligentReviewSuggestion): void => {
    if (suggestions.length >= input.maxSuggestions) {
      return;
    }
    suggestions.push(suggestion);
  };
  const grouped = new Map<string, ReviewIssue[]>();
  for (const issue of input.review.issues) {
    const list = grouped.get(issue.ruleId) ?? [];
    list.push(issue);
    grouped.set(issue.ruleId, list);
  }

  const filesForRule = (ruleId: string): string[] => {
    const issues = grouped.get(ruleId) ?? [];
    return Array.from(new Set(issues.map((issue) => issue.filePath))).slice(0, 10);
  };

  if ((grouped.get("selector.ambiguous_has_text") ?? []).length > 0) {
    const issues = grouped.get("selector.ambiguous_has_text") ?? [];
    addSuggestion({
      id: input.createSuggestionId(),
      category: "selector_stability",
      priority: "high",
      confidence: 0.94,
      rationale: `${issues.length} selector ambiguity issues detected from strict-mode prone anchor text selectors.`,
      suggestion:
        "Replace ambiguous `a:has-text(...)` selectors with scoped locators by container + href, and add stable `data-testid` attributes for quick-action links.",
      affectedFiles: filesForRule("selector.ambiguous_has_text"),
      retestScope: "affected_specs",
    });
  }

  if ((grouped.get("stability.wait_for_timeout") ?? []).length > 0) {
    const issues = grouped.get("stability.wait_for_timeout") ?? [];
    addSuggestion({
      id: input.createSuggestionId(),
      category: "timing_stability",
      priority: "medium",
      confidence: 0.88,
      rationale: `${issues.length} fixed timeout waits reduce determinism and can hide race conditions.`,
      suggestion:
        "Replace `waitForTimeout(...)` with explicit readiness checks (`toBeVisible`, `toHaveURL`, `toHaveText`) to improve cross-browser reliability.",
      affectedFiles: filesForRule("stability.wait_for_timeout"),
      retestScope: "affected_specs",
    });
  }

  if ((grouped.get("security.hardcoded_credentials") ?? []).length > 0) {
    const issues = grouped.get("security.hardcoded_credentials") ?? [];
    addSuggestion({
      id: input.createSuggestionId(),
      category: "security_hygiene",
      priority: "high",
      confidence: 0.97,
      rationale: `${issues.length} credential literals found in test source.`,
      suggestion:
        "Replace hardcoded credentials with `E2E_EMAIL` and `E2E_PASSWORD` env vars and ensure CI secret injection is configured.",
      affectedFiles: filesForRule("security.hardcoded_credentials"),
      retestScope: "affected_specs",
    });
  }

  if ((grouped.get("assertions.missing_expect") ?? []).length > 0) {
    addSuggestion({
      id: input.createSuggestionId(),
      category: "assertion_quality",
      priority: "medium",
      confidence: 0.81,
      rationale: "One or more spec files include tests without explicit assertions.",
      suggestion:
        "Add direct `expect(...)` assertions for target outcomes and avoid passive execution-only tests.",
      affectedFiles: filesForRule("assertions.missing_expect"),
      retestScope: "single_spec",
    });
  }

  const pomMissingCount = (grouped.get("architecture.missing_page_object_model") ?? []).length;
  const pomInlineCount = (grouped.get("architecture.excessive_inline_locators") ?? []).length;
  if (pomMissingCount > 0 || pomInlineCount > 0) {
    addSuggestion({
      id: input.createSuggestionId(),
      category: "test_architecture",
      priority: pomMissingCount > 0 ? "high" : "medium",
      confidence: pomMissingCount > 0 ? 0.9 : 0.82,
      rationale:
        pomMissingCount > 0
          ? `${pomMissingCount} spec files violate page-object rule and need POM extraction.`
          : `${pomInlineCount} spec files have excessive inline selectors despite page objects.`,
      suggestion:
        "Adopt page objects for shared selectors/actions. Keep specs scenario-focused with assertions, and enforce stable selector contracts in page classes.",
      affectedFiles: [
        ...filesForRule("architecture.missing_page_object_model"),
        ...filesForRule("architecture.excessive_inline_locators"),
      ].slice(0, 10),
      retestScope: "affected_specs",
    });
  }

  if (suggestions.length === 0) {
    addSuggestion({
      id: input.createSuggestionId(),
      category: "test_architecture",
      priority: "low",
      confidence: 0.75,
      rationale: "No high-risk rule violations detected in baseline scan.",
      suggestion:
        "Introduce explicit test metadata and `data-testid` contracts for critical workflows to improve long-term maintainability.",
      affectedFiles: input.tests.slice(0, 5).map((test) => test.filePath),
      retestScope: "full_suite",
    });
  }

  const generatedAt = new Date().toISOString();
  const summary =
    suggestions.length === 1
      ? "1 prioritized improvement generated."
      : `${suggestions.length} prioritized improvements generated.`;
  return {
    generatedAt,
    score: input.review.score,
    summary,
    metadata: input.metadata,
    suggestions,
  };
};
