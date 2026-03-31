import { expect, type Locator, type Page } from "@playwright/test";

export class CampaignPipelinesPage {
  readonly page: Page;
  readonly overviewNav: Locator;
  readonly settingsNav: Locator;
  readonly infoNav: Locator;
  readonly settingsModeCards: Locator;
  readonly settingsModeJson: Locator;
  readonly settingsValidate: Locator;
  readonly settingsSave: Locator;
  readonly workerModeCards: Locator;
  readonly workerModeJson: Locator;
  readonly workerConfigSave: Locator;
  readonly productionModeCards: Locator;
  readonly productionDispatch: Locator;
  readonly productionExecute: Locator;
  readonly validateBrief: Locator;
  readonly validationResult: Locator;
  readonly conceptGenerate: Locator;
  readonly conceptLoad: Locator;
  readonly conceptApprove: Locator;
  readonly conceptResult: Locator;
  readonly signalEvaluate: Locator;
  readonly qaCreate: Locator;
  readonly qaApprove: Locator;
  readonly distributionPublish: Locator;
  readonly summaryLoad: Locator;
  readonly healthLoad: Locator;
  readonly trelloLoad: Locator;
  readonly trelloSync: Locator;

  constructor(page: Page) {
    this.page = page;
    this.overviewNav = page.getByTestId("campaign-nav-overview");
    this.settingsNav = page.getByTestId("campaign-nav-settings");
    this.infoNav = page.getByTestId("campaign-nav-info");
    this.settingsModeCards = page.getByTestId("campaign-settings-mode-cards");
    this.settingsModeJson = page.getByTestId("campaign-settings-mode-json");
    this.settingsValidate = page.getByTestId("campaign-settings-validate");
    this.settingsSave = page.getByTestId("campaign-settings-save");
    this.workerModeCards = page.getByTestId("campaign-worker-mode-cards");
    this.workerModeJson = page.getByTestId("campaign-worker-mode-json");
    this.workerConfigSave = page.getByTestId("campaign-worker-config-save");
    this.productionModeCards = page.getByTestId("campaign-production-mode-cards");
    this.validateBrief = page.getByTestId("campaign-validate-brief");
    this.validationResult = page.getByTestId("campaign-validation-result");
    this.conceptGenerate = page.getByTestId("campaign-concept-generate");
    this.conceptLoad = page.getByTestId("campaign-concept-load");
    this.conceptApprove = page.getByTestId("campaign-concept-approve");
    this.conceptResult = page.getByTestId("campaign-concept-feedback-result");
    this.signalEvaluate = page.getByTestId("campaign-evaluate-signals");
    this.productionDispatch = page.getByTestId("campaign-production-dispatch");
    this.productionExecute = page.getByTestId("campaign-production-execute");
    this.qaCreate = page.getByTestId("campaign-qa-create");
    this.qaApprove = page.getByTestId("campaign-qa-approve");
    this.distributionPublish = page.getByTestId("campaign-distribution-publish");
    this.summaryLoad = page.getByTestId("campaign-monitoring-summary");
    this.healthLoad = page.getByTestId("campaign-monitoring-health");
    this.trelloLoad = page.getByTestId("campaign-trello-load");
    this.trelloSync = page.getByTestId("campaign-trello-sync");
  }

  async gotoOverview(): Promise<void> {
    await this.page.goto("/plugins/campaign-pipelines");
    await expect(this.page).toHaveURL(/\/plugins\/campaign-pipelines$/);
    if ((await this.overviewNav.count()) === 0) {
      await this.page.reload();
      await expect(this.page).toHaveURL(/\/plugins\/campaign-pipelines$/);
    }
    await expect(this.overviewNav).toBeVisible({ timeout: 10000 });
  }

  async gotoSettings(): Promise<void> {
    await this.page.goto("/plugins/campaign-pipelines/settings");
    await expect(this.page).toHaveURL(/\/plugins\/campaign-pipelines\/settings$/);
  }

  async gotoInfo(): Promise<void> {
    await this.page.goto("/plugins/campaign-pipelines/info");
    await expect(this.page).toHaveURL(/\/plugins\/campaign-pipelines\/info$/);
  }
}
