import { expect, type Locator, type Page } from "@playwright/test";

export class AuthQaPage {
  readonly page: Page;
  readonly signInHeading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.signInHeading = page.getByRole("heading", { name: /sign in/i });
    this.emailInput = page.getByTestId("login-email");
    this.passwordInput = page.getByTestId("login-password");
    this.signInButton = page.getByTestId("login-submit");
    this.errorBanner = page.getByTestId("login-error");
  }

  async gotoLogin(): Promise<void> {
    await this.page.goto("/login");
    await expect(this.page).toHaveURL(/\/login$/);
  }

  async submitCredentials(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }
}
