import { expect, test, type Page } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { DiscoveryInviteReliabilityQaPage } from "../../pages/qa-generated/DiscoveryInviteReliabilityQaPage";
import { attachRuntimeCollectors } from "./helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";
const e2eApiPort = process.env.E2E_API_PORT || "4301";
const e2eApiUrl = process.env.E2E_API_URL || `http://localhost:${e2eApiPort}`;
const csrfCookieName = process.env.SESSION_CSRF_COOKIE_NAME || "enterprise_csrf";

async function getCsrfToken(page: Page) {
  const cookies = await page.context().cookies();
  const csrfCookie = cookies.find((cookie) => cookie.name === csrfCookieName);
  if (!csrfCookie?.value) {
    throw new Error(`Missing CSRF cookie ${csrfCookieName}`);
  }
  return decodeURIComponent(csrfCookie.value);
}

async function createDiscoverySession(page: Page, { id, name }: { id: string; name: string }) {
  const csrfToken = await getCsrfToken(page);
  const payload = {
    id,
    name,
    status: "draft",
    steps: [],
  };
  const maxAttempts = 4;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await page.request.put(`${e2eApiUrl}/plugin/discovery-studio/sessions/${id}`, {
      headers: {
        "x-csrf-token": csrfToken,
      },
      data: payload,
    });

    if (response.ok()) {
      return true;
    }

    if (response.status() === 404 || response.status() === 403) {
      return false;
    }

    const body = await response.text();
    const isLocked =
      response.status() === 500 && body.toLowerCase().includes("database is locked");
    if (!isLocked || attempt === maxAttempts) {
      throw new Error(
        `Failed to create discovery session ${id}. Status ${response.status()}: ${body.slice(0, 400)}`,
      );
    }

    await page.waitForTimeout(250 * attempt);
  }
  return false;
}

async function openSessionForEdit(page: Page, discoveryPage: DiscoveryInviteReliabilityQaPage) {
  const backButton = page.getByRole("button", { name: "Back" });
  if (await backButton.isVisible()) {
    await backButton.click();
    await expect(page.getByText("Discovery Sessions")).toBeVisible();
  }

  const newSessionButton = page.getByRole("button", { name: "New Session" });
  const createFirstButton = page.getByRole("button", { name: "Create your first session" });
  if (await newSessionButton.isVisible()) {
    await newSessionButton.click();
    await expect(discoveryPage.sessionNameInput).toBeVisible({ timeout: 10000 });
    return;
  }
  if (await createFirstButton.isVisible()) {
    await createFirstButton.click();
    await expect(discoveryPage.sessionNameInput).toBeVisible({ timeout: 10000 });
    return;
  }

  const resumeLastButton = page.getByRole("button", { name: "Resume Last Session" });
  const editButton = page.getByRole("button", { name: "Edit" }).first();
  const resumeButton = page.getByRole("button", { name: "Resume" }).first();

  if (await resumeLastButton.isVisible()) {
    await resumeLastButton.click();
  } else if (await editButton.isVisible()) {
    await editButton.click();
  } else if (await resumeButton.isVisible()) {
    await resumeButton.click();
  } else {
    throw new Error("No session entry point found to open the discovery session.");
  }

  try {
    await expect(discoveryPage.sessionNameInput).toBeVisible({ timeout: 4000 });
    return;
  } catch {
    // Continue to fallback flow.
  }

  const detailEditButton = page.getByTestId("discovery-session-edit");
  if (await detailEditButton.isVisible()) {
    await detailEditButton.click();
  }

  await expect(discoveryPage.sessionNameInput).toBeVisible({ timeout: 10000 });
}

async function openSessionForDetail(page: Page) {
  const viewButton = page.getByTestId("discovery-session-view").first();
  if (await viewButton.isVisible()) {
    await viewButton.click();
    await expect(page.getByTestId("discovery-session-generate-link")).toBeVisible();
    return;
  }

  const resumeLastButton = page.getByRole("button", { name: "Resume Last Session" });
  if (await resumeLastButton.isVisible()) {
    await resumeLastButton.click();
    await expect(page.getByTestId("discovery-session-edit")).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByTestId("discovery-session-view")).toBeVisible();
    await page.getByTestId("discovery-session-view").first().click();
    await expect(page.getByTestId("discovery-session-generate-link")).toBeVisible();
  }
}

