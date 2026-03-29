import { expect, type Locator, type Page } from "@playwright/test";

export class InternalQaModuleQaPage {
  readonly page: Page;
  readonly qaRunnerHeading: Locator;
  readonly startRunButton: Locator;
  readonly runHistoryHeading: Locator;
  readonly aiModePrompt: Locator;
  readonly evidenceStorageLine: Locator;
  readonly executionIsolationLine: Locator;
  readonly extractionTimingLine: Locator;

  constructor(page: Page) {
    this.page = page;
    this.qaRunnerHeading = page.getByRole("heading", { name: /qa runner/i });
    this.startRunButton = page.getByTestId("qa-start-run");
    this.runHistoryHeading = page.getByRole("heading", { name: /run history/i });
    this.aiModePrompt = page.getByPlaceholder(
      "Example: Trello -> AI/RAG -> InDesign -> Canto pipeline runs.",
    );
    this.evidenceStorageLine = page.getByText(/Evidence storage:/i);
    this.executionIsolationLine = page.getByText(/Execution isolation:/i);
    this.extractionTimingLine = page.getByText(/Extraction timing:/i);
  }

  async gotoManual(): Promise<void> {
    await this.page.goto("/manual-testing");
    await expect(this.page).toHaveURL(/\/manual-testing/);
  }

  async gotoAi(): Promise<void> {
    await this.page.goto("/ai-testing");
    await expect(this.page).toHaveURL(/\/ai-testing/);
  }
}
