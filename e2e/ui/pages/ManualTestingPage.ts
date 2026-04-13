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
    this.generateTestsButton = page.getByRole('button', { name: /Generate Tests|Run Tests \(Prepare \+ Execute\)|2\) Run Tests \(Prepare \+ Execute\)|Run tests with AI/ });
    this.loadTestsButton = page.getByRole('button', { name: /Load Tests|Load Existing Suite|1\) Load Existing Suite|Step 1: Load existing Playwright suite/ });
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
    await this.generateTestsButton.waitFor({ state: "visible", timeout: 10000 });
    const loadExistingSuiteButton = this.page.getByRole('button', {
      name: /Load Existing Suite|Step 1: Load existing Playwright suite|1\) Load Existing Suite/,
    });
    if (await loadExistingSuiteButton.isVisible().catch(() => false)) {
      if (!(await loadExistingSuiteButton.isDisabled().catch(() => true))) {
        await loadExistingSuiteButton.click();
      }
    }
    await expect(this.generateTestsButton).toBeEnabled({ timeout: 15000 });
    await this.generateTestsButton.click();
  }

  async waitForGenerationCompleted() {
    await expect(this.page.locator('p', { hasText: 'status completed' }).first()).toBeVisible({ timeout: 15000 });
  }

  async loadGeneratedTests() {
    await this.loadTestsButton.click();
  }

  async expectLoadedTestsBanner() {
    await expect(this.page.locator('div', { hasText: /generated tests at|Loaded tests:/i }).first()).toBeVisible({ timeout: 15000 });
  }
}
