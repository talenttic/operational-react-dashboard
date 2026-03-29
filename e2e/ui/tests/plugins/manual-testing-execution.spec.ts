import { test, expect, type ConsoleMessage, type Response } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';
import { ManualExecutionPage } from '../../pages/ManualExecutionPage';

const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

test.describe('Manual Testing Route - Execution', () => {
  test('should execute manual flow and keep console/network clean', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const manualPage = new ManualExecutionPage(page);

    const consoleErrors: string[] = [];
    const apiFailures: Array<{ status: number; url: string }> = [];

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    page.on('console', (message: ConsoleMessage) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });

    page.on('response', (response: Response) => {
      const request = response.request();
      const resourceType = request.resourceType();
      if (resourceType !== 'fetch' && resourceType !== 'xhr') {
        return;
      }
      if (response.status() >= 400) {
        apiFailures.push({ status: response.status(), url: response.url() });
      }
    });

    await manualPage.goto();
    await manualPage.startRun();
    await manualPage.selectFirstCase();
    await manualPage.writeNotes('Manual QA note from E2E run');
    await manualPage.markDone('E2E Tester');
    await manualPage.finalizeRun();

    await expect(page.locator('text=Tester:').first()).toBeVisible();

    expect(consoleErrors, `Console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
    expect(apiFailures, `API failures:\n${apiFailures.map((x) => `${x.status} ${x.url}`).join('\n')}`).toEqual([]);
  });
});
