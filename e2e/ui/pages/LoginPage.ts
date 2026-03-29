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
    if (!this.page.url().includes('/login')) {
      await this.goto();
    }

    const maxAttempts = 4;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      await this.emailInput.waitFor({ state: 'visible', timeout: 10000 });
      await this.emailInput.fill(email);
      await this.passwordInput.fill(password);
      await this.submitButton.click();

      try {
        await this.page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 4000 });
        return;
      } catch {
        const errorText = (await this.errorMessage.first().textContent().catch(() => null))?.toLowerCase() ?? '';
        const invalidCredentials =
          errorText.includes('invalid') || errorText.includes('credential') || errorText.includes('unauthorized');
        const rateLimited =
          errorText.includes('too many') || errorText.includes('rate limit') || errorText.includes('try again');
        if (invalidCredentials) {
          throw new Error(`Login failed due to invalid credentials: ${errorText}`);
        }
        if (attempt === maxAttempts) {
          throw new Error(
            `Login failed after ${attempt} attempt(s): ${errorText || 'unknown error'} (url=${this.page.url()})`,
          );
        }
        const waitMs = rateLimited ? 2000 * attempt : 1000 * attempt;
        await this.page.waitForTimeout(waitMs);
        await this.goto();
      }
    }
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
