import path from "node:path";

type ReviewSuggestion = {
  id: string;
  category:
    | "selector_stability"
    | "timing_stability"
    | "security_hygiene"
    | "assertion_quality"
    | "test_architecture";
  priority: "high" | "medium" | "low";
  confidence: number;
  affectedFiles: string[];
  retestScope: "single_spec" | "affected_specs" | "full_suite";
};

type IntelligentReview = {
  suggestions: ReviewSuggestion[];
};

const buildQaFixDiffPreview = (input: {
  category: ReviewSuggestion["category"];
  filePath: string;
}): string => {
  if (input.category === "selector_stability") {
    return [
      `File: ${input.filePath}`,
      "--- before",
      "- const adminLink = page.locator('a:has-text(\"Admin\")');",
      "- await adminLink.click();",
      "--- after",
      "+ const adminLink = page.locator('a.inline-flex.rounded-xl.bg-brand-500[href=\"/admin\"]').first();",
      "+ await expect(adminLink).toBeVisible();",
      "+ await adminLink.click();",
    ].join("\n");
  }
  if (input.category === "timing_stability") {
    return [
      `File: ${input.filePath}`,
      "--- before",
      "- await page.waitForTimeout(500);",
      "--- after",
      "+ await expect(page.getByRole('heading', { name: /operations home/i })).toBeVisible();",
    ].join("\n");
  }
  if (input.category === "security_hygiene") {
    return [
      `File: ${input.filePath}`,
      "--- before",
      "- await loginPage.login('admin@enterprise.local', 'admin123!');",
      "--- after",
      "+ const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';",
      "+ const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';",
      "+ await loginPage.login(e2eEmail, e2ePassword);",
    ].join("\n");
  }
  if (input.category === "assertion_quality") {
    return [
      `File: ${input.filePath}`,
      "--- before",
      "- // test with no assertions",
      "--- after",
      "+ await expect(page).toHaveURL('/settings');",
    ].join("\n");
  }
  return [
    `File: ${input.filePath}`,
    "--- suggestion",
    "+ Add stable metadata and selectors (data-testid) for critical interactions.",
  ].join("\n");
};

export const buildQaIntelligentFixProposals = <TProposal>(input: {
  intelligentReview: IntelligentReview;
  maxProposals: number;
  createFixId: () => string;
  mapProposal: (proposal: {
    id: string;
    suggestionId: string;
    title: string;
    category: ReviewSuggestion["category"];
    priority: ReviewSuggestion["priority"];
    risk: "low" | "medium" | "high";
    confidence: number;
    filePath: string;
    changeType: "test_only" | "app_plus_test" | "config";
    diffPreview: string;
    retestScope: ReviewSuggestion["retestScope"];
    status: "pending";
    appliedAt: null;
    applyError: null;
    retestStatus: "not_run";
    retestAt: null;
    retestError: null;
    retestCommand: null;
  }) => TProposal;
}): TProposal[] => {
  const proposals: TProposal[] = [];
  for (const suggestion of input.intelligentReview.suggestions) {
    const affectedFiles = suggestion.affectedFiles.length > 0 ? suggestion.affectedFiles : ["unknown"];
    for (const filePath of affectedFiles) {
      if (proposals.length >= input.maxProposals) {
        return proposals;
      }
      const changeType: "test_only" | "app_plus_test" | "config" =
        suggestion.category === "selector_stability" ||
        suggestion.category === "timing_stability" ||
        suggestion.category === "assertion_quality"
          ? "test_only"
          : suggestion.category === "security_hygiene"
            ? "config"
            : "app_plus_test";
      const risk: "low" | "medium" | "high" =
        suggestion.priority === "high" ? "medium" : suggestion.priority === "medium" ? "low" : "low";
      proposals.push(
        input.mapProposal({
          id: input.createFixId(),
          suggestionId: suggestion.id,
          title: `${suggestion.category.replace(/_/g, " ")}: ${path.basename(filePath)}`,
          category: suggestion.category,
          priority: suggestion.priority,
          risk,
          confidence: suggestion.confidence,
          filePath,
          changeType,
          diffPreview: buildQaFixDiffPreview({
            category: suggestion.category,
            filePath,
          }),
          retestScope: suggestion.retestScope,
          status: "pending",
          appliedAt: null,
          applyError: null,
          retestStatus: "not_run",
          retestAt: null,
          retestError: null,
          retestCommand: null,
        }),
      );
    }
  }
  return proposals;
};
