import { type Page, type Locator } from '@playwright/test';

export class WebhooksPage {
  readonly page: Page;
  readonly sectionHeader: Locator;
  readonly createEndpointButton: Locator;
  readonly nameInput: Locator;
  readonly urlInput: Locator;
  readonly providerSelect: Locator;
  readonly eventFiltersInput: Locator;
  readonly secretInput: Locator;
  readonly maxAttemptsInput: Locator;
  readonly endpointsTable: Locator;
  readonly deliveriesTable: Locator;
  readonly overviewButton: Locator;
  readonly settingsButton: Locator;
  readonly infoButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.sectionHeader = page.locator('h1');
    this.createEndpointButton = page.getByRole('button', { name: /Create Endpoint/i });
    this.nameInput = page.locator('input[type="text"]').first();
    this.urlInput = page.locator('input[type="url"]');
    this.providerSelect = page.locator('select');
    this.eventFiltersInput = page.locator('input[type="text"]').nth(1);
    this.secretInput = page.locator('input[type="password"]');
    this.maxAttemptsInput = page.locator('input[type="number"]');
    this.endpointsTable = page.locator('table').first();
    this.deliveriesTable = page.locator('table').nth(1);
    this.overviewButton = page.getByRole('button', { name: /Overview/i });
    this.settingsButton = page.getByRole('button', { name: /Settings/i });
    this.infoButton = page.getByRole('button', { name: /App Info/i });
  }

  async goto() {
    await this.page.goto('/plugins/webhooks');
  }

  async waitForLoad() {
    await this.sectionHeader.waitFor({ state: 'visible' });
  }

  async createEndpoint(name: string, url: string, options?: { provider?: string; eventFilters?: string; secret?: string; maxAttempts?: number }) {
    await this.nameInput.fill(name);
    await this.urlInput.fill(url);
    
    if (options?.provider) {
      await this.providerSelect.selectOption(options.provider);
    }
    
    if (options?.eventFilters) {
      await this.eventFiltersInput.fill(options.eventFilters);
    }
    
    if (options?.secret) {
      await this.secretInput.fill(options.secret);
    }
    
    if (options?.maxAttempts) {
      await this.maxAttemptsInput.fill(String(options.maxAttempts));
    }
    
    await this.createEndpointButton.click();
  }

  async clickTestButton(endpointName: string) {
    const row = this.endpointsTable.locator('tr', { hasText: endpointName });
    await row.getByRole('button', { name: /Test/i }).click();
  }

  async clickToggleButton(endpointName: string) {
    const row = this.endpointsTable.locator('tr', { hasText: endpointName });
    await row.getByRole('button', { name: /Enable|Disable/i }).click();
  }

  async clickDeleteButton(endpointName: string) {
    const row = this.endpointsTable.locator('tr', { hasText: endpointName });
    await row.getByRole('button', { name: /Delete/i }).click();
  }

  async confirmDelete() {
    await this.page.getByRole('button', { name: /^Delete$/i }).click();
  }

  async cancelDelete() {
    await this.page.getByRole('button', { name: /Cancel/i }).click();
  }

  async selectOverviewSection() {
    await this.overviewButton.click();
  }

  async selectSettingsSection() {
    await this.settingsButton.click();
  }

  async selectInfoSection() {
    await this.infoButton.click();
  }
}