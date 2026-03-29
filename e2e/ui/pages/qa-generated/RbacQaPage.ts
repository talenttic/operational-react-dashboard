import { expect, type Locator, type Page } from "@playwright/test";

export class RbacQaPage {
  readonly page: Page;
  readonly workspaceHeading: Locator;
  readonly rolesPermissionsTab: Locator;
  readonly rolesCard: Locator;

  constructor(page: Page) {
    this.page = page;
    this.workspaceHeading = page.getByRole("heading", { name: /rbac workspace/i });
    this.rolesPermissionsTab = page.getByRole("link", { name: /roles & permissions/i });
    this.rolesCard = page.getByRole("heading", { name: /^roles$/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/admin/rbac");
    await expect(this.page).toHaveURL(/\/admin\/rbac/);
  }
}
