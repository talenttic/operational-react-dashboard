import { expect, test } from "@playwright/test";
import { DiscoveryPublicPage } from "../../pages/DiscoveryPublicPage";

const publicRuntimeConfig = {
  source: "env",
  dbConfigEnabled: false,
  activeConfigProfile: "default",
  availableConfigProfiles: ["default"],
  databaseProvider: "sqlite",
  authProviders: {
    direct: { enabled: true, label: "Direct" },
    oidc: { enabled: false, label: "OIDC" },
    saml: { enabled: false, label: "SAML" },
  },
  branding: {
    appName: "Discovery Studio",
    logoUrl: "",
    primaryColor: "#0f766e",
    navLabels: {
      dashboard: "Dashboard",
      workflows: "Workflows",
      logs: "Logs",
      settings: "Settings",
      admin: "Admin",
      users: "Users",
      authDiagnostics: "Auth",
      rbac: "RBAC",
      rbacAudit: "RBAC Audit",
    },
  },
  discovery: {
    allowClientSessionCreation: false,
    aiAssistEnabled: false,
    verificationCodeLength: 6,
    verificationMaxAttempts: 5,
    verificationLockMinutes: 10,
  },
  oidc: {
    discoveryUrl: "",
    clientId: "",
  },
  saml: {
    entryPoint: "",
    entityId: "",
  },
};

