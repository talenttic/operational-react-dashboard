import { expect, type Locator, type Page } from "@playwright/test";

export class DatabaseMigrationsQaPage {
  readonly page: Page;
  readonly systemHeading: Locator;
  readonly configTab: Locator;
  readonly runtimeConfigHeading: Locator;
  readonly systemControlsHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.systemHeading = page.getByRole("heading", { name: /^system$/i });
    this.configTab = page.getByRole("link", { name: /^config$/i });
    this.runtimeConfigHeading = page.getByRole("heading", { name: /runtime config/i });
    this.systemControlsHeading = page.getByRole("heading", { name: /system controls/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/system/config");
    await expect(this.page).toHaveURL(/\/system\/config/);
  }
}

