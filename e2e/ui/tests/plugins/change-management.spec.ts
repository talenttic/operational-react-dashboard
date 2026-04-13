import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Change Management", () => {
  test("supports section switching through menu actions", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/change-management");
    await expect(page.getByTestId("change-nav-overview")).toBeVisible();
    await expect(page.getByTestId("change-nav-settings")).toBeVisible();
    await expect(page.getByTestId("change-nav-info")).toBeVisible();

    await page.getByTestId("change-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/change-management\/settings$/);
    await expect(page.getByRole("heading", { name: "Risk & Approval Gates" })).toBeVisible();

    await page.getByTestId("change-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/change-management\/info$/);
    await expect(page.getByRole("heading", { name: "Example Usage" })).toBeVisible();

    await page.getByTestId("change-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/change-management$/);
    await expect(page.getByRole("heading", { name: "Create Change Request" })).toBeVisible();
  });

  test("supports deep links for settings and info", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/change-management/settings");
    await expect(page.getByRole("heading", { name: "Maintenance Defaults" })).toBeVisible();
    if ((await page.getByTestId("change-nav-settings").count()) > 0) {
      await expect(page.getByTestId("change-nav-settings")).toBeVisible();
    }

    await page.goto("/plugins/change-management/info");
    await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
    if ((await page.getByTestId("change-nav-info").count()) > 0) {
      await expect(page.getByTestId("change-nav-info")).toBeVisible();
    }
  });
});
