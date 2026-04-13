import { expect, type Locator, type Page } from "@playwright/test";

export class PluginsQaPage {
  readonly page: Page;
  readonly allPluginsHeading: Locator;
  readonly statusActiveFilter: Locator;
  readonly statusInactiveFilter: Locator;
  readonly typeCoreFilter: Locator;
  readonly typeOptionalFilter: Locator;

  constructor(page: Page) {
    this.page = page;
    this.allPluginsHeading = page.getByRole("heading", { name: /all plugins/i });
    this.statusActiveFilter = page.getByRole("button", { name: /^active \(/i });
    this.statusInactiveFilter = page.getByRole("button", { name: /^inactive \(/i });
    this.typeCoreFilter = page.getByRole("button", { name: /^core \(/i });
    this.typeOptionalFilter = page.getByRole("button", { name: /^optional \(/i });
  }

  async gotoSystemPlugins(): Promise<void> {
    await this.page.goto("/system/plugins");
    await expect(this.page).toHaveURL(/\/system\/plugins/);
  }
}
