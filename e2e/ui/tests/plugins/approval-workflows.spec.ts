import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Approval Workflows", () => {
  test("supports section switching through menu actions", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/approval-workflows");
    await expect(page.getByTestId("approval-nav-overview")).toBeVisible();
    await expect(page.getByTestId("approval-nav-settings")).toBeVisible();
    await expect(page.getByTestId("approval-nav-info")).toBeVisible();

    await page.getByTestId("approval-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/approval-workflows\/settings$/);
    await expect(page.getByRole("heading", { name: "Approval Chains" })).toBeVisible();

    await page.getByTestId("approval-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/approval-workflows\/info$/);
    await expect(page.getByRole("heading", { name: "Example Usage" })).toBeVisible();

    await page.getByTestId("approval-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/approval-workflows$/);
    await expect(page.getByRole("button", { name: "Create Workflow" })).toBeVisible();
  });

  test("supports deep links for settings and info", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/approval-workflows/settings");
    await expect(page.getByTestId("approval-nav-settings")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Escalation Defaults" })).toBeVisible();

    await page.goto("/plugins/approval-workflows/info");
    await expect(page.getByTestId("approval-nav-info")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  });
});
