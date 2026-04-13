import { expect, test } from "@playwright/test";
import { AuthQaPage } from "../../pages/qa-generated/AuthQaPage";
import { attachRuntimeCollectors } from "./helpers";

test.describe("QA Generated Scaffold - Auth", () => {
  test("covers login page render and invalid credentials path", async ({ page }) => {
    const authPage = new AuthQaPage(page);
    const { consoleErrors } = attachRuntimeCollectors(page);

    await page.context().clearCookies();
    await page.addInitScript(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await authPage.gotoLogin();
    await expect(authPage.signInHeading).toBeVisible();
    await expect(authPage.emailInput).toBeVisible();
    await expect(authPage.passwordInput).toBeVisible();
    await expect(authPage.signInButton).toContainText(/sign in/i);

    await authPage.submitCredentials("invalid-user@example.local", "wrong-password");
    await expect(page).toHaveURL(/\/login$/);
    if (await authPage.errorBanner.isVisible()) {
      await expect(authPage.errorBanner).toContainText(/invalid|credential|failed|unable/i);
    }

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
  });
});
