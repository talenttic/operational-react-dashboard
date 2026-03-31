import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Notifications", () => {
  test("supports section switching through menu actions", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/notifications");
    await expect(page.getByTestId("notifications-nav-overview")).toBeVisible();
    await expect(page.getByTestId("notifications-nav-settings")).toBeVisible();
    await expect(page.getByTestId("notifications-nav-info")).toBeVisible();

    await page.getByTestId("notifications-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/notifications\/settings$/);
    await expect(page.getByRole("heading", { name: "Routing Defaults" })).toBeVisible();

    await page.getByTestId("notifications-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/notifications\/info$/);
    await expect(page.getByRole("heading", { name: "Example Usage" })).toBeVisible();

    await page.getByTestId("notifications-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/notifications$/);
    await expect(page.getByRole("heading", { name: "Create Rule" })).toBeVisible();
  });

  test("supports deep links for settings and info", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/notifications/settings");
    await expect(page.getByTestId("notifications-nav-settings")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reliability Controls" })).toBeVisible();

    await page.goto("/plugins/notifications/info");
    await expect(page.getByTestId("notifications-nav-info")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  });
});
