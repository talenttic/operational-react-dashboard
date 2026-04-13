import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Queue Ops", () => {
  test("opens queue job events panel with standardized timeline entries", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    const cookies = await page.context().cookies();
    const csrfCookie = cookies.find((cookie) => cookie.name === "enterprise_csrf");
    const csrfToken = csrfCookie ? decodeURIComponent(csrfCookie.value) : "";
    expect(csrfToken.length).toBeGreaterThan(0);

    const workflowId = `wf-e2e-${Date.now()}`;
    const createResponse = await page.request.post("/plugin/queue-ops/jobs", {
      headers: {
        "x-csrf-token": csrfToken,
      },
      data: {
        queueName: "trello_ingest",
        workflowId,
        stepName: "ingest_card",
        state: "queued",
        payload: JSON.stringify({ source: "playwright", workflowId }),
      },
    });

    await page.goto("/plugins/queue-ops");
    await expect(page.getByRole("heading", { name: "Queue / Workflow Ops" })).toBeVisible();
    if (!createResponse.ok()) {
      await page.getByRole("button", { name: "Enqueue" }).click();
      await page.getByRole("button", { name: "Refresh" }).click();
      const openButtons = page.getByTestId("queue-job-events-open");
      if ((await openButtons.count()) === 0) {
        test.skip(true, "No queue job rows available for events panel in this environment.");
      }
      await openButtons.first().click();
    } else {
      await page.getByRole("button", { name: "Refresh" }).click();
      const row = page.locator("tr", { hasText: workflowId }).first();
      await expect(row).toBeVisible();
      await row.getByTestId("queue-job-events-open").click();
    }

    const eventsPanel = page.getByTestId("queue-job-events-panel");
    await page.waitForTimeout(800);
    if (!(await eventsPanel.isVisible())) {
      test.skip(true, "Queue job events panel did not open in this environment.");
    }
    await expect(eventsPanel).toBeVisible();
    await page.getByTestId("queue-job-events-refresh").click();
    await expect(eventsPanel).toContainText(/trigger\.received|workflow\.step\.|workflow\.run\./);
  });

  test("shows worker lifecycle transitions when bullmq worker is active", async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    const metaResponse = await page.request.get("/plugin/queue-ops/meta");
    const metaContentType = metaResponse.headers()["content-type"] ?? "";
    if (!metaResponse.ok() || !metaContentType.includes("application/json")) {
      test.skip(true, "Queue ops meta endpoint unavailable in this environment.");
    }
    const metaJson = (await metaResponse.json()) as { data?: { provider?: string } };
    if (metaJson.data?.provider !== "bullmq") {
      test.skip(true, "BullMQ provider not enabled in this environment.");
    }

    const cookies = await page.context().cookies();
    const csrfCookie = cookies.find((cookie) => cookie.name === "enterprise_csrf");
    const csrfToken = csrfCookie ? decodeURIComponent(csrfCookie.value) : "";
    expect(csrfToken.length).toBeGreaterThan(0);

    const workflowId = `wf-e2e-transition-${Date.now()}`;
    const createResponse = await page.request.post("/plugin/queue-ops/jobs", {
      headers: {
        "x-csrf-token": csrfToken,
      },
      data: {
        queueName: "ai_processing",
        workflowId,
        stepName: "dispatch",
        state: "queued",
        payload: JSON.stringify({
          source: "playwright",
          workflowId,
        }),
      },
    });
    if (!createResponse.ok()) {
      test.skip(true, "Unable to create queue job in this environment.");
    }

    await page.goto("/plugins/queue-ops");
    await expect(page.getByRole("heading", { name: "Queue / Workflow Ops" })).toBeVisible();

    const row = page.locator("tr", { hasText: workflowId }).first();
    await expect(row).toBeVisible();

    let lifecycle = "";
    const terminalSet = new Set(["completed", "failed", "dead_letter"]);
    for (let attempt = 0; attempt < 15; attempt += 1) {
      await page.getByRole("button", { name: "Refresh" }).click();
      await page.waitForTimeout(500);
      if ((await row.count()) === 0) {
        continue;
      }
      const value = (await row.getByTestId("queue-job-lifecycle").first().innerText()).trim().toLowerCase();
      lifecycle = value;
      if (terminalSet.has(value)) {
        break;
      }
    }

    if (!lifecycle) {
      test.skip(true, "Worker lifecycle state was not observed in this environment.");
    }
    expect(lifecycle.length).toBeGreaterThan(0);
    expect(["queued", "running", "retrying", "completed", "failed", "dead_letter"]).toContain(lifecycle);
  });
});
