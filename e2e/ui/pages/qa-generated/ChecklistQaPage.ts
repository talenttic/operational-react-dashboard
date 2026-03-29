import { expect, type Locator, type Page } from "@playwright/test";

export class ChecklistQaPage {
  readonly page: Page;
  readonly qaRunnerHeading: Locator;
  readonly startRunButton: Locator;
  readonly runHistoryHeading: Locator;
  readonly casesHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.qaRunnerHeading = page.getByRole("heading", { name: /qa runner/i });
    this.startRunButton = page.getByTestId("qa-start-run");
    this.runHistoryHeading = page.getByRole("heading", { name: /run history/i });
    this.casesHeading = page.getByRole("heading", { name: /^cases$/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/manual-testing");
    await expect(this.page).toHaveURL(/\/manual-testing/);
  }
}