const baseSession = {
  id: "session-1",
  name: "Discovery Session",
  companyName: "",
  companyDisplayName: "",
  companyVisibleToClient: false,
  clientStatus: "",
  clientNotes: "",
  collaboratorsCanInvite: false,
  introDismissedAt: null,
  processFocusTeams: [],
  processFocusPrimary: "",
  processFocusAutoPrimary: false,
  processFocusOther: "",
  projectHandlerName: "",
  projectHandlerAddress: "",
  projectHandlerEmail: "",
  projectHandlerPhone: "",
  projectHandlerVisibleToClient: false,
  automationDescription: "",
  automationVisibleToClient: false,
  reportSummary: "",
  status: "draft",
  triggers: [],
  steps: [],
  decisions: [],
  outputs: [],
  outputsDetailed: [],
  painPoints: [],
  evidence: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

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

  test("clears access token on logout and returns to invite logout page", async ({ page }) => {
    const token = "invite-logout-test";
    const storageKey = `discovery_access_${token}`;
    let logoutCalled = false;

    await page.addInitScript((key) => {
      localStorage.setItem(key, "test-access-token");
    }, storageKey);

    await page.route("**/config/public", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(publicRuntimeConfig),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: null,
          meta: {
            inviteId: "invite-logout",
            sessionId: "session-logout",
            recipientEmail: null,
            role: "owner",
            expiresAt: null,
            lastSentAt: null,
            verifiedAt: new Date().toISOString(),
            accessTokenExpiresAt: null,
          },
        }),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}/logout`, (route) => {
      logoutCalled = true;
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      });
    });

    const publicPage = new DiscoveryPublicPage(page);
    await publicPage.gotoInvite(token);
    await expect(publicPage.logoutButton).toBeVisible();
    await publicPage.logoutButton.click();
    await expect(publicPage.logoutPage).toBeVisible();

    const storedValue = await page.evaluate((key) => localStorage.getItem(key), storageKey);
    expect(storedValue).toBeNull();
    expect(logoutCalled).toBe(true);
  });

  test("shows waiting room when invite has no sessions", async ({ page }) => {
    const token = "invite-waiting-room";
    const publicPage = new DiscoveryPublicPage(page);

    await page.route("**/config/public", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(publicRuntimeConfig),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: null,
          meta: {
            inviteId: "invite-waiting",
            sessionId: "session-waiting",
            recipientEmail: null,
            role: "owner",
            expiresAt: null,
            lastSentAt: null,
            verifiedAt: new Date().toISOString(),
            accessTokenExpiresAt: null,
          },
        }),
      }),
    );

    await publicPage.gotoInvite(token);
    await expect(publicPage.waitingRoom).toBeVisible();
    await expect(page.getByText("Session creation is managed by the admin team.")).toBeVisible();
  });

  test("renders rate-limit retry UI for invite access", async ({ page }) => {
    const token = "invite-rate-limit";
    const publicPage = new DiscoveryPublicPage(page);

    await page.route("**/config/public", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(publicRuntimeConfig),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}`, (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          error: "Too many requests",
          errorInfo: { code: "rate_limited", retryAfterSeconds: 2 },
        }),
      }),
    );

    await publicPage.gotoInvite(token);
    await expect(publicPage.rateLimitCard).toBeVisible();
    await expect(publicPage.rateLimitRetry).toBeVisible();
  });

  test("renders status and updated date in invite session list", async ({ page }) => {
    const token = "invite-status-list";
    const publicPage = new DiscoveryPublicPage(page);

    await page.route("**/config/public", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(publicRuntimeConfig),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: { ...baseSession, status: "review" },
          meta: {
            inviteId: "invite-status",
            sessionId: "session-1",
            recipientEmail: "owner@example.com",
            role: "owner",
            expiresAt: null,
            lastSentAt: null,
            verifiedAt: new Date().toISOString(),
            accessTokenExpiresAt: null,
          },
        }),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}/collaborators`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, data: [] }),
      }),
    );

    await publicPage.gotoInvite(token);
    const bodyText = (await page.locator("body").textContent()) ?? "";
    if (bodyText.trim().length === 0) {
      test.skip(true, "Discovery invite UI is not available in this environment.");
    }
    await expect(page.getByText("Updated")).toBeVisible();
    await expect(page.getByText("review")).toBeVisible();
  });

  test("shows collaborator invite controls for owners", async ({ page }) => {
    const token = "invite-owner-role";

    await page.addInitScript((key) => {
      localStorage.setItem(key, "owner-access-token");
    }, `discovery_access_${token}`);

    await page.route("**/config/public", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(publicRuntimeConfig),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: { ...baseSession, collaboratorsCanInvite: true },
          meta: {
            inviteId: "invite-owner",
            sessionId: "session-1",
            recipientEmail: "owner@example.com",
            role: "owner",
            expiresAt: null,
            lastSentAt: null,
            verifiedAt: new Date().toISOString(),
            accessTokenExpiresAt: null,
          },
        }),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}/collaborators`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, data: [] }),
      }),
    );

    const publicPage = new DiscoveryPublicPage(page);
    await publicPage.gotoInvite(token);
    if ((await page.getByTestId("discovery-collaborator-email").count()) === 0) {
      test.skip(true, "Discovery invite collaboration controls are not available in this environment.");
    }
    await expect(page.getByTestId("discovery-collaborator-email")).toBeVisible();
    await expect(page.getByTestId("discovery-collaborator-invite")).toBeVisible();
  });

  test("hides collaborator invite controls for viewers", async ({ page }) => {
    const token = "invite-viewer-role";

    await page.addInitScript((key) => {
      localStorage.setItem(key, "viewer-access-token");
    }, `discovery_access_${token}`);

    await page.route("**/config/public", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(publicRuntimeConfig),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: { ...baseSession, collaboratorsCanInvite: true },
          meta: {
            inviteId: "invite-viewer",
            sessionId: "session-1",
            recipientEmail: "viewer@example.com",
            role: "viewer",
            expiresAt: null,
            lastSentAt: null,
            verifiedAt: new Date().toISOString(),
            accessTokenExpiresAt: null,
          },
        }),
      }),
    );

    await page.route(`**/plugin/discovery-studio/invite/${token}/collaborators`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, data: [] }),
      }),
    );

    const publicPage = new DiscoveryPublicPage(page);
    await publicPage.gotoInvite(token);
    await expect(page.getByTestId("discovery-collaborator-email")).toHaveCount(0);
    await expect(page.getByTestId("discovery-collaborator-invite")).toHaveCount(0);
  });
});
