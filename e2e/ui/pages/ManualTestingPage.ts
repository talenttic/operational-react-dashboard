import { expect, type Locator, type Page } from '@playwright/test';

export class ManualTestingPage {
  readonly page: Page;
  readonly aiModeButton: Locator;
  readonly promptInput: Locator;
  readonly routeScopeInput: Locator;
  readonly generateTestsButton: Locator;
  readonly loadTestsButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.aiModeButton = page.getByRole('button', { name: 'AI Mode', exact: true });
    this.promptInput = page.getByPlaceholder('Example: Trello -> AI/RAG -> InDesign -> Canto pipeline runs.');
    this.routeScopeInput = page.getByPlaceholder('route scope (comma separated)');
    this.generateTestsButton = page.getByRole('button', { name: 'Generate Tests', exact: true });
    this.loadTestsButton = page.getByRole('button', { name: 'Load Tests', exact: true });
  }

  async goto() {
    await this.page.goto('/ai-testing');
    await expect(this.page).toHaveURL(/\/ai-testing$/);
    await expect(this.page.getByRole('heading', { name: 'QA Runner' })).toBeVisible();
  }

  async switchToAiMode() {
    if (await this.aiModeButton.isVisible().catch(() => false)) {
      await this.aiModeButton.click();
    }
    await expect(this.promptInput).toBeVisible();
  }

  async fillGenerationInput(input: { prompt: string; route: string }) {
    await this.promptInput.fill(input.prompt);
    await this.routeScopeInput.fill(input.route);
  }

  async generateTests() {
    await this.generateTestsButton.click();
  }

  async waitForGenerationCompleted() {
    await expect(this.page.locator('p', { hasText: 'status completed' }).first()).toBeVisible({ timeout: 15000 });
  }

  async loadGeneratedTests() {
    await this.loadTestsButton.click();
  }

  async expectLoadedTestsBanner() {
    await expect(this.page.locator('div', { hasText: 'generated tests at' }).first()).toBeVisible({ timeout: 15000 });
  }
}
