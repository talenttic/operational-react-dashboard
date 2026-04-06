import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

type QaTestType = "ui_functional" | "visual_regression" | "accessibility" | "integration_e2e" | "security";
type QaPomRuleMode = "off" | "warn" | "strict";

type QaTestQualityReviewIssue = {
  id: string;
  severity: "low" | "medium" | "high";
  ruleId: string;
  message: string;
  filePath: string;
  line: number | null;
  suggestion: string;
};

type QaGeneratedTestArtifact = {
  id: string;
  title: string;
  testType: QaTestType;
  riskLevel: "low" | "medium" | "high";
  tags: string[];
  featureKey: string;
  filePath: string;
  testIdSelectors: string[];
};

const resolveExistingTestsDir = (testDir: string | undefined, cwd: string): string => {
  const configured = (testDir ?? "").trim();
  if (configured) {
    if (path.isAbsolute(configured)) {
      try {
        readdirSync(configured);
        return configured;
      } catch {
        throw new Error("qa_existing_tests_dir_not_found");
      }
    }
    const configuredCandidates = [
      path.resolve(cwd, configured),
      path.resolve(cwd, "..", configured),
      path.resolve(cwd, "..", "..", configured),
    ];
    for (const candidate of configuredCandidates) {
      try {
        readdirSync(candidate);
        return candidate;
      } catch {
        // Try next candidate.
      }
    }
    throw new Error("qa_existing_tests_dir_not_found");
  }
  const candidates = [
    path.resolve(cwd, "e2e/ui/tests"),
    path.resolve(cwd, "../e2e/ui/tests"),
    path.resolve(cwd, "../../e2e/ui/tests"),
  ];
  for (const candidate of candidates) {
    try {
      readdirSync(candidate);
      return candidate;
    } catch {
      // Ignore missing candidate and continue.
    }
  }
  throw new Error("qa_existing_tests_dir_not_found");
};

const listSpecFiles = (rootDir: string): string[] => {
  const files: string[] = [];
  const walk = (current: string): void => {
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (
        entry.isFile() &&
        (entry.name.endsWith(".spec.ts") || entry.name.endsWith(".spec.tsx") || entry.name.endsWith(".spec.js"))
      ) {
        files.push(fullPath);
      }
    }
  };
  walk(rootDir);
  return files;
};

const inferTestTypeFromText = (text: string): QaTestType => {
  const normalized = text.toLowerCase();
  if (normalized.includes("@security") || normalized.includes("security")) return "security";
  if (normalized.includes("@visual") || normalized.includes("visual")) return "visual_regression";
  if (normalized.includes("@a11y") || normalized.includes("accessibility")) return "accessibility";
  if (normalized.includes("@e2e") || normalized.includes("integration")) return "integration_e2e";
  return "ui_functional";
};

const extractTagsFromText = (text: string): string[] => {
  const matches = text.match(/@[a-z0-9_-]+/gi) ?? [];
  return Array.from(new Set(matches.map((item) => item.toLowerCase())));
};

const lineFromIndex = (content: string, index: number): number => {
  if (index <= 0) {
    return 1;
  }
  return content.slice(0, index).split("\n").length;
};

