import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { CampaignPipelinesPage } from "../../pages/campaign/CampaignPipelinesPage";
import { attachRuntimeCollectors } from "../qa-generated/helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

test.describe("Plugins - Campaign Pipelines", () => {
  test("loads overview and section navigation", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await campaignPage.gotoOverview();
    await expect(campaignPage.overviewNav).toBeVisible();
    await expect(campaignPage.settingsNav).toBeVisible();
    await expect(campaignPage.infoNav).toBeVisible();

    const actionableConsoleErrors = consoleErrors.filter(
      (message) =>
        !/TypeError: Load failed/i.test(message) &&
        !/TypeError: Failed to fetch/i.test(message) &&
        !/Failed to load resource: net::ERR_NETWORK_CHANGED/i.test(message) &&
        !/Failed to load resource: the server responded with a status of 429/i.test(message),
    );
    expect(actionableConsoleErrors, `Console errors:\n${actionableConsoleErrors.join("\n")}`).toEqual([]);
    const serverFailures = apiFailures.filter((item) => item.status >= 500);
    expect(
      serverFailures,
      `Server API failures:\n${serverFailures.map((x) => `${x.status} ${x.url}`).join("\n")}`,
    ).toEqual([]);
  });

  test("supports deep links for settings and info", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await campaignPage.gotoSettings();
    await expect(campaignPage.settingsNav).toBeVisible();

    await campaignPage.gotoInfo();
    await expect(campaignPage.infoNav).toBeVisible();
  });

  test("runs Stage A-F smoke flow including Stage B concept approve", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await campaignPage.gotoOverview();

    await campaignPage.validateBrief.click();
    await expect(campaignPage.validationResult).toBeVisible();
    await expect(campaignPage.validationResult).toContainText('"status": "validated"');

    await campaignPage.conceptGenerate.click();
    await expect(page.getByTestId("campaign-concept-generate-result")).toBeVisible();
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await campaignPage.conceptLoad.click();
      const detail = page.getByTestId("campaign-concept-detail-result");
      if (await detail.isVisible()) {
        break;
      }
      await page.waitForTimeout(300);
    }
    await expect(page.getByTestId("campaign-concept-detail-result")).toBeVisible();
    await campaignPage.conceptApprove.click();
    await expect(campaignPage.conceptResult).toBeVisible();
    await expect(campaignPage.conceptResult).toContainText('"status": "approved"');

    await campaignPage.signalEvaluate.click();
    await expect(page.getByTestId("campaign-signal-result")).toBeVisible();

    await campaignPage.productionDispatch.click();
    await expect(page.getByTestId("campaign-production-dispatch-result")).toBeVisible();
    await campaignPage.productionExecute.click();
    await expect(page.getByTestId("campaign-production-job-result")).toBeVisible();
    await expect(page.getByTestId("campaign-production-job-result")).toContainText('"status": "succeeded"');

    await campaignPage.qaCreate.click();
    await expect(page.getByTestId("campaign-qa-review-result")).toBeVisible();
    await campaignPage.qaApprove.click();
    await expect(page.getByTestId("campaign-qa-decision-result")).toBeVisible();
    await expect(page.getByTestId("campaign-qa-decision-result")).toContainText('"status": "approved"');

    await campaignPage.distributionPublish.click();
    await expect(page.getByTestId("campaign-distribution-publish-result")).toBeVisible();

    await campaignPage.summaryLoad.click();
    await expect(page.getByTestId("campaign-monitoring-summary-result")).toBeVisible();
    await campaignPage.healthLoad.click();
    await expect(page.getByTestId("campaign-monitoring-health-result")).toBeVisible();

    await campaignPage.trelloLoad.click();
    await expect(page.getByTestId("campaign-trello-updates-result")).toBeVisible();
    await campaignPage.trelloSync.click();
    await expect(page.getByTestId("campaign-trello-sync-result")).toBeVisible();
  });

  test("shows validation failure for incomplete brief payload", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await campaignPage.gotoOverview();

    await page.getByTestId("campaign-brief-mode-json").click();
    await page.getByTestId("campaign-brief-json").fill(
      JSON.stringify(
        {
          sourceType: "trello",
          brief: {
            campaignName: "Incomplete Brief",
            assetTier: "silver",
          },
        },
        null,
        2,
      ),
    );

    await campaignPage.validateBrief.click();
    await expect(campaignPage.validationResult).toBeVisible();
    await expect(campaignPage.validationResult).toContainText('"status": "validation_failed"');
    await expect(campaignPage.validationResult).toContainText("mandatoryFieldsMissing");
  });

  test("shows pause decision for conflicting signals and invalid settings errors", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await campaignPage.gotoOverview();

    await campaignPage.validateBrief.click();
    await expect(campaignPage.validationResult).toBeVisible();

    await page.getByTestId("campaign-signals-mode-json").click();
    await page.getByTestId("campaign-signals-json").fill(
      JSON.stringify(
        [
          { type: "label", key: "status", value: "approved" },
          { type: "label", key: "status", value: "rejected" },
        ],
        null,
        2,
      ),
    );
    await campaignPage.signalEvaluate.click();
    await expect(page.getByTestId("campaign-signal-result")).toBeVisible();
    await expect(page.getByTestId("campaign-signal-result")).toContainText('"decision": "pause"');
    await expect(page.getByTestId("campaign-signal-result")).toContainText('"reasonCode": "conflicting_signals"');

    await campaignPage.gotoSettings();
    await campaignPage.settingsModeJson.click();
    const settingsJson = page.getByTestId("campaign-settings-json");
    await expect(settingsJson).toBeVisible();
    await expect(settingsJson).toHaveValue(/triggerPolicy/);
    await settingsJson.fill("{ invalid json");
    await expect(settingsJson).toHaveValue("{ invalid json");
    await page.getByTestId("campaign-settings-validate").click();
    await expect(page.getByTestId("campaign-error")).toBeVisible();
    await expect(page.getByTestId("campaign-error")).toContainText("Settings JSON error:");
  });

  test("supports settings cards mode validate and save", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await campaignPage.gotoSettings();

    await campaignPage.settingsModeCards.click();
    await expect(page.getByTestId("campaign-settings-cards")).toBeVisible();

    await page.getByTestId("campaign-settings-tier-defaults-bronze").fill("a4_poster,facebook_1200x628");
    await page.getByTestId("campaign-settings-approval-indicators").fill("approved,ready,go");
    await page.getByTestId("campaign-settings-canto-pattern").fill("/Campaigns/{{campaignName}}/{{assetTier}}");

    await campaignPage.settingsValidate.click();
    await expect(page.getByTestId("campaign-success")).toContainText("Settings config is valid.");

    await campaignPage.settingsSave.click();
    await expect(page.getByTestId("campaign-success")).toContainText("Settings saved.");
  });

  test("supports worker config cards mode save", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await campaignPage.gotoSettings();

    await page.getByTestId("campaign-worker-config-load").click();
    await campaignPage.workerModeCards.click();
    await expect(page.getByTestId("campaign-worker-config-cards")).toBeVisible();

    await page.getByTestId("campaign-worker-profile-id").fill("arc_default");
    await page.getByTestId("campaign-worker-interval").fill("120000");

    await campaignPage.workerConfigSave.click();
    await expect(page.getByTestId("campaign-success")).toContainText("Worker config saved.");
  });

  test("supports Stage C production cards mode dispatch and execute", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await campaignPage.gotoOverview();

    await campaignPage.validateBrief.click();
    await expect(campaignPage.validationResult).toBeVisible();
    await campaignPage.conceptGenerate.click();
    await expect(page.getByTestId("campaign-concept-generate-result")).toBeVisible();
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await campaignPage.conceptLoad.click();
      if (await page.getByTestId("campaign-concept-detail-result").isVisible()) {
        break;
      }
      await page.waitForTimeout(300);
    }
    await campaignPage.conceptApprove.click();
    await expect(campaignPage.conceptResult).toContainText('"status": "approved"');

    await campaignPage.productionModeCards.click();
    await expect(page.getByTestId("campaign-production-cards")).toBeVisible();
    await page.getByTestId("campaign-production-master-asset").fill("canto://arc/spring-launch/master-a4.indd");
    await page.getByTestId("campaign-production-target-1-format").fill("a4_poster");

    await campaignPage.productionDispatch.click();
    await expect(page.getByTestId("campaign-production-dispatch-result")).toBeVisible();
    await campaignPage.productionExecute.click();
    await expect(page.getByTestId("campaign-production-job-result")).toContainText('"status": "succeeded"');
  });

  test("supports Stage A brief cards and Stage B signal cards evaluation", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const campaignPage = new CampaignPipelinesPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await campaignPage.gotoOverview();

    await page.getByTestId("campaign-brief-mode-cards").click();
    await expect(page.getByTestId("campaign-brief-cards")).toBeVisible();
    await page.getByTestId("campaign-brief-campaign-name").fill("Cards Mode Launch");
    await campaignPage.validateBrief.click();
    await expect(campaignPage.validationResult).toContainText('"status": "validated"');

    await page.getByTestId("campaign-signals-mode-cards").click();
    await expect(page.getByTestId("campaign-signals-cards")).toBeVisible();
    await campaignPage.signalEvaluate.click();
    await expect(page.getByTestId("campaign-signal-result")).toBeVisible();
  });
});
