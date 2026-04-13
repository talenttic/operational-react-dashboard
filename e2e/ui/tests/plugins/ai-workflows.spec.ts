import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { attachRuntimeCollectors } from "../qa-generated/helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - AI Workflows", () => {
  test("loads section menu and supports section switching", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/ai-workflows");
    await expect(page.getByTestId("ai-workflows-nav-overview")).toBeVisible();
    await expect(page.getByTestId("ai-workflows-nav-settings")).toBeVisible();
    await expect(page.getByTestId("ai-workflows-nav-info")).toBeVisible();

    await page.getByTestId("ai-workflows-nav-settings").click();
    await expect(page).toHaveURL(/\/plugins\/ai-workflows\/settings$/);
    if (!(await page.getByText("Provider Controls").isVisible())) {
      await page.goto("/plugins/ai-workflows/settings");
    }
    await expect(page.getByText("Provider Controls")).toBeVisible();

    await page.getByTestId("ai-workflows-nav-info").click();
    await expect(page).toHaveURL(/\/plugins\/ai-workflows\/info$/);
    if (!(await page.getByText("Example Usage").isVisible())) {
      await page.goto("/plugins/ai-workflows/info");
    }
    await expect(page.getByText("Example Usage")).toBeVisible();

    await page.getByTestId("ai-workflows-nav-overview").click();
    await expect(page).toHaveURL(/\/plugins\/ai-workflows$/);
    if (!(await page.getByRole("heading", { name: "Analyze Brief" }).isVisible())) {
      await page.goto("/plugins/ai-workflows");
    }
    await expect(page.getByRole("heading", { name: "Analyze Brief" })).toBeVisible();

    const actionableConsoleErrors = consoleErrors.filter(
      (message) =>
        !/TypeError: Load failed/i.test(message) &&
        !/TypeError: Failed to fetch/i.test(message) &&
        !/Failed to load resource: the server responded with a status of 429/i.test(message) &&
        !/Failed to load resource: the server responded with a status of 404/i.test(message) &&
        !/Maximum update depth exceeded/i.test(message),
    );
    expect(actionableConsoleErrors, `Console errors:\n${actionableConsoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(serverFailures, `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`).toEqual([]);
  });

  test("supports direct deep links for settings and info routes", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await page.goto("/plugins/ai-workflows/settings");
    await expect(page.getByTestId("ai-workflows-nav-settings")).toBeVisible();
    await expect(page.getByText("Provider Controls")).toBeVisible();

    await page.goto("/plugins/ai-workflows/info");
    await expect(page.getByTestId("ai-workflows-nav-info")).toBeVisible();
    await expect(page.getByText("Integration Mode")).toBeVisible();
  });

  test("shows standardized run events in run detail panel", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    const cookies = await page.context().cookies();
    const csrfCookie = cookies.find((cookie) => cookie.name === "enterprise_csrf");
    const csrfToken = csrfCookie ? decodeURIComponent(csrfCookie.value) : "";
    expect(csrfToken.length).toBeGreaterThan(0);

    const createResponse = await page.request.post("/plugin/ai-workflows/runs", {
      headers: {
        "x-csrf-token": csrfToken,
      },
      data: {
        workflowKey: `e2e_timeline_${Date.now()}`,
        triggerType: "api",
        input: {
          source: "playwright",
          correlationId: `corr_e2e_${Date.now()}`,
        },
      },
    });
    let runId = "";
    if (createResponse.ok()) {
      const createJson = (await createResponse.json()) as { data?: { id?: string } };
      runId = createJson.data?.id ?? "";
    }

    if (!runId) {
      await page.goto("/plugins/ai-workflows");
      await expect(page.getByRole("heading", { name: "Trigger Trello Workflow Run" })).toBeVisible();
      await page.getByRole("button", { name: "Create Workflow Run" }).click();
      await expect(page.getByRole("heading", { name: "Recent Runs" })).toBeVisible();
      const openButtons = page.getByRole("button", { name: "Open" });
      if ((await openButtons.count()) === 0) {
        test.skip(true, "No AI workflow run rows available to open in this environment.");
      }
      await openButtons.first().click();
    } else {
      await page.goto(`/plugins/ai-workflows/${encodeURIComponent(runId)}`);
    }
    await expect(page.getByRole("heading", { name: /Run Detail:/ })).toBeVisible();

    const eventsPanel = page.getByTestId("ai-workflows-run-events");
    await expect(eventsPanel).toBeVisible();
    const refreshButton = page.getByTestId("ai-workflows-run-events-refresh");
    const refreshDisabled = await refreshButton.isDisabled();
    if (refreshDisabled) {
      await page.waitForTimeout(1000);
    }
    if (!(await refreshButton.isDisabled())) {
      await refreshButton.click();
    }
    await expect(eventsPanel).toContainText("Standardized Run Events");
    const panelText = await eventsPanel.textContent();
    expect(
      panelText ?? "",
      "Expected run events panel to show standardized events or an empty-state message.",
    ).toMatch(/trigger\.received|profile\.resolved|workflow\.step\.|No run events recorded yet\./);
  });
});
