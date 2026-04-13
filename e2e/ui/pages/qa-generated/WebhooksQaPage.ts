import { expect, type Locator, type Page } from "@playwright/test";

export class WebhooksQaPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly overviewTab: Locator;
  readonly settingsTab: Locator;
  readonly infoTab: Locator;
  readonly endpointsHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("main").getByRole("heading", { name: "Webhooks", exact: true });
    this.overviewTab = page.getByRole("button", { name: /overview/i });
    this.settingsTab = page.getByRole("button", { name: /settings/i });
    this.infoTab = page.getByRole("button", { name: /info/i });
    this.endpointsHeading = page.getByRole("heading", { name: /endpoints/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/plugins/webhooks");
    await expect(this.page).toHaveURL(/\/plugins\/webhooks/);
  }
}
