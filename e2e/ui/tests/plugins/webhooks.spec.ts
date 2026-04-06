import { test, expect } from '@playwright/test';
import { WebhooksPage } from '../../pages/WebhooksPage';

const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

test.describe('Webhooks Plugin', () => {
  let webhooksPage: WebhooksPage;

  test.beforeEach(async ({ page }) => {
    webhooksPage = new WebhooksPage(page);
    
    // Login before each test
    await page.goto('/login');
    await page.fill('input[type="email"]', e2eEmail);
    await page.fill('input[type="password"]', e2ePassword);
    await page.click('button[type="submit"]');
    await page.waitForURL('/');
  });

  test('should display webhooks page', async ({ page }) => {
    await page.goto('/plugins/webhooks');
    await expect(page.locator('h1')).toContainText('Webhooks');
  });

  test('should create a new webhook endpoint', async ({ page }) => {
    await page.goto('/plugins/webhooks');
    
    // Fill in the form
    await page.fill('input[placeholder*="Name"]', 'Test Webhook');
    await page.fill('input[type="url"]', 'https://example.com/webhook');
    
    // Click create button
    await page.click('button:has-text("Create Endpoint")');
    
    // Verify success message
    await expect(page.locator('text=Webhook endpoint created')).toBeVisible();
  });

  test('should toggle webhook endpoint enabled/disabled', async ({ page }) => {
    await page.goto('/plugins/webhooks');
    
    // Wait for endpoints to load
    await page.waitForSelector('table');
    
    // Find and click the Enable/Disable button
    const toggleButton = page.locator('button:has-text("Disable"), button:has-text("Enable")').first();
    await toggleButton.click();
    
    // Verify success message
    await expect(page.locator('text=Endpoint')).toBeVisible();
  });

  test('should delete webhook endpoint with confirmation', async ({ page }) => {
    await page.goto('/plugins/webhooks');
    
    // Wait for endpoints to load
    await page.waitForSelector('table');
    
    // Find and click the Delete button
    const deleteButton = page.locator('button:has-text("Delete")').first();
    await deleteButton.click();
    
    // Verify confirmation dialog appears
    await expect(page.locator('text=Delete Webhook Endpoint')).toBeVisible();
    
    // Click confirm delete
    await page.click('button:has-text("Delete"):not(:has-text("Delete Webhook"))');
    
    // Verify success message
    await expect(page.locator('text=Endpoint deleted')).toBeVisible();
  });

  test('should send test webhook', async ({ page }) => {
    await page.goto('/plugins/webhooks');
    
    // Wait for endpoints to load
    await page.waitForSelector('table');
    
    // Find and click the Test button
    const testButton = page.locator('button:has-text("Test")').first();
    await testButton.click();
    
    // Verify success message
    await expect(page.locator('text=Test webhook queued')).toBeVisible();
  });

  test('should navigate between sections', async ({ page }) => {
    await page.goto('/plugins/webhooks');
    
    // Click Settings section
    await page.click('button:has-text("Settings")');
    await expect(page.locator('text=Webhook Plugin Settings')).toBeVisible();
    
    // Click App Info section
    await page.click('button:has-text("App Info")');
    await expect(page.locator('text=About This Plugin')).toBeVisible();
    
    // Click Overview section
    await page.click('button:has-text("Overview")');
    await expect(page.locator('text=Create endpoint')).toBeVisible();
  });

  test('should display webhook deliveries', async ({ page }) => {
    await page.goto('/plugins/webhooks');
    
    // Wait for deliveries table to load
    await page.waitForSelector('table');
    
    // Verify deliveries table headers
    await expect(page.locator('th:has-text("Endpoint")')).toBeVisible();
    await expect(page.locator('th:has-text("Event")')).toBeVisible();
    await expect(page.locator('th:has-text("Status")')).toBeVisible();
  });
});