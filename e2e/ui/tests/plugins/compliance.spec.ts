import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Compliance Center", () => {
  test("supports section switching through menu actions", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/compliance");
    await expect(page.getByTestId("compliance-nav-overview")).toBeVisible();
    await expect(page.getByTestId("compliance-nav-settings")).toBeVisible();
    await expect(page.getByTestId("compliance-nav-info")).toBeVisible();

    await page.getByTestId("compliance-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/compliance\/settings$/);
    await expect(page.getByRole("heading", { name: "Retention Controls" })).toBeVisible();

    await page.getByTestId("compliance-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/compliance\/info$/);
    await expect(page.getByRole("heading", { name: "Example Usage" })).toBeVisible();

    await page.getByTestId("compliance-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/compliance$/);
    await expect(page.getByRole("heading", { name: "Controls" })).toBeVisible();
  });

  test("supports deep links for settings and info", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/compliance/settings");
    await expect(page.getByTestId("compliance-nav-settings")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Export Governance" })).toBeVisible();

    await page.goto("/plugins/compliance/info");
    await expect(page.getByTestId("compliance-nav-info")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  });
});
