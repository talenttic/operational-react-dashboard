import { test, expect } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';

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
    await expect(loginPage.submitButton).toHaveText('Sign in with Direct Login');
  });

  test('should login with valid credentials', async ({ page }) => {
    await loginPage.login('admin@enterprise.local', 'admin123!');
    await loginPage.waitForLoginComplete();
    
    await expect(page).toHaveURL('/');
  });

  test('should show error for invalid credentials', async () => {
    await loginPage.login('admin@enterprise.local', 'wrong-password');
    
    await expect(loginPage.isErrorVisible()).resolves.toBe(true);
    const errorText = await loginPage.getErrorText();
    expect(errorText).toContain('Invalid credentials');
  });

  test('should show error for empty email', async () => {
    await loginPage.login('', 'password123');
    
    await expect(loginPage.isErrorVisible()).resolves.toBe(true);
  });

  test('should show error for empty password', async () => {
    await loginPage.login('admin@enterprise.local', '');
    
    await expect(loginPage.isErrorVisible()).resolves.toBe(true);
  });

  test('should display SSO buttons when enabled', async () => {
    await expect(loginPage.oidcButton).toBeVisible();
    await expect(loginPage.samlButton).toBeVisible();
  });
});

test.describe('Authentication - Logout', () => {
  test('should logout successfully', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login('admin@enterprise.local', 'admin123!');
    await loginPage.waitForLoginComplete();
    
    // Find and click logout button
    await page.locator('button:has-text("Logout"), button:has-text("Sign out")').click();
    
    // Should redirect to login page
    await expect(page).toHaveURL('/login');
  });
});