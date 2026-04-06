import { expect, type Locator, type Page } from "@playwright/test";

export class ApiGatewayManagerPage {
  readonly page: Page;
  readonly navOverview: Locator;
  readonly navSettings: Locator;
  readonly navInfo: Locator;
  readonly providerSelect: Locator;
  readonly profileNameInput: Locator;
  readonly profileBaseUrlInput: Locator;
  readonly createProfileAction: Locator;
  readonly createApiAction: Locator;
  readonly importOpenApiAction: Locator;
  readonly apiNameInput: Locator;
  readonly apiPathInput: Locator;
  readonly publishNoteInput: Locator;
  readonly publishAction: Locator;
  readonly policyNameInput: Locator;
  readonly savePolicyAction: Locator;
  readonly routeTestPathInput: Locator;
  readonly createSubscriptionAction: Locator;
  readonly routeTestAction: Locator;
  readonly unsupportedPublish: Locator;
  readonly unsupportedPolicies: Locator;
  readonly unsupportedSubscriptions: Locator;
  readonly unsupportedRouteTest: Locator;

  constructor(page: Page) {
    this.page = page;
    this.navOverview = page.getByTestId("apigw-nav-overview");
    this.navSettings = page.getByTestId("apigw-nav-settings");
    this.navInfo = page.getByTestId("apigw-nav-info");
    this.providerSelect = page.getByTestId("apigw-provider-select");
    this.profileNameInput = page.getByTestId("apigw-profile-name-input");
    this.profileBaseUrlInput = page.getByTestId("apigw-profile-base-url-input");
    this.createProfileAction = page.getByTestId("apigw-action-create-profile");
    this.createApiAction = page.getByTestId("apigw-action-create-api");
    this.importOpenApiAction = page.getByTestId("apigw-action-import-openapi");
    this.apiNameInput = page.getByTestId("apigw-api-name-input");
    this.apiPathInput = page.getByTestId("apigw-api-path-input");
    this.publishNoteInput = page.getByTestId("apigw-publish-note-input");
    this.publishAction = page.getByTestId("apigw-action-publish");
    this.policyNameInput = page.getByTestId("apigw-policy-name-input");
    this.savePolicyAction = page.getByTestId("apigw-action-save-policy");
    this.routeTestPathInput = page.getByTestId("apigw-route-test-path-input");
    this.createSubscriptionAction = page.getByTestId("apigw-action-create-subscription");
    this.routeTestAction = page.getByTestId("apigw-action-route-test");
    this.unsupportedPublish = page.getByTestId("apigw-capability-publish-unsupported");
    this.unsupportedPolicies = page.getByTestId("apigw-capability-policies-unsupported");
    this.unsupportedSubscriptions = page.getByTestId("apigw-capability-subscriptions-unsupported");
    this.unsupportedRouteTest = page.getByTestId("apigw-capability-route-test-unsupported");
  }

  async gotoOverview(): Promise<void> {
    await this.page.goto("/plugins/api-gateway-manager");
    await expect(this.page).toHaveURL(/\/plugins\/api-gateway-manager/);
    await expect(this.navOverview).toBeVisible();
  }

  profileRow(name: string): Locator {
    return this.page.locator("div", { hasText: name }).first();
  }

  apiRow(name: string): Locator {
    return this.page.getByRole("button", { name: new RegExp(name, "i") }).first();
  }
}
