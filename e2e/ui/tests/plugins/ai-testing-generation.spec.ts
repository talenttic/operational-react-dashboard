import { test } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';
import { ManualTestingPage } from '../../pages/ManualTestingPage';

const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

test.describe('AI Testing Route - Auto Generation', () => {
  test('should generate and load tests scoped to /ai-testing', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const manualTestingPage = new ManualTestingPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await manualTestingPage.goto();
    await manualTestingPage.switchToAiMode();
    await manualTestingPage.fillGenerationInput({
      prompt: 'Generate QA tests for AI testing route generation flow',
      route: '/ai-testing',
    });

    await manualTestingPage.generateTests();
    await manualTestingPage.waitForGenerationCompleted();

    await manualTestingPage.loadGeneratedTests();
    await manualTestingPage.expectLoadedTestsBanner();
  });
});
