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
    this.emailInput = page.getByTestId('login-email');
    this.passwordInput = page.getByTestId('login-password');
    this.submitButton = page.getByTestId('login-submit');
    this.errorMessage = page.getByTestId('login-error');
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
      try {
        await this.emailInput.waitFor({ state: 'visible', timeout: 10000 });
      } catch (error) {
        if (attempt === maxAttempts) {
          throw error;
        }
        await this.goto();
        continue;
      }
      await this.emailInput.fill(email);
      await this.passwordInput.fill(password);
      await this.submitButton.click();

      const outcome = await Promise.race([
        this.page
          .waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 4000 })
          .then(() => 'success' as const)
          .catch(() => null),
        this.errorMessage
          .waitFor({ state: 'visible', timeout: 4000 })
          .then(() => 'error' as const)
          .catch(() => null),
      ]);

      if (outcome === 'success' || outcome === 'error') {
        return;
      }

      if (attempt === maxAttempts) {
        const errorText = (await this.errorMessage.first().textContent().catch(() => null))?.toLowerCase() ?? '';
        throw new Error(
          `Login did not complete after ${attempt} attempt(s): ${errorText || 'no error message'} (url=${this.page.url()})`,
        );
      }

      if (this.page.isClosed()) {
        throw new Error('Login aborted because the page was closed.');
      }

      await this.page.waitForTimeout(500 * attempt);
      await this.goto();
    }
  }

  async submitCredentials(email: string, password: string) {
    if (!this.page.url().includes('/login')) {
      await this.goto();
    }
    await this.emailInput.waitFor({ state: 'visible', timeout: 10000 });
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
