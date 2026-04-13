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
  readonly deleteConfirmButton: Locator;
  readonly deleteCancelButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.sectionHeader = page.getByRole('main').getByRole('heading', { name: 'Webhooks', exact: true });
    this.createEndpointButton = page.getByTestId('webhooks-create');
    this.nameInput = page.getByTestId('webhooks-name');
    this.urlInput = page.getByTestId('webhooks-url');
    this.providerSelect = page.getByTestId('webhooks-provider');
    this.eventFiltersInput = page.getByTestId('webhooks-event-filters');
    this.secretInput = page.getByTestId('webhooks-secret');
    this.maxAttemptsInput = page.getByTestId('webhooks-max-attempts');
    this.endpointsTable = page.getByTestId('webhooks-endpoints-table');
    this.deliveriesTable = page.getByTestId('webhooks-deliveries-table');
    this.overviewButton = page.getByTestId('webhooks-nav-overview');
    this.settingsButton = page.getByTestId('webhooks-nav-settings');
    this.infoButton = page.getByTestId('webhooks-nav-info');
    this.deleteConfirmButton = page.getByTestId('webhooks-delete-confirm');
    this.deleteCancelButton = page.getByTestId('webhooks-delete-cancel');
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
    await this.deleteConfirmButton.click();
  }

  async cancelDelete() {
    await this.deleteCancelButton.click();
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
