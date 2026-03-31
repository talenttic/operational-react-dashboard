import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Credentials Health", () => {
  test("supports section switching through menu actions", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/credentials");
    await expect(page.getByTestId("credentials-nav-overview")).toBeVisible();
    await expect(page.getByTestId("credentials-nav-settings")).toBeVisible();
    await expect(page.getByTestId("credentials-nav-info")).toBeVisible();

    await page.getByTestId("credentials-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/credentials\/settings$/);
    await expect(page.getByRole("heading", { name: "Rotation Policy Defaults" })).toBeVisible();

    await page.getByTestId("credentials-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/credentials\/info$/);
    await expect(page.getByRole("heading", { name: "Example Usage" })).toBeVisible();

    await page.getByTestId("credentials-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/credentials$/);
    await expect(page.getByRole("heading", { name: "Inventory" })).toBeVisible();
  });

  test("supports deep links for settings and info", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/credentials/settings");
    await expect(page.getByTestId("credentials-nav-settings")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ownership & Escalation" })).toBeVisible();

    await page.goto("/plugins/credentials/info");
    await expect(page.getByTestId("credentials-nav-info")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  });
});
