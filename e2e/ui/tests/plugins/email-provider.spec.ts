import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { EmailProviderPage } from "../../pages/EmailProviderPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Email Provider", () => {
  test("loads email provider configuration form", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const emailPage = new EmailProviderPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await emailPage.goto();

    await expect(emailPage.hostInput).toBeVisible();
    await expect(emailPage.portInput).toBeVisible();
    await expect(emailPage.fromEmailInput).toBeVisible();
    await expect(emailPage.saveButton).toBeVisible();
    await expect(emailPage.testToInput).toBeVisible();
    await expect(emailPage.testSendButton).toBeVisible();
  });
});
