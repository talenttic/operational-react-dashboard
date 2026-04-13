import { expect, type Locator, type Page } from "@playwright/test";

export class ObservabilityQaPage {
  readonly page: Page;
  readonly loggingCenterHeading: Locator;
  readonly exportCsvButton: Locator;
  readonly exportJsonButton: Locator;
  readonly exportHistoryHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.loggingCenterHeading = page.getByRole("heading", { name: /logging center/i });
    this.exportCsvButton = page.getByRole("button", { name: /export csv/i });
    this.exportJsonButton = page.getByRole("button", { name: /export json/i });
    this.exportHistoryHeading = page.getByRole("heading", { name: "Export History", exact: true });
  }

  async goto(): Promise<void> {
    await this.page.goto("/logs");
    await expect(this.page).toHaveURL(/\/logs/);
  }
}