const analyzeTestFileQuality = (input: {
  content: string;
  relativePath: string;
  pomRuleMode: QaPomRuleMode;
  pomDirectLocatorThreshold: number;
  createReviewIssueId: () => string;
}): QaTestQualityReviewIssue[] => {
  const issues: QaTestQualityReviewIssue[] = [];
  const pushIssue = (issue: Omit<QaTestQualityReviewIssue, "id">): void => {
    issues.push({ id: input.createReviewIssueId(), ...issue });
  };
  const { content, relativePath } = input;

  const hasTextPattern = /a:has-text\(/g;
  let hasTextMatch = hasTextPattern.exec(content);
  while (hasTextMatch) {
    pushIssue({
      severity: "high",
      ruleId: "selector.ambiguous_has_text",
      message: "Ambiguous anchor selector `a:has-text(...)` can cause strict-mode failures.",
      filePath: relativePath,
      line: lineFromIndex(content, hasTextMatch.index),
      suggestion: "Use scoped locator by container + href or add a stable data-testid for the target element.",
    });
    hasTextMatch = hasTextPattern.exec(content);
  }

  const waitForTimeoutPattern = /waitForTimeout\s*\(/g;
  let waitMatch = waitForTimeoutPattern.exec(content);
  while (waitMatch) {
    pushIssue({
      severity: "medium",
      ruleId: "stability.wait_for_timeout",
      message: "Fixed `waitForTimeout` reduces determinism and may hide timing issues.",
      filePath: relativePath,
      line: lineFromIndex(content, waitMatch.index),
      suggestion: "Replace with explicit state assertions (e.g. expect(locator).toBeVisible(), toHaveURL).",
    });
    waitMatch = waitForTimeoutPattern.exec(content);
  }

  const hardcodedCredsPattern = /(['"`])(admin@enterprise\.local|admin123!)(['"`])/g;
  let credentialMatch = hardcodedCredsPattern.exec(content);
  while (credentialMatch) {
    pushIssue({
      severity: "high",
      ruleId: "security.hardcoded_credentials",
      message: "Hardcoded credentials detected in test source.",
      filePath: relativePath,
      line: lineFromIndex(content, credentialMatch.index),
      suggestion: "Use environment variables (E2E_EMAIL/E2E_PASSWORD) and avoid committing secrets.",
    });
    credentialMatch = hardcodedCredsPattern.exec(content);
  }

  const testCount = (content.match(/\btest\s*\(/g) ?? []).length;
  const expectCount = (content.match(/\bexpect\s*\(/g) ?? []).length;
  if (testCount > 0 && expectCount === 0) {
    pushIssue({
      severity: "medium",
      ruleId: "assertions.missing_expect",
      message: "Test file defines tests but no explicit assertions.",
      filePath: relativePath,
      line: null,
      suggestion: "Add explicit expect assertions for behavior and outcome validation.",
    });
  }

  if (input.pomRuleMode !== "off") {
    const isSpecFile =
      relativePath.endsWith(".spec.ts") ||
      relativePath.endsWith(".spec.tsx") ||
      relativePath.endsWith(".spec.js");
    if (isSpecFile) {
      const hasPomImport = /from\s+['"`].*\/pages\/.+['"`]/.test(content);
      const hasPomInstantiation = /new\s+[A-Z][A-Za-z0-9]*Page\s*\(/.test(content);
      const hasPomUsage = hasPomImport || hasPomInstantiation;
      const directLocatorCount = (
        content.match(/\bpage\.(locator|getByRole|getByText|getByLabel|getByPlaceholder|waitForTimeout)\s*\(/g) ?? []
      ).length;
      const severity = input.pomRuleMode === "strict" ? "high" : "medium";

      if (!hasPomUsage && directLocatorCount >= input.pomDirectLocatorThreshold) {
        pushIssue({
          severity,
          ruleId: "architecture.missing_page_object_model",
          message: "Spec uses many inline page selectors without a page object model.",
          filePath: relativePath,
          line: null,
          suggestion:
            "Create a page object under e2e/ui/pages and move repeated selectors/actions there; keep specs focused on behavior assertions.",
        });
      }

      if (hasPomUsage && directLocatorCount >= input.pomDirectLocatorThreshold * 2) {
        pushIssue({
          severity: "medium",
          ruleId: "architecture.excessive_inline_locators",
          message: "Spec mixes page objects with many inline selectors, reducing maintainability.",
          filePath: relativePath,
          line: null,
          suggestion:
            "Move repeated inline selectors into page object methods and keep only scenario-specific assertions in the spec.",
        });
      }
    }
  }

  return issues;
};

export const createQaExistingTestsGenerationJob = <TJob>(input: {
  db: DatabaseSync;
  payload: {
    requestedByUserId: string;
    selectedTestTypes?: QaTestType[];
    tags?: string[];
    testDir?: string;
  };
  normalizeTestTypes: (types: QaTestType[] | undefined) => QaTestType[];
  slugify: (input: string) => string;
  createId: () => string;
  createReviewIssueId: () => string;
  pomRuleMode: QaPomRuleMode;
  pomDirectLocatorThreshold: number;
  getGenerationJob: (jobId: string) => TJob;
  recordQaEvent: (event: {
    runId: string;
    action: string;
    actorUserId?: string | null;
    payload?: Record<string, unknown>;
  }) => void;
  cwd?: string;
}): TJob => {
  const cwd = input.cwd ?? process.cwd();
  const rootDir = resolveExistingTestsDir(input.payload.testDir, cwd);
  const selectedTypes = input.normalizeTestTypes(input.payload.selectedTestTypes);
  const requestedTags = (input.payload.tags ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean);
  const files = listSpecFiles(rootDir);
  const tests: QaGeneratedTestArtifact[] = [];
  const reviewIssues: QaTestQualityReviewIssue[] = [];
  let discoveredTests = 0;
  for (const file of files) {
    let content = "";
    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const relativeFilePath = path.relative(cwd, file);
    reviewIssues.push(
      ...analyzeTestFileQuality({
        content,
        relativePath: relativeFilePath,
        pomRuleMode: input.pomRuleMode,
        pomDirectLocatorThreshold: input.pomDirectLocatorThreshold,
        createReviewIssueId: input.createReviewIssueId,
      }),
    );
    const testRegex = /test\s*\(\s*["'`](.+?)["'`]/g;
    let match: RegExpExecArray | null = testRegex.exec(content);
    let index = 0;
    while (match) {
      discoveredTests += 1;
      const title = String(match[1] ?? "").trim();
      if (title) {
        const around = content.slice(Math.max(0, match.index - 220), Math.min(content.length, match.index + 220));
        const inferredType = inferTestTypeFromText(`${title}\n${around}`);
        const tags = extractTagsFromText(`${title}\n${around}`);
        const includeByType = selectedTypes.includes(inferredType);
        const includeByTags = requestedTags.length === 0 || requestedTags.some((tag) => tags.includes(tag));
        if (includeByType && includeByTags) {
          const caseSlug = input.slugify(title) || `existing-${index + 1}`;
          const featureKey = `existing-${caseSlug}`;
          tests.push({
            id: `existing_${input.createId()}`,
            title,
            testType: inferredType,
            riskLevel: inferredType === "security" ? "high" : "medium",
            tags: tags.length > 0 ? tags : [`@${inferredType.replace("_", "-")}`],
            featureKey,
            filePath: relativeFilePath,
            testIdSelectors: [`qa-${featureKey}-root`],
          });
          index += 1;
        }
      }
      match = testRegex.exec(content);
    }
  }

  const cases = tests.map((item) => ({
    title: item.title,
    useCase: `Execute existing test from ${item.filePath}`,
    expectedResult: "Playwright test passes and reports expected UI behavior.",
    priority: item.testType === "security" ? "high" : "medium",
    steps: ["Run existing Playwright test", "Capture test result and artifacts"],
    playwrightTags: item.tags,
  }));

  const now = new Date().toISOString();
  const jobId = input.createId();
  const suiteName = "Existing Playwright Suite";
  const severityWeight = { low: 5, medium: 10, high: 20 } as const;
  const issuePenalty = reviewIssues.reduce((total, issue) => total + severityWeight[issue.severity], 0);
  const reviewScore = Math.max(0, Math.min(100, 100 - issuePenalty));
  const review = {
    reviewedFiles: files.length,
    discoveredTests,
    loadedTests: tests.length,
    score: reviewScore,
    issueCount: reviewIssues.length,
    issues: reviewIssues.slice(0, 200),
  };
  input.db
    .prepare(
      `INSERT INTO qa_generation_jobs (
        id, requested_by_user_id, prompt, scope_json, status, result_json, error, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'completed', ?, NULL, ?, ?)`,
    )
    .run(
      jobId,
      input.payload.requestedByUserId,
      "Load existing Playwright test suite",
      JSON.stringify({ source: "playwright", rootDir }),
      JSON.stringify({
        suiteName,
        cases,
        tests,
        selectedTestTypes: selectedTypes,
        review,
      }),
      now,
      now,
    );
  input.recordQaEvent({
    runId: `generation_${jobId}`,
    action: "qa.generation.tests.completed",
    actorUserId: input.payload.requestedByUserId,
    payload: {
      source: "playwright",
      testDir: rootDir,
      generatedTests: tests.length,
      reviewIssueCount: review.issueCount,
      reviewScore: review.score,
    },
  });
  return input.getGenerationJob(jobId);
};
