import { expect, type Locator, type Page } from "@playwright/test";

export class UserManagementPage {
  readonly page: Page;
  readonly refreshUsers: Locator;
  readonly searchInput: Locator;
  readonly createEmail: Locator;
  readonly createName: Locator;
  readonly createRole: Locator;
  readonly createPassword: Locator;
  readonly createSubmit: Locator;
  readonly editName: Locator;
  readonly editRole: Locator;
  readonly editPassword: Locator;
  readonly editSubmit: Locator;
  readonly passwordLinkButton: Locator;
  readonly passwordLinkSend: Locator;
  readonly passwordLinkInput: Locator;
  readonly passwordLinkCopy: Locator;
  readonly deleteAction: Locator;
  readonly deleteConfirm: Locator;
  readonly deleteCancel: Locator;

  constructor(page: Page) {
    this.page = page;
    this.refreshUsers = page.getByTestId("users-refresh");
    this.searchInput = page.getByTestId("users-search");
    this.createEmail = page.getByTestId("users-create-email");
    this.createName = page.getByTestId("users-create-name");
    this.createRole = page.getByTestId("users-create-role");
    this.createPassword = page.getByTestId("users-create-password");
    this.createSubmit = page.getByTestId("users-create-submit");
    this.editName = page.getByTestId("users-edit-name");
    this.editRole = page.getByTestId("users-edit-role");
    this.editPassword = page.getByTestId("users-edit-password");
    this.editSubmit = page.getByTestId("users-edit-submit");
    this.passwordLinkButton = page.getByTestId("users-password-link");
    this.passwordLinkSend = page.getByTestId("users-password-link-send");
    this.passwordLinkInput = page.getByTestId("users-password-link-input");
    this.passwordLinkCopy = page.getByTestId("users-password-link-copy");
    this.deleteAction = page.getByTestId("users-delete");
    this.deleteConfirm = page.getByTestId("users-delete-confirm");
    this.deleteCancel = page.getByTestId("users-delete-cancel");
  }

  async goto(): Promise<void> {
    await this.page.goto("/admin/users");
    await expect(this.page).toHaveURL(/\/admin\/users/);
    await expect(this.refreshUsers).toBeVisible();
  }

  userRow(email: string): Locator {
    return this.page.locator("tr", { hasText: email }).first();
  }

  async selectUser(email: string): Promise<void> {
    const row = this.userRow(email);
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: /select/i }).click();
  }
}
