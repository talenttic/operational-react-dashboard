import { test as setup, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';

const authFile = 'e2e/ui/fixtures/.auth/user.json';
const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

setup('authenticate', async ({ page }) => {
  const loginPage = new LoginPage(page);
  
  await loginPage.goto();
  await loginPage.login(e2eEmail, e2ePassword);
  await loginPage.waitForLoginComplete();
  await expect(page).not.toHaveURL(/\/login$/);
  
  await page.context().storageState({ path: authFile });
});
