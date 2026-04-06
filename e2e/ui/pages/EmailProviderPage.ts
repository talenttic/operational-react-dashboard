import { expect, type Locator, type Page } from "@playwright/test";

export class EmailProviderPage {
  readonly page: Page;
  readonly hostInput: Locator;
  readonly portInput: Locator;
  readonly secureSelect: Locator;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly fromEmailInput: Locator;
  readonly fromNameInput: Locator;
  readonly replyToInput: Locator;
  readonly saveButton: Locator;
  readonly testToInput: Locator;
  readonly testSubjectInput: Locator;
  readonly testBodyInput: Locator;
  readonly testSendButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.hostInput = page.getByTestId("email-host");
    this.portInput = page.getByTestId("email-port");
    this.secureSelect = page.getByTestId("email-secure");
    this.usernameInput = page.getByTestId("email-username");
    this.passwordInput = page.getByTestId("email-password");
    this.fromEmailInput = page.getByTestId("email-from-email");
    this.fromNameInput = page.getByTestId("email-from-name");
    this.replyToInput = page.getByTestId("email-reply-to");
    this.saveButton = page.getByTestId("email-save");
    this.testToInput = page.getByTestId("email-test-to");
    this.testSubjectInput = page.getByTestId("email-test-subject");
    this.testBodyInput = page.getByTestId("email-test-body");
    this.testSendButton = page.getByTestId("email-test-send");
  }

  async goto(): Promise<void> {
    await this.page.goto("/plugins/email");
    await expect(this.page).toHaveURL(/\/plugins\/email/);
  }
}
