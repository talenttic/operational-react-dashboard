import { test, expect } from '@playwright/test';
import { DashboardPage } from '../../pages/DashboardPage';
import { LoginPage } from '../../pages/LoginPage';

const e2eEmail = process.env.E2E_EMAIL || 'admin@enterprise.local';
const e2ePassword = process.env.E2E_PASSWORD || 'admin123!';

test.describe('Dashboard', () => {
  let dashboardPage: DashboardPage;
  let loginPage: LoginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    dashboardPage = new DashboardPage(page);
    
    // Login before each test
    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
  });

  test('should display dashboard header', async () => {
    await dashboardPage.waitForLoad();
    await expect(dashboardPage.sectionHeader).toBeVisible();
    await expect(dashboardPage.sectionHeader).toHaveText('Operations Home');
  });

  test('should display KPI cards', async () => {
    await dashboardPage.waitForLoad();
    
    // Verify all 4 KPI cards are visible
    const kpiLabels = [
      'Failed Automations',
      'Webhook Failures',
      'Security/Admin Failures',
      'Active Sessions',
    ];
    
    for (const label of kpiLabels) {
      await expect(dashboardPage.page.locator(`text=${label}`)).toBeVisible();
    }
  });

  test('should display time range selector', async () => {
    await dashboardPage.waitForLoad();
    
    await expect(dashboardPage.page.locator('button:has-text("24h")')).toBeVisible();
    await expect(dashboardPage.page.locator('button:has-text("7d")')).toBeVisible();
    await expect(dashboardPage.page.locator('button:has-text("30d")')).toBeVisible();
  });

  test('should display view mode toggle', async () => {
    await dashboardPage.waitForLoad();
    
    await expect(dashboardPage.page.getByRole('button', { name: 'Operations', exact: true })).toBeVisible();
    await expect(dashboardPage.page.getByRole('button', { name: 'Security', exact: true })).toBeVisible();
    await expect(dashboardPage.page.getByRole('button', { name: 'Delivery', exact: true })).toBeVisible();
  });

  test('should change time range when clicked', async () => {
    await dashboardPage.waitForLoad();
    
    // Click 24h button
    await dashboardPage.selectTimeRange('24h');
    await dashboardPage.page.waitForTimeout(500);
    
    // Click 7d button
    await dashboardPage.selectTimeRange('7d');
    await dashboardPage.page.waitForTimeout(500);
    
    // Click 30d button
    await dashboardPage.selectTimeRange('30d');
    await dashboardPage.page.waitForTimeout(500);
    
    // No errors should occur
    await expect(dashboardPage.sectionHeader).toBeVisible();
  });

  test('should change view mode when clicked', async () => {
    await dashboardPage.waitForLoad();
    
    // Click Operations mode
    await dashboardPage.selectViewMode('Operations');
    await expect(dashboardPage.operationalModulesTable).toBeVisible();
    
    // Click Security mode
    await dashboardPage.selectViewMode('Security');
    await dashboardPage.page.waitForTimeout(500);
    
    // Click Delivery mode
    await dashboardPage.selectViewMode('Delivery');
    await dashboardPage.page.waitForTimeout(500);
    
    // No errors should occur
    await expect(dashboardPage.sectionHeader).toBeVisible();
  });

  test('should display quick actions section', async () => {
    await dashboardPage.waitForLoad();
    await expect(dashboardPage.quickActions).toBeVisible();
  });

  test('should display recent activity table', async () => {
    await dashboardPage.waitForLoad();
    await expect(dashboardPage.recentActivityTable).toBeVisible();
  });

  test('should navigate to settings via quick action', async ({ page }) => {
    await dashboardPage.waitForLoad();
    
    // Click Settings link if visible
    const settingsLink = page.locator('a:has-text("Settings")');
    if (await settingsLink.isVisible()) {
      await settingsLink.click();
      await expect(page).toHaveURL('/settings');
    }
  });

  test('should navigate to admin via quick action', async ({ page }) => {
    await dashboardPage.waitForLoad();
    
    // Click Admin link if visible
    const adminLink = page.locator('a:has-text("Admin")');
    if (await adminLink.isVisible()) {
      await adminLink.click();
      await expect(page).toHaveURL('/admin');
    }
  });

  test('should navigate to RBAC via quick action', async ({ page }) => {
    await dashboardPage.waitForLoad();
    
    // Click RBAC link if visible
    const rbacLink = page.locator('a:has-text("RBAC")');
    if (await rbacLink.isVisible()) {
      await rbacLink.click();
      await expect(page).toHaveURL('/admin/rbac');
    }
  });

  test('should display operational modules in Operations view', async () => {
    await dashboardPage.waitForLoad();
    await dashboardPage.selectViewMode('Operations');
    
    await expect(dashboardPage.operationalModulesTable).toBeVisible();
    
    // Verify table headers
    await expect(dashboardPage.page.locator('th:has-text("Plugin")')).toBeVisible();
    await expect(dashboardPage.page.locator('th:has-text("Description")')).toBeVisible();
    await expect(dashboardPage.page.locator('th:has-text("Route")')).toBeVisible();
  });
});
