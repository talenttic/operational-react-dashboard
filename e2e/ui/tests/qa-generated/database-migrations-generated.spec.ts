import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { DatabaseMigrationsQaPage } from "../../pages/qa-generated/DatabaseMigrationsQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("QA Generated Scaffold - Database Migrations", () => {
  test("covers system config route with runtime config visibility", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const migrationsPage = new DatabaseMigrationsQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await migrationsPage.goto();
    await expect(migrationsPage.systemHeading).toBeVisible();
    await expect(migrationsPage.configTab).toBeVisible();
    await expect(migrationsPage.runtimeConfigHeading).toBeVisible();
    await expect(migrationsPage.systemControlsHeading).toBeVisible();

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
