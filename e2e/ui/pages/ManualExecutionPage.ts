import { expect, type Locator, type Page } from '@playwright/test';

export class ManualExecutionPage {
  readonly page: Page;
  readonly startRunButton: Locator;
  readonly finalizeRunButton: Locator;
  readonly testerNameInput: Locator;
  readonly markDoneButton: Locator;
  readonly notesInput: Locator;
  readonly saveNotesButton: Locator;

  constructor(page: Page) {
    this.page = page;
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
    await this.startRunButton.click();
    await expect(this.page.getByRole('heading', { name: 'Cases' })).toBeVisible();
  }

  async selectFirstCase() {
    const caseButtons = this.page.locator('[data-testid^="qa-case-"]');
    await caseButtons.first().click();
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
    await this.saveNotesButton.click();
  }

  async markDone(testerName: string) {
    await this.testerNameInput.fill(testerName);
    await this.markDoneButton.click();
    await expect(this.page.locator('text=Tester:').first()).toBeVisible();
  }

  async finalizeRun() {
    await this.finalizeRunButton.click();
    await expect(this.page.locator('text=Run').first()).toBeVisible();
  }
}
