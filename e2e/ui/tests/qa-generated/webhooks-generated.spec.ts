import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { WebhooksQaPage } from "../../pages/qa-generated/WebhooksQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("QA Generated Scaffold - Webhooks", () => {
  test("covers webhooks plugin page load", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const webhooksPage = new WebhooksQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await webhooksPage.goto();
    await expect(webhooksPage.heading).toBeVisible();
    await expect(webhooksPage.overviewTab).toBeVisible();
    await expect(webhooksPage.settingsTab).toBeVisible();
    await expect(webhooksPage.infoTab).toBeVisible();
    await expect(webhooksPage.endpointsHeading).toBeVisible();

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });
});
