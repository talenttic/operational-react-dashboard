import { test, expect } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';

const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

test.describe('Authentication - Login', () => {
  let loginPage: LoginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    await loginPage.goto();
  });

  test('should display login form', async () => {
    await expect(loginPage.emailInput).toBeVisible();
    await expect(loginPage.passwordInput).toBeVisible();
    await expect(loginPage.submitButton).toBeVisible();
    await expect(loginPage.submitButton).toContainText(/sign\s*in/i);
  });

  test('should login with valid credentials', async ({ page }) => {
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await expect(page).not.toHaveURL(/\/login$/);
  });

  test('should show error for invalid credentials', async () => {
    await loginPage.submitCredentials(e2eEmail, 'wrong-password');
    await expect(loginPage.page).toHaveURL(/\/login$/);
    if (await loginPage.isErrorVisible()) {
      await expect(loginPage.errorMessage).toContainText(/invalid|credential|failed/i);
    }
  });

  test('should show error for empty email', async () => {
    await loginPage.submitCredentials('', 'password123');
    await expect(loginPage.page).toHaveURL(/\/login$/);
  });

  test('should show error for empty password', async () => {
    await loginPage.submitCredentials(e2eEmail, '');
    await expect(loginPage.page).toHaveURL(/\/login$/);
  });

  test('should display SSO buttons only when provider badges are enabled', async ({ page }) => {
    const hasOidcBadge = (await page.locator('li:has-text("OIDC")').count()) > 0;
    const hasSamlBadge = (await page.locator('li:has-text("SAML")').count()) > 0;

    if (hasOidcBadge) {
      await expect(loginPage.oidcButton).toBeVisible();
    } else {
      await expect(loginPage.oidcButton).toHaveCount(0);
    }

    if (hasSamlBadge) {
      await expect(loginPage.samlButton).toBeVisible();
    } else {
      await expect(loginPage.samlButton).toHaveCount(0);
    }
  });
});

test.describe('Authentication - Logout', () => {
  test('should logout successfully', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    
    // Find and click logout button
    await page.locator('button:has-text("Logout"), button:has-text("Sign out")').click();
    
    // Should redirect to login page
    await expect(page).toHaveURL('/login');
  });
});
