import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { ObservabilityQaPage } from "../../pages/qa-generated/ObservabilityQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("QA Generated Scaffold - Observability", () => {
  test("covers logging center route load and core controls", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const observabilityPage = new ObservabilityQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await observabilityPage.goto();
    await expect(observabilityPage.loggingCenterHeading).toBeVisible();
    await expect(observabilityPage.exportCsvButton).toBeVisible();
    await expect(observabilityPage.exportJsonButton).toBeVisible();
    await expect(observabilityPage.exportHistoryHeading).toBeVisible();

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });
});

