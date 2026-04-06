import { expect, test } from "@playwright/test";
import { DiscoveryPublicPage } from "../../pages/DiscoveryPublicPage";

test.describe("Discovery Public Access", () => {
  test("renders privacy and data protection page", async ({ page }) => {
    const publicPage = new DiscoveryPublicPage(page);

    await publicPage.gotoPrivacy();
    await expect(publicPage.privacyPage).toBeVisible();
    await expect(page.getByText("Privacy & Data Protection")).toBeVisible();
  });

  test("renders dedicated logout page", async ({ page }) => {
    const publicPage = new DiscoveryPublicPage(page);

    await publicPage.gotoLogout("invite-test-token");
    await expect(publicPage.logoutPage).toBeVisible();
    await expect(publicPage.logoutReturn).toBeVisible();
  });
});
