import { expect, type Locator, type Page } from "@playwright/test";

export class DeploymentTopologyQaPage {
  readonly page: Page;
  readonly systemHeading: Locator;
  readonly healthTab: Locator;
  readonly pluginHealthDetailHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.systemHeading = page.getByRole("heading", { name: /^system$/i });
    this.healthTab = page.getByRole("link", { name: /^health$/i });
    this.pluginHealthDetailHeading = page.getByRole("heading", { name: /plugin health detail/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/system/health");
    await expect(this.page).toHaveURL(/\/system\/health/);
  }
}

