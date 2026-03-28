import { type Page, type Locator } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly errorMessage: Locator;
  readonly oidcButton: Locator;
  readonly samlButton: Locator;
  readonly loadingIndicator: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.locator('#email');
    this.passwordInput = page.locator('#password');
    this.submitButton = page.locator('button[type="submit"]');
    this.errorMessage = page.locator('[class*="rose"]');
    this.oidcButton = page.locator('button:has-text("OIDC")');
    this.samlButton = page.locator('button:has-text("SAML")');
    this.loadingIndicator = page.locator('text=Signing in...');
  }

  async goto() {
    await this.page.goto('/login');
  }

  async login(email: string, password: string) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }

  async getErrorText() {
    return await this.errorMessage.textContent();
  }

  async isErrorVisible() {
    return await this.errorMessage.isVisible();
  }

  async isLoading() {
    return await this.loadingIndicator.isVisible();
  }

  async waitForLoginComplete() {
    await this.page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 10000 });
  }
}
