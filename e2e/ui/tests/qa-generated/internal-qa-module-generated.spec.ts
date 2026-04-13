import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { InternalQaModuleQaPage } from "../../pages/qa-generated/InternalQaModuleQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("QA Generated Scaffold - Internal QA Module", () => {
  const significantConsoleErrors = (messages: string[]): string[] =>
    messages.filter((message) => {
      const normalized = message.toLowerCase();
      if (normalized.includes("typeerror: failed to fetch")) {
        return false;
      }
      if (normalized.includes("typeerror: load failed")) {
        return false;
      }
      return true;
    });

  test("covers manual mode shell on /manual-testing", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const qaPage = new InternalQaModuleQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await qaPage.gotoManual();
    await expect(qaPage.qaRunnerHeading).toBeVisible();
    await expect(qaPage.startRunButton).toBeVisible();
    await expect(qaPage.runHistoryHeading).toBeVisible();

    const blockingConsoleErrors = significantConsoleErrors(consoleErrors);
    expect(
      blockingConsoleErrors,
      `Console errors:\n${blockingConsoleErrors.join("\n")}`,
    ).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((item) => `${item.status} ${item.url}`).join("\n")}`,
    ).toEqual([]);
  });

  test("covers AI mode runtime strategy visibility on /ai-testing", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const qaPage = new InternalQaModuleQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await qaPage.gotoAi();
    await expect(qaPage.qaRunnerHeading).toBeVisible();
    await expect(qaPage.aiModePrompt).toBeVisible();
    await qaPage.expandTechnicalRuntimeDetails();
    await expect(qaPage.evidenceStorageLine).toContainText(/metadata_only/i);
    await expect(qaPage.executionIsolationLine).toContainText(/local_worker/i);
    await expect(qaPage.extractionTimingLine).toContainText(/in_repo_until_v1/i);

    const blockingConsoleErrors = significantConsoleErrors(consoleErrors);
    expect(
      blockingConsoleErrors,
      `Console errors:\n${blockingConsoleErrors.join("\n")}`,
    ).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((item) => `${item.status} ${item.url}`).join("\n")}`,
    ).toEqual([]);
  });
});
