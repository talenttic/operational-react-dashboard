import { test, expect } from '@playwright/test';
import { WebhooksPage } from '../../pages/WebhooksPage';
import { LoginPage } from '../../pages/LoginPage';

const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

test.describe('Webhooks Plugin', () => {
  let webhooksPage: WebhooksPage;

  test.beforeEach(async ({ page }) => {
    webhooksPage = new WebhooksPage(page);
    
    // Login before each test
    const loginPage = new LoginPage(page);
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
  });

  test('should display webhooks page', async ({ page }) => {
    await webhooksPage.goto();
    await webhooksPage.waitForLoad();
    await expect(webhooksPage.sectionHeader).toBeVisible();
  });

  test('should create a new webhook endpoint', async ({ page }) => {
    await webhooksPage.goto();
    await webhooksPage.waitForLoad();

    const endpointName = `Test Webhook ${Date.now()}`;
    await webhooksPage.createEndpoint(endpointName, 'https://example.com/webhook');

    await expect(page.getByText('Webhook endpoint created.')).toBeVisible();
    await expect(webhooksPage.endpointsTable.locator('tbody tr', { hasText: endpointName })).toBeVisible();
  });

  test('should toggle webhook endpoint enabled/disabled', async ({ page }) => {
    await webhooksPage.goto();
    await webhooksPage.waitForLoad();

    const rows = webhooksPage.endpointsTable.locator('tbody tr');
    if ((await rows.count()) === 0) {
      await webhooksPage.createEndpoint(`Toggle Webhook ${Date.now()}`, 'https://example.com/webhook');
      await expect(page.getByText('Webhook endpoint created.')).toBeVisible();
    }

    await webhooksPage.endpointsTable.getByTestId('webhooks-toggle').first().click();
    await expect(page.getByText(/Endpoint (enabled|disabled)\./)).toBeVisible();
  });

  test('should delete webhook endpoint with confirmation', async ({ page }) => {
    await webhooksPage.goto();
    await webhooksPage.waitForLoad();

    const rows = webhooksPage.endpointsTable.locator('tbody tr');
    if ((await rows.count()) === 0) {
      await webhooksPage.createEndpoint(`Delete Webhook ${Date.now()}`, 'https://example.com/webhook');
      await expect(page.getByText('Webhook endpoint created.')).toBeVisible();
    }

    await webhooksPage.endpointsTable.getByTestId('webhooks-delete').first().click();
    await expect(page.getByText('Delete Webhook Endpoint')).toBeVisible();
    await webhooksPage.confirmDelete();
    await expect(page.getByText('Endpoint deleted.')).toBeVisible();
  });

  test('should send test webhook', async ({ page }) => {
    await webhooksPage.goto();
    await webhooksPage.waitForLoad();

    const rows = webhooksPage.endpointsTable.locator('tbody tr');
    if ((await rows.count()) === 0) {
      await webhooksPage.createEndpoint(`Test Webhook ${Date.now()}`, 'https://example.com/webhook');
      await expect(page.getByText('Webhook endpoint created.')).toBeVisible();
    }

    await webhooksPage.endpointsTable.getByTestId('webhooks-test').first().click();
    await expect(page.getByText('Test webhook queued.')).toBeVisible();
  });

  test('should navigate between sections', async ({ page }) => {
    await webhooksPage.goto();
    await webhooksPage.waitForLoad();

    await webhooksPage.selectSettingsSection();
    await expect(page.getByRole('heading', { name: 'Webhook Plugin Settings' })).toBeVisible();

    await webhooksPage.selectInfoSection();
    await expect(page.getByRole('heading', { name: 'About This Plugin' })).toBeVisible();

    await webhooksPage.selectOverviewSection();
    await expect(page.getByRole('heading', { name: 'Create endpoint' })).toBeVisible();
  });

  test('should display webhook deliveries', async ({ page }) => {
    await webhooksPage.goto();
    await webhooksPage.waitForLoad();

    await expect(webhooksPage.deliveriesTable).toBeVisible();
    await expect(webhooksPage.deliveriesTable.getByRole('columnheader', { name: 'Endpoint' })).toBeVisible();
    await expect(webhooksPage.deliveriesTable.getByRole('columnheader', { name: 'Event' })).toBeVisible();
    await expect(webhooksPage.deliveriesTable.getByRole('columnheader', { name: 'Status' })).toBeVisible();
  });
});
