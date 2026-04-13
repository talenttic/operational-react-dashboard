import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { ChecklistQaPage } from "../../pages/qa-generated/ChecklistQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("QA Generated Scaffold - Checklist", () => {
  test("covers manual testing route and run-history shell", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const checklistPage = new ChecklistQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await checklistPage.goto();
    await expect(checklistPage.qaRunnerHeading).toBeVisible();
    await expect(checklistPage.startRunButton).toBeVisible();
    await expect(checklistPage.runHistoryHeading).toBeVisible();
    if ((await checklistPage.casesHeading.count()) > 0) {
      await expect(checklistPage.casesHeading).toBeVisible();
    }

    const actionableConsoleErrors = consoleErrors.filter(
      (message) => !/net::ERR_NETWORK_CHANGED/i.test(message),
    );
    expect(actionableConsoleErrors, `Console errors:\n${actionableConsoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });
});
