import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Incident Management", () => {
  test("supports section switching through menu actions", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/incidents");
    await expect(page.getByTestId("incidents-nav-overview")).toBeVisible();
    await expect(page.getByTestId("incidents-nav-settings")).toBeVisible();
    await expect(page.getByTestId("incidents-nav-info")).toBeVisible();

    await page.getByTestId("incidents-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/incidents\/settings$/);
    await expect(page.getByText("SLA Defaults")).toBeVisible();

    await page.getByTestId("incidents-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/incidents\/info$/);
    await expect(page.getByText("Example Usage")).toBeVisible();

    await page.getByTestId("incidents-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/incidents$/);
    await expect(page.getByRole("button", { name: "Create Incident" })).toBeVisible();
  });

  test("supports deep links for settings and info", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/incidents/settings");
    await expect(page.getByTestId("incidents-nav-settings")).toBeVisible();
    await expect(page.getByTestId("incidents-active-section")).toContainText("settings");
    await expect(page.getByRole("heading", { name: "Escalation Rules" })).toBeVisible();

    await page.goto("/plugins/incidents/info");
    await expect(page.getByTestId("incidents-nav-info")).toBeVisible();
    await expect(page.getByTestId("incidents-active-section")).toContainText("info");
    await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  });
});
