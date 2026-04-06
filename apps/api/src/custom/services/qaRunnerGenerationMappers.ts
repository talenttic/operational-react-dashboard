import {
  asArray,
  asPriority,
  asRecord,
  asRiskLevel,
  asString,
  asTestType,
  parseJsonRecord,
} from "./qaRunnerPrimitives";

export const mapQaGenerationJobRow = (row: Record<string, unknown>): any => {
  const parsedScope = parseJsonRecord(String(row.scope_json ?? "{}"));
  const scope = {
    pluginIds: asArray(parsedScope.pluginIds)
      .map((value) => asString(value).trim())
      .filter(Boolean),
    routes: asArray(parsedScope.routes)
      .map((value) => asString(value).trim())
      .filter(Boolean),
  };
  const status =
    row.status === "running" || row.status === "completed" || row.status === "failed" ? row.status : "queued";
  const parsedResult = row.result_json ? parseJsonRecord(String(row.result_json)) : null;
  const resultSuiteName = parsedResult ? asString(parsedResult.suiteName).trim() : "";
  const resultCasesRaw = parsedResult ? asArray(parsedResult.cases) : [];
  const resultCases = resultCasesRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((testCase) => ({
      title: asString(testCase.title).trim(),
      useCase: asString(testCase.useCase).trim(),
      expectedResult: asString(testCase.expectedResult).trim(),
      priority: asPriority(testCase.priority),
      steps: asArray(testCase.steps)
        .map((step) => asString(step).trim())
        .filter(Boolean),
      playwrightTags: asArray(testCase.playwrightTags)
        .map((tag) => asString(tag).trim())
        .filter(Boolean),
    }))
    .filter((testCase) => Boolean(testCase.title) && Boolean(testCase.expectedResult) && testCase.steps.length > 0);
  const selectedTestTypes = asArray(parsedResult?.selectedTestTypes)
    .map((item) => asTestType(item))
    .filter((item) => item !== null);
  const testsRaw = asArray(parsedResult?.tests);
  const tests = testsRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((test) => ({
      id: asString(test.id).trim(),
      title: asString(test.title).trim(),
      testType: asTestType(test.testType) ?? "ui_functional",
      riskLevel: asRiskLevel(test.riskLevel),
      tags: asArray(test.tags)
        .map((item) => asString(item).trim())
        .filter(Boolean),
      featureKey: asString(test.featureKey).trim(),
      filePath: asString(test.filePath).trim(),
      testIdSelectors: asArray(test.testIdSelectors)
        .map((item) => asString(item).trim())
        .filter(Boolean),
    }))
    .filter((test) => Boolean(test.id) && Boolean(test.title));
  const parsedReview = asRecord(parsedResult?.review);
  const reviewIssuesRaw = asArray(parsedReview?.issues);
  const reviewIssues = reviewIssuesRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((issue) => {
      const severity =
        issue.severity === "high" || issue.severity === "medium" || issue.severity === "low"
          ? issue.severity
          : "low";
      return {
        id: asString(issue.id).trim(),
        severity,
        ruleId: asString(issue.ruleId).trim(),
        message: asString(issue.message).trim(),
        filePath: asString(issue.filePath).trim(),
        line: Number.isFinite(Number(issue.line)) ? Number(issue.line) : null,
        suggestion: asString(issue.suggestion).trim(),
      };
    })
    .filter((issue) => Boolean(issue.id) && Boolean(issue.message) && Boolean(issue.filePath));
  const review = parsedReview
    ? {
        reviewedFiles: Number(parsedReview.reviewedFiles ?? 0),
        discoveredTests: Number(parsedReview.discoveredTests ?? 0),
        loadedTests: Number(parsedReview.loadedTests ?? 0),
        score: Math.max(0, Math.min(100, Number(parsedReview.score ?? 0))),
        issueCount: Number(parsedReview.issueCount ?? reviewIssues.length),
        issues: reviewIssues,
      }
    : undefined;
  const parsedIntelligentReview = asRecord(parsedResult?.intelligentReview);
  const parsedIntelligentMetadata = asRecord(parsedIntelligentReview?.metadata);
  const intelligentMetadata = {
    provider: asString(parsedIntelligentMetadata?.provider).trim() || "internal-heuristic",
    model: asString(parsedIntelligentMetadata?.model).trim() || "qa-review-ruleset-v1",
    mode:
      parsedIntelligentMetadata?.mode === "llm" ||
      parsedIntelligentMetadata?.mode === "hybrid" ||
      parsedIntelligentMetadata?.mode === "heuristic"
        ? parsedIntelligentMetadata.mode
        : "heuristic",
  };
  const intelligentSuggestionsRaw = asArray(parsedIntelligentReview?.suggestions);
  const intelligentSuggestions = intelligentSuggestionsRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((suggestion) => {
      const category =
        suggestion.category === "selector_stability" ||
        suggestion.category === "timing_stability" ||
        suggestion.category === "security_hygiene" ||
        suggestion.category === "assertion_quality" ||
        suggestion.category === "test_architecture"
          ? suggestion.category
          : "test_architecture";
      const priority =
        suggestion.priority === "high" || suggestion.priority === "medium" || suggestion.priority === "low"
          ? suggestion.priority
          : "low";
      const retestScope =
        suggestion.retestScope === "single_spec" ||
        suggestion.retestScope === "affected_specs" ||
        suggestion.retestScope === "full_suite"
          ? suggestion.retestScope
          : "affected_specs";
      return {
        id: asString(suggestion.id).trim(),
        category,
        priority,
        confidence: Math.max(0, Math.min(1, Number(suggestion.confidence ?? 0.5))),
        rationale: asString(suggestion.rationale).trim(),
        suggestion: asString(suggestion.suggestion).trim(),
        affectedFiles: asArray(suggestion.affectedFiles)
          .map((item) => asString(item).trim())
          .filter(Boolean),
        retestScope,
      };
    })
    .filter((suggestion) => Boolean(suggestion.id) && Boolean(suggestion.suggestion));
  const intelligentReview = parsedIntelligentReview
    ? {
        generatedAt: asString(parsedIntelligentReview.generatedAt).trim() || "",
        score: Math.max(0, Math.min(100, Number(parsedIntelligentReview.score ?? 0))),
        summary: asString(parsedIntelligentReview.summary).trim(),
        metadata: intelligentMetadata,
        suggestions: intelligentSuggestions,
      }
    : undefined;
  const proposalsRaw = asArray(parsedResult?.intelligentFixProposals);
  const intelligentFixProposals = proposalsRaw
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value))
    .map((proposal) => {
      const category =
        proposal.category === "selector_stability" ||
        proposal.category === "timing_stability" ||
        proposal.category === "security_hygiene" ||
        proposal.category === "assertion_quality" ||
        proposal.category === "test_architecture"
          ? proposal.category
          : "test_architecture";
      const priority =
        proposal.priority === "high" || proposal.priority === "medium" || proposal.priority === "low"
          ? proposal.priority
          : "low";
      const risk =
        proposal.risk === "high" || proposal.risk === "medium" || proposal.risk === "low"
          ? proposal.risk
          : "low";
      const changeType =
        proposal.changeType === "test_only" ||
        proposal.changeType === "app_plus_test" ||
        proposal.changeType === "config"
          ? proposal.changeType
          : "test_only";
      const retestScope =
        proposal.retestScope === "single_spec" ||
        proposal.retestScope === "affected_specs" ||
        proposal.retestScope === "full_suite"
          ? proposal.retestScope
          : "affected_specs";
      const proposalStatus =
        proposal.status === "applied" || proposal.status === "failed" || proposal.status === "pending"
          ? proposal.status
          : "pending";
      const retestStatus =
        proposal.retestStatus === "passed" || proposal.retestStatus === "failed" || proposal.retestStatus === "not_run"
          ? proposal.retestStatus
          : "not_run";
      return {
        id: asString(proposal.id).trim(),
        suggestionId: asString(proposal.suggestionId).trim(),
        title: asString(proposal.title).trim(),
        category,
        priority,
        risk,
        confidence: Math.max(0, Math.min(1, Number(proposal.confidence ?? 0.5))),
        filePath: asString(proposal.filePath).trim(),
        changeType,
        diffPreview: asString(proposal.diffPreview).trim(),
        retestScope,
        status: proposalStatus,
        appliedAt: proposal.appliedAt ? asString(proposal.appliedAt).trim() : null,
        applyError: proposal.applyError ? asString(proposal.applyError).trim() : null,
        retestStatus,
        retestAt: proposal.retestAt ? asString(proposal.retestAt).trim() : null,
        retestError: proposal.retestError ? asString(proposal.retestError).trim() : null,
        retestCommand: proposal.retestCommand ? asString(proposal.retestCommand).trim() : null,
      };
    })
    .filter((proposal) => Boolean(proposal.id) && Boolean(proposal.title) && Boolean(proposal.filePath));
  const parsedAutomation = asRecord(parsedResult?.automation);
  const automation = parsedAutomation
    ? {
        strategy:
          parsedAutomation.strategy === "continuous_fix" || parsedAutomation.strategy === "alert_only"
            ? parsedAutomation.strategy
            : "alert_only",
        status:
          parsedAutomation.status === "fixed" ||
          parsedAutomation.status === "partial" ||
          parsedAutomation.status === "attention" ||
          parsedAutomation.status === "clean"
            ? parsedAutomation.status
            : "attention",
        startedAt: asString(parsedAutomation.startedAt).trim(),
        completedAt: asString(parsedAutomation.completedAt).trim(),
        iterations: Number(parsedAutomation.iterations ?? 0),
        appliedCount: Number(parsedAutomation.appliedCount ?? 0),
        passedRetests: Number(parsedAutomation.passedRetests ?? 0),
        failedRetests: Number(parsedAutomation.failedRetests ?? 0),
        remainingProposals: Number(parsedAutomation.remainingProposals ?? 0),
        message: asString(parsedAutomation.message).trim(),
      }
    : undefined;

  return {
    id: String(row.id),
    requestedByUserId: String(row.requested_by_user_id ?? ""),
    prompt: String(row.prompt ?? ""),
    scope,
    status,
    result:
      resultSuiteName && status === "completed"
        ? {
            suiteName: resultSuiteName,
            cases: resultCases,
            tests,
            selectedTestTypes,
            review,
            intelligentReview,
            intelligentFixProposals,
            automation,
          }
        : null,
    error: row.error ? String(row.error) : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
};

export const mapQaAiExecutionJobRow = (row: Record<string, unknown>): any => {
  const status =
    row.status === "running" ||
    row.status === "completed" ||
    row.status === "failed" ||
    row.status === "cancelled"
      ? row.status
      : "queued";
  return {
    id: String(row.id),
    runId: String(row.run_id),
    status,
    playwrightCommand: String(row.playwright_command ?? ""),
    reportRef: row.report_ref ? String(row.report_ref) : null,
    traceRef: row.trace_ref ? String(row.trace_ref) : null,
    videoRef: row.video_ref ? String(row.video_ref) : null,
    error: row.error ? String(row.error) : null,
    startedAt: row.started_at ? String(row.started_at) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
};
