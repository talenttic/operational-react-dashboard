import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { attachRuntimeCollectors } from "../qa-generated/helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - AI Workflows", () => {
  test("loads section menu and supports section switching", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/ai-workflows");
    await expect(page.getByTestId("ai-workflows-nav-overview")).toBeVisible();
    await expect(page.getByTestId("ai-workflows-nav-settings")).toBeVisible();
    await expect(page.getByTestId("ai-workflows-nav-info")).toBeVisible();

    await page.getByTestId("ai-workflows-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/ai-workflows\/settings$/);
    await expect(page.getByText("Provider Controls")).toBeVisible();

    await page.getByTestId("ai-workflows-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/ai-workflows\/info$/);
    await expect(page.getByText("Example Usage")).toBeVisible();

    await page.getByTestId("ai-workflows-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/ai-workflows$/);
    await expect(page.getByRole("heading", { name: "Analyze Brief" })).toBeVisible();

    const actionableConsoleErrors = consoleErrors.filter(
      (message) =>
        !/TypeError: Load failed/i.test(message) &&
        !/TypeError: Failed to fetch/i.test(message) &&
        !/Failed to load resource: the server responded with a status of 429/i.test(message),
    );
    expect(actionableConsoleErrors, `Console errors:\n${actionableConsoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(serverFailures, `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`).toEqual([]);
  });

  test("supports direct deep links for settings and info routes", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/ai-workflows/settings");
    await expect(page.getByTestId("ai-workflows-nav-settings")).toBeVisible();
    await expect(page.getByText("Provider Controls")).toBeVisible();

    await page.goto("/plugins/ai-workflows/info");
    await expect(page.getByTestId("ai-workflows-nav-info")).toBeVisible();
    await expect(page.getByText("Integration Mode")).toBeVisible();
  });
});
