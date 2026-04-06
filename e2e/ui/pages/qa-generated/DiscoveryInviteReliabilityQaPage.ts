import { expect, type Locator, type Page } from "@playwright/test";

export class DiscoveryInviteReliabilityQaPage {
  readonly page: Page;
  readonly allowClientSessionToggle: Locator;
  readonly addStepButton: Locator;
  readonly addNextStepButton: Locator;
  readonly createSessionButton: Locator;
  readonly sessionNameInput: Locator;
  readonly saveSessionButton: Locator;
  readonly editSessionButton: Locator;
  readonly aiDisabledNotice: Locator;
  readonly aiSummaryGenerateButton: Locator;
  readonly commentsPanel: Locator;
  readonly commentsFilter: Locator;
  readonly sessionCommentInput: Locator;

  constructor(page: Page) {
    this.page = page;
    this.allowClientSessionToggle = page.getByTestId("discovery-settings-allow-client-session-creation");
    this.addStepButton = page.getByTestId("discovery-steps-add");
    this.addNextStepButton = page.getByTestId("discovery-steps-add-next");
    this.createSessionButton = page.getByTestId("discovery-session-create").first();
    this.sessionNameInput = page.getByTestId("discovery-session-name");
    this.saveSessionButton = page.getByTestId("discovery-session-save");
    this.editSessionButton = page.getByTestId("discovery-session-edit");
    this.aiDisabledNotice = page.getByTestId("discovery-ai-disabled");
    this.aiSummaryGenerateButton = page.getByTestId("discovery-ai-summary-generate");
    this.commentsPanel = page.getByTestId("discovery-comments-panel");
    this.commentsFilter = page.getByTestId("discovery-comments-filter");
    this.sessionCommentInput = page.getByTestId("discovery-session-comment-input");
  }

  async gotoSettings(): Promise<void> {
    await this.page.goto("/settings");
    await expect(this.page).toHaveURL(/\/settings/);
  }

  async gotoDiscoveryStudio(): Promise<void> {
    await this.page.goto("/plugins/discovery-studio");
    await expect(this.page).toHaveURL(/\/plugins\/discovery-studio/);
  }

  automationTypeSelect(stepId: string): Locator {
    return this.page.getByTestId(`discovery-step-automation-type-${stepId}`);
  }

  automationToolInput(stepId: string): Locator {
    return this.page.getByTestId(`discovery-step-automation-tool-${stepId}`);
  }

  automationNotesInput(stepId: string): Locator {
    return this.page.getByTestId(`discovery-step-automation-notes-${stepId}`);
  }

  commentItem(id: string): Locator {
    return this.page.getByTestId(`discovery-comments-item-${id}`);
  }
}