test.describe("QA Generated Scaffold - Discovery Invite Reliability", () => {
  test.describe.configure({ mode: "serial" });
  test("covers discovery invite admin toggle visibility", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const discoveryPage = new DiscoveryInviteReliabilityQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await discoveryPage.gotoSettings();
    await expect(discoveryPage.allowClientSessionToggle).toBeVisible();

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });

  test("covers discovery workbench automation fields", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const discoveryPage = new DiscoveryInviteReliabilityQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    const sessionToken = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const sessionId = `e2e-ui-automation-${sessionToken}`;
    const sessionName = `E2E Automation Workbench ${sessionToken}`;
    const created = await createDiscoverySession(page, { id: sessionId, name: sessionName });
    if (!created) {
      test.skip(true, "Discovery studio API is not available in this environment.");
    }

    await discoveryPage.gotoDiscoveryStudio();
    await page.waitForResponse((resp) =>
      resp.url().includes("/plugin/discovery-studio/sessions") && resp.ok(),
    );
    await expect(page.getByText("Discovery Sessions")).toBeVisible();
    await openSessionForEdit(page, discoveryPage);
    await discoveryPage.sessionNameInput.fill(sessionName);

    if (!(await discoveryPage.addStepButton.isVisible())) {
      test.skip(true, "Discovery workbench automation controls are not available in this environment.");
    }
    await expect(discoveryPage.addStepButton).toBeVisible();
    await discoveryPage.addStepButton.click();

    const automationType = page.locator('[data-testid^="discovery-step-automation-type-"]').first();
    const automationTool = page.locator('[data-testid^="discovery-step-automation-tool-"]').first();
    const automationCategory = page.locator('[data-testid^="discovery-step-automation-tool-category-"]').first();
    const automationLink = page.locator('[data-testid^="discovery-step-automation-tool-link-"]').first();
    const automationNotes = page.locator('[data-testid^="discovery-step-automation-notes-"]').first();
    const stepCommentInput = page.locator('[data-testid^="discovery-step-comment-input-"]').first();
    const sessionCommentInput = page.getByTestId("discovery-session-comment-input");

    await expect(automationType).toBeVisible();
    await automationType.selectOption("partial");
    await automationTool.fill("n8n");
    await automationCategory.fill("iPaaS");
    await automationLink.fill("https://example.com/tool");
    await automationNotes.fill("Route intake to the right team with enrichment.");
    await expect(stepCommentInput).toBeVisible();
    await expect(sessionCommentInput).toBeVisible();

    await expect(discoveryPage.saveSessionButton).toBeVisible();
    await discoveryPage.saveSessionButton.click();

    await expect(discoveryPage.editSessionButton).toBeVisible();
    await discoveryPage.editSessionButton.click();

    if (!(await automationType.isVisible())) {
      await page.getByRole("button", { name: "Edit" }).first().click();
    }

    await expect(automationType).toHaveValue("partial");
    await expect(automationTool).toHaveValue("n8n");
    await expect(automationCategory).toHaveValue("iPaaS");
    await expect(automationLink).toHaveValue("https://example.com/tool");
    await expect(automationNotes).toHaveValue("Route intake to the right team with enrichment.");

    const aiDisabled = await discoveryPage.aiDisabledNotice.isVisible();
    if (aiDisabled) {
      await expect(discoveryPage.aiDisabledNotice).toBeVisible();
    } else {
      await expect(discoveryPage.aiSummaryGenerateButton).toBeVisible();
    }

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });

  test("covers threaded comments and filter panel", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const discoveryPage = new DiscoveryInviteReliabilityQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    const sessionToken = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const sessionId = `e2e-ui-comments-${sessionToken}`;
    const sessionName = `E2E Comments Panel ${sessionToken}`;
    const created = await createDiscoverySession(page, { id: sessionId, name: sessionName });
    if (!created) {
      test.skip(true, "Discovery studio API is not available in this environment.");
    }

    await discoveryPage.gotoDiscoveryStudio();
    await page.waitForResponse((resp) =>
      resp.url().includes("/plugin/discovery-studio/sessions") && resp.ok(),
    );
    await expect(page.getByText("Discovery Sessions")).toBeVisible();
    await openSessionForEdit(page, discoveryPage);
    await discoveryPage.sessionNameInput.fill(sessionName);
    await discoveryPage.addStepButton.click();

    const stepCommentInput = page.locator('[data-testid^="discovery-step-comment-input-"]').first();
    await stepCommentInput.fill("Step comment note");
    await stepCommentInput.press("Control+Enter");

    await discoveryPage.sessionCommentInput.fill("Session comment note");
    await discoveryPage.sessionCommentInput.press("Control+Enter");

    await expect(discoveryPage.commentsPanel).toBeVisible();
    await expect(discoveryPage.commentsFilter).toBeVisible();
    await discoveryPage.commentsFilter.selectOption("step");
    await expect(page.getByText("Step comment note")).toBeVisible();
    await discoveryPage.commentsFilter.selectOption("session");
    await expect(page.getByText("Session comment note")).toBeVisible();

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });

  test("admin can generate a verification code without email", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const discoveryPage = new DiscoveryInviteReliabilityQaPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    const sessionToken = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const sessionId = `e2e-ui-admin-code-${sessionToken}`;
    const sessionName = `E2E Admin Code ${sessionToken}`;
    const created = await createDiscoverySession(page, { id: sessionId, name: sessionName });
    if (!created) {
      test.skip(true, "Discovery studio API is not available in this environment.");
    }

    await discoveryPage.gotoDiscoveryStudio();
    await page.waitForResponse((resp) =>
      resp.url().includes("/plugin/discovery-studio/sessions") && resp.ok(),
    );
    await expect(page.getByText("Discovery Sessions")).toBeVisible();

    await openSessionForDetail(page);

    const generateLink = page.getByTestId("discovery-session-generate-link");
    await expect(generateLink).toBeVisible();
    await generateLink.click();

    const verificationPanel = page.getByTestId("discovery-admin-verification-code");
    await expect(verificationPanel).toBeVisible();

    const generateCode = page.getByTestId("discovery-admin-code-generate");
    await generateCode.click();
    await expect(page.getByTestId("discovery-admin-code")).toBeVisible();

    expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });
});
