import { expect, type Locator, type Page } from "@playwright/test";

export class DiscoveryPublicPage {
  readonly page: Page;
  readonly privacyLink: Locator;
  readonly logoutButton: Locator;
  readonly privacyPage: Locator;
  readonly logoutPage: Locator;
  readonly logoutReturn: Locator;

  constructor(page: Page) {
    this.page = page;
    this.privacyLink = page.getByTestId("discovery-privacy-link");
    this.logoutButton = page.getByTestId("discovery-logout-button");
    this.privacyPage = page.getByTestId("discovery-privacy-page");
    this.logoutPage = page.getByTestId("discovery-logout-page");
    this.logoutReturn = page.getByTestId("discovery-logout-return");
  }

  async gotoPrivacy(): Promise<void> {
    await this.page.goto("/discovery/privacy");
    await expect(this.page).toHaveURL(/\/discovery\/privacy/);
  }

  async gotoLogout(token: string): Promise<void> {
    await this.page.goto(`/discovery/invite/${token}/logout`);
    await expect(this.page).toHaveURL(new RegExp(`/discovery/invite/${token}/logout`));
  }
}
