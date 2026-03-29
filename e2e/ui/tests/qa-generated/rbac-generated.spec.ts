import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { RbacQaPage } from "../../pages/qa-generated/RbacQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("QA Generated Scaffold - RBAC", () => {
  test("covers RBAC route accessibility for admin", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const rbacPage = new RbacQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await rbacPage.goto();
    await expect(rbacPage.workspaceHeading).toBeVisible();
    await expect(rbacPage.rolesPermissionsTab).toBeVisible();
    await expect(rbacPage.rolesCard).toBeVisible();

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });
});
