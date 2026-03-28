import { type Page, type Locator } from '@playwright/test';

export class DashboardPage {
  readonly page: Page;
  readonly sectionHeader: Locator;
  readonly timeRangeButtons: Locator;
  readonly viewModeButtons: Locator;
  readonly kpiCards: Locator;
  readonly attentionQueue: Locator;
  readonly quickActions: Locator;
  readonly recentActivityTable: Locator;
  readonly operationalModulesTable: Locator;

  constructor(page: Page) {
    this.page = page;
    this.sectionHeader = page.locator('h1:has-text("Operations Home")');
    this.timeRangeButtons = page.locator('button:has-text("24h"), button:has-text("7d"), button:has-text("30d")');
    this.viewModeButtons = page.locator(
      'button:has-text("Operations"), button:has-text("Security"), button:has-text("Delivery")',
    );
    this.kpiCards = page.locator('[class*="inf-card"]');
    this.attentionQueue = page.locator('h2:has-text("Attention Queue"), h2:has-text("Security Queue"), h2:has-text("Delivery Queue")');
    this.quickActions = page.locator('h2:has-text("Quick Actions")');
    this.recentActivityTable = page.locator('h2:has-text("Recent Activity")');
    this.operationalModulesTable = page.locator('h2:has-text("Operational Modules")');
  }

  async goto() {
    await this.page.goto('/');
  }

  async waitForLoad() {
    await this.sectionHeader.waitFor({ state: 'visible', timeout: 10000 });
  }

  async selectTimeRange(range: '24h' | '7d' | '30d') {
    await this.page.locator(`button:has-text("${range}")`).click();
  }

  async selectViewMode(mode: 'Operations' | 'Security' | 'Delivery') {
    await this.page.getByRole('button', { name: mode, exact: true }).click();
  }

  async getKpiCardValue(label: string) {
    const card = this.page.locator(`text=${label}`).locator('..').locator('[class*="text-3xl"]');
    return await card.textContent();
  }

  async clickQuickAction(label: string) {
    await this.page.locator(`a:has-text("${label}")`).click();
  }

  async isAttentionQueueVisible() {
    return await this.attentionQueue.isVisible();
  }

  async isRecentActivityVisible() {
    return await this.recentActivityTable.isVisible();
  }

  async isOperationalModulesVisible() {
    return await this.operationalModulesTable.isVisible();
  }
}
