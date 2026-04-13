import { test, expect, type ConsoleMessage, type Response } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';
import { ManualExecutionPage } from '../../pages/ManualExecutionPage';

const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

test.describe('Manual Testing Route - Execution', () => {
  test('should execute manual flow and keep console/network clean', async ({ page }) => {
    test.setTimeout(120000);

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
    if (!(await manualPage.hasAvailableSuite())) {
      test.skip(true, 'No QA suites available to execute in this environment.');
    }
    const suiteSelected = await manualPage.selectFirstSuite();
    if (!suiteSelected) {
      test.skip(true, 'Unable to select a QA suite in this environment.');
    }
    await manualPage.startRun();
    const caseButtons = page.locator('[data-testid^="qa-case-"]');
    if ((await caseButtons.count()) === 0) {
      test.skip(true, "No QA cases available to execute in this environment.");
    }
    await manualPage.selectFirstCase();
    await manualPage.writeNotes('Manual QA note from E2E run');
    await manualPage.markDone('E2E Tester');
    await manualPage.finalizeRun();

    await expect(page.locator('text=Tester:').first()).toBeVisible();

    const actionableConsoleErrors = consoleErrors.filter(
      (message) =>
        !/TypeError: Load failed/i.test(message) &&
        !/TypeError: Failed to fetch/i.test(message) &&
        !/Failed to load resource: the server responded with a status of 404/i.test(message),
    );
    expect(actionableConsoleErrors, `Console errors:\n${actionableConsoleErrors.join('\n')}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(serverFailures, `API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join('\n')}`).toEqual([]);
  });
});
