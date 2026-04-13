import { expect, type Locator, type Page } from '@playwright/test';

export class ManualExecutionPage {
  readonly page: Page;
  readonly suiteSelect: Locator;
  readonly startRunButton: Locator;
  readonly finalizeRunButton: Locator;
  readonly testerNameInput: Locator;
  readonly markDoneButton: Locator;
  readonly notesInput: Locator;
  readonly saveNotesButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.suiteSelect = page.getByLabel('Suite');
    this.startRunButton = page.getByTestId('qa-start-run');
    this.finalizeRunButton = page.getByTestId('qa-finalize-run');
    this.testerNameInput = page.getByTestId('qa-tester-name');
    this.markDoneButton = page.getByTestId('qa-mark-done');
    this.notesInput = page.getByTestId('qa-case-notes');
    this.saveNotesButton = page.getByTestId('qa-save-notes');
  }

  async goto() {
    await this.page.goto('/manual-testing');
    await expect(this.page).toHaveURL(/\/manual-testing$/);
    await expect(this.page.getByRole('heading', { name: 'QA Runner' })).toBeVisible();
  }

  async startRun() {
    await expect(this.startRunButton).toBeEnabled();
    await this.startRunButton.click();
    await expect(this.finalizeRunButton).toBeVisible();
  }

  async hasAvailableSuite() {
    await expect(this.suiteSelect).toBeVisible();
    const options = this.suiteSelect.locator('option');
    return (await options.count()) > 0;
  }

  async selectFirstSuite() {
    await expect(this.suiteSelect).toBeVisible();
    const options = this.suiteSelect.locator('option');
    const optionCount = await options.count();
    if (optionCount === 0) {
      return false;
    }
    const firstValue = await options.first().getAttribute('value');
    if (!firstValue) {
      return false;
    }
    await this.suiteSelect.selectOption(firstValue);
    await expect(this.startRunButton).toBeEnabled();
    return true;
  }

  async selectFirstCase() {
    const caseButtons = this.page.locator('[data-testid^="qa-case-"]');
    await expect(caseButtons.first()).toBeVisible();
    await caseButtons.first().click();
    await expect(this.notesInput).toBeVisible();
    await expect(this.saveNotesButton).toBeEnabled();
  }

  async toggleFirstStep() {
    const uncheckedStep = this.page.locator('[data-testid^="qa-step-"]:not(:checked)');
    if (await uncheckedStep.count()) {
      await uncheckedStep.first().check();
      return;
    }
    await expect(this.page.locator('[data-testid^="qa-step-"]').first()).toBeVisible();
  }

  async writeNotes(notes: string) {
    await this.notesInput.fill(notes);
    await expect(this.saveNotesButton).toBeEnabled();
    await this.saveNotesButton.click();
  }

  async markDone(testerName: string) {
    await this.testerNameInput.fill(testerName);
    await expect(this.markDoneButton).toBeEnabled();
    await this.markDoneButton.click();
    await expect(this.page.getByTestId('qa-tester-summary')).toBeVisible();
  }

  async finalizeRun() {
    await this.finalizeRunButton.click();
    await expect(this.page.locator('text=Run').first()).toBeVisible();
  }
}
