import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { PluginsQaPage } from "../../pages/qa-generated/PluginsQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("QA Generated Scaffold - Plugins", () => {
  test("covers system plugins management page load", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const pluginsPage = new PluginsQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await pluginsPage.gotoSystemPlugins();
    await expect(pluginsPage.allPluginsHeading).toBeVisible();
    await expect(pluginsPage.statusActiveFilter).toBeVisible();
    await expect(pluginsPage.statusInactiveFilter).toBeVisible();
    await expect(pluginsPage.typeCoreFilter).toBeVisible();
    await expect(pluginsPage.typeOptionalFilter).toBeVisible();

    const actionableConsoleErrors = consoleErrors.filter(
      (message) => !/Failed to load resource: the server responded with a status of 404/i.test(message),
    );
    expect(actionableConsoleErrors, `Console errors:\n${actionableConsoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });
});
