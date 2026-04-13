import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { ApiGatewayManagerPage } from "../../pages/ApiGatewayManagerPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";
const e2eApiPort = process.env.E2E_API_PORT || "4301";
const e2eApiUrl = process.env.E2E_API_URL || `http://localhost:${e2eApiPort}`;

test.describe("Plugins - API Gateway Manager", () => {
  test.describe.configure({ mode: "serial" });

  test("supports overview/settings/info navigation", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const gatewayPage = new ApiGatewayManagerPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await gatewayPage.gotoOverview();
    await gatewayPage.navSettings.click();
    await expect(page).toHaveURL(/\/plugins\/api-gateway-manager\/settings$/);

    await gatewayPage.navInfo.click();
    await expect(page).toHaveURL(/\/plugins\/api-gateway-manager\/info$/);

    await gatewayPage.navOverview.click();
    await expect(page).toHaveURL(/\/plugins\/api-gateway-manager$/);
  });

  test("disables unsupported controls based on provider capabilities", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const gatewayPage = new ApiGatewayManagerPage(page);

    const kongProviderId = "apigw_kong_mock";
    const mockedProviders = {
      data: [
        {
          id: kongProviderId,
          name: "Kong Mock",
          provider: "kong",
          baseUrl: "https://kong.mock.example",
          authType: "none",
          status: "healthy",
          lastTestedAt: "2026-04-05T00:00:00.000Z",
          lastTestMessage: "ok",
          capabilities: {
            provider: "kong",
            maturity: "beta",
            supports: {
              gateways: true,
              apis: true,
              operations: true,
              policies: false,
              publish: false,
              subscriptions: false,
              routeTest: false,
              productPlans: false,
              deployments: false,
            },
          },
        },
      ],
      meta: { capabilityMatrix: [] },
    };
    const mockedApis = {
      data: [
        {
          id: "apigw_api_mock",
          providerProfileId: kongProviderId,
          name: "mock-api",
          path: "/mock",
          version: "v1",
          lifecycle: "draft",
          openapiTitle: "Mock API",
          openapiVersion: "1.0.0",
          createdAt: "2026-04-05T00:00:00.000Z",
          updatedAt: "2026-04-05T00:00:00.000Z",
        },
      ],
      meta: { total: 1, limit: 50, offset: 0, sortBy: "updatedAt", sortDir: "desc" },
    };

    await page.route("**/plugin/api-gateway-manager/providers", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockedProviders),
      });
    });
    await page.route("**/plugin/api-gateway-manager/apis", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockedApis),
      });
    });
    await page.route("**/plugin/api-gateway-manager/apis?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockedApis),
      });
    });
    await page.route("**/plugin/api-gateway-manager/subscriptions", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: [] }),
      });
    });
    await page.route("**/plugin/api-gateway-manager/apis/*/operations", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [] }) });
    });
    await page.route("**/plugin/api-gateway-manager/apis/*/publish-history?**", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [] }) });
    });
    await page.route("**/plugin/api-gateway-manager/apis/*/policies", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [] }) });
    });
    await page.route("**/plugin/api-gateway-manager/apis/*/route-tests?**", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [] }) });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await gatewayPage.gotoOverview();
    await gatewayPage.providerSelect.selectOption(kongProviderId);

    await expect(gatewayPage.unsupportedPublish).toBeVisible();
    await expect(gatewayPage.unsupportedPolicies).toBeVisible();
    await expect(gatewayPage.unsupportedSubscriptions).toBeVisible();
    await expect(gatewayPage.unsupportedRouteTest).toBeVisible();

    await expect(gatewayPage.publishAction).toBeDisabled();
    await expect(gatewayPage.savePolicyAction).toBeDisabled();
    await expect(gatewayPage.createSubscriptionAction).toBeDisabled();
    await expect(gatewayPage.routeTestAction).toBeDisabled();
  });

  test("supports profile management, OpenAPI import, publish, policy update, and route test flows", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Lifecycle write flow is executed once on Chromium to avoid SQLite cross-project lock contention.");
    const loginPage = new LoginPage(page);
    const gatewayPage = new ApiGatewayManagerPage(page);
    const suffix = Date.now();
    const profileName = `apigw-e2e-profile-${suffix}`;
    const apiName = `apigw-e2e-import-api-${suffix}`;
    const apiPath = `/apigw-e2e-${suffix}`;
    const publishNote = `apigw-e2e-publish-${suffix}`;
    const policyName = `apigw-e2e-policy-${suffix}`;

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await gatewayPage.gotoOverview();

    await gatewayPage.profileNameInput.fill(profileName);
    await gatewayPage.profileBaseUrlInput.fill("https://example.azure-api.net");
    await gatewayPage.createProfileAction.click();
    await expect(page.getByText("Provider profile created")).toBeVisible();
    await expect(gatewayPage.profileRow(profileName)).toBeVisible();

    const apiRow = gatewayPage.apiRow(apiName);

    const providersResponse = await page.request.get(`${e2eApiUrl}/plugin/api-gateway-manager/providers`);
    expect(providersResponse.ok()).toBeTruthy();
    const providersJson = (await providersResponse.json()) as {
      data?: Array<{ id: string; name: string }>;
    };
    const provider = (providersJson.data ?? []).find((item) => item.name === profileName);
    expect(provider).toBeTruthy();
    await page.getByTestId(`apigw-profile-test-${provider?.id}`).click();
    await expect(page.getByText("Provider profile test succeeded")).toBeVisible();

    await gatewayPage.providerSelect.selectOption({ label: profileName });
    await gatewayPage.apiNameInput.fill(apiName);
    await gatewayPage.apiPathInput.fill(apiPath);
    await gatewayPage.importOpenApiAction.click();
    await expect(page.getByText("OpenAPI imported")).toBeVisible();
    await expect(apiRow).toBeVisible();
    await apiRow.click();

    await gatewayPage.publishNoteInput.fill(publishNote);
    await gatewayPage.publishAction.click();
    await expect(page.getByText("API published")).toBeVisible();
    await expect(page.getByText(publishNote)).toBeVisible();
    await expect(apiRow).toContainText(/published/i);

    await gatewayPage.policyNameInput.fill(policyName);
    await gatewayPage.savePolicyAction.click();
    await expect(page.getByText("Policy saved")).toBeVisible();
    await expect(page.getByText(policyName)).toBeVisible();

    await gatewayPage.routeTestPathInput.fill(`${apiPath}/test`);
    await gatewayPage.routeTestAction.click();
    await expect(page.getByText("Route test completed")).toBeVisible();
    await expect(page.getByText(new RegExp(`GET\\s+${apiPath}/test`))).toBeVisible();
    await expect(page.getByText("200 • success")).toBeVisible();

    const apisResponse = await page.request.get(`${e2eApiUrl}/plugin/api-gateway-manager/apis`);
    expect(apisResponse.ok()).toBeTruthy();
    const apisJson = (await apisResponse.json()) as {
      data?: Array<{ id: string; name: string; providerProfileId: string }>;
    };
    const createdApi = (apisJson.data ?? []).find(
      (item) => item.name === apiName && item.providerProfileId === provider?.id,
    );
    expect(createdApi).toBeTruthy();

    const expectedActions = [
      "apigw.connection.created",
      "apigw.connection.tested",
      "apigw.api.imported",
      "apigw.api.published",
      "apigw.policy.updated",
      "apigw.route.tested",
    ];

    await expect
      .poll(
        async () => {
          const response = await page.request.get(`${e2eApiUrl}/audit/activity?limit=300&action=apigw.`);
          if (!response.ok()) {
            return [];
          }
          const json = (await response.json()) as {
            data?: Array<{ action: string; payload?: { providerProfileId?: string; apiId?: string } }>;
          };
          return (json.data ?? [])
            .filter(
              (entry) =>
                entry.payload?.providerProfileId === provider?.id &&
                (!entry.payload?.apiId || entry.payload.apiId === createdApi?.id),
            )
            .map((entry) => entry.action);
        },
        { timeout: 15_000, intervals: [300, 700, 1200] },
      )
      .toEqual(expect.arrayContaining(expectedActions));
  });
});
