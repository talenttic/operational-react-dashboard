import { test as setup, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';

const authFile = 'e2e/ui/fixtures/.auth/user.json';

setup('authenticate', async ({ page }) => {
  const loginPage = new LoginPage(page);
  
  await loginPage.goto();
  await loginPage.login('admin@enterprise.local', 'admin123!');
  await loginPage.waitForLoginComplete();
  
  await page.context().storageState({ path: authFile });
});