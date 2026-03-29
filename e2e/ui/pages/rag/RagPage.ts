import { expect, type Locator, type Page } from "@playwright/test";

export class RagPage {
  readonly page: Page;
  readonly overviewNav: Locator;
  readonly settingsNav: Locator;
  readonly infoNav: Locator;
  readonly collectionsTab: Locator;
  readonly recordsTab: Locator;
  readonly chunksTab: Locator;
  readonly jobsTab: Locator;
  readonly queryPlaygroundTab: Locator;
  readonly healthCard: Locator;
  readonly healthDeepCard: Locator;
  readonly healthDeepVector: Locator;
  readonly healthDeepVectorProbe: Locator;
  readonly queryInput: Locator;
  readonly querySubmit: Locator;
  readonly queryResult: Locator;
  readonly queryCitation: Locator;
  readonly queryExportTrace: Locator;
  readonly queryTraceExport: Locator;
  readonly queryTraceError: Locator;
  readonly recordsTable: Locator;
  readonly recordDetail: Locator;
  readonly chunksTable: Locator;
  readonly chunkDetail: Locator;
  readonly recordMetadataJson: Locator;
  readonly chunkMetadataJson: Locator;
  readonly actionIndex: Locator;
  readonly actionRetry: Locator;
  readonly actionQuery: Locator;
  readonly actionIngestConnector: Locator;
  readonly providerWarning: Locator;
  readonly healthError: Locator;
  readonly emptyIndexState: Locator;
  readonly jobsFailureAlert: Locator;
  readonly settingsVectorDb: Locator;
  readonly settingsEmbeddingMode: Locator;
  readonly settingsEmbeddingProvider: Locator;
  readonly settingsEmbeddingModel: Locator;
  readonly settingsSave: Locator;
  readonly settingsError: Locator;
  readonly settingsWarning: Locator;

  constructor(page: Page) {
    this.page = page;

    // Primary selectors follow qa-implementation guidance: stable data-testid hooks.
    this.overviewNav = page.getByTestId("rag-nav-overview");
    this.settingsNav = page.getByTestId("rag-nav-settings");
    this.infoNav = page.getByTestId("rag-nav-info");

    this.collectionsTab = page.getByTestId("rag-tab-collections");
    this.recordsTab = page.getByTestId("rag-tab-records");
    this.chunksTab = page.getByTestId("rag-tab-chunks");
    this.jobsTab = page.getByTestId("rag-tab-jobs");
    this.queryPlaygroundTab = page.getByTestId("rag-tab-query-playground");

    this.healthCard = page.getByTestId("rag-health-card");
    this.healthDeepCard = page.getByTestId("rag-health-deep-card");
    this.healthDeepVector = page.getByTestId("rag-health-deep-vector");
    this.healthDeepVectorProbe = page.getByTestId("rag-health-deep-vector-probe");
    this.queryInput = page.getByTestId("rag-query-input");
    this.querySubmit = page.getByTestId("rag-query-submit");
    this.queryResult = page.getByTestId("rag-query-result");
    this.queryCitation = page.getByTestId("rag-query-citation");
    this.queryExportTrace = page.getByTestId("rag-query-export-trace");
    this.queryTraceExport = page.getByTestId("rag-query-trace-export");
    this.queryTraceError = page.getByTestId("rag-query-trace-error");
    this.recordsTable = page.getByTestId("rag-records-table");
    this.recordDetail = page.getByTestId("rag-record-detail");
    this.chunksTable = page.getByTestId("rag-chunks-table");
    this.chunkDetail = page.getByTestId("rag-chunk-detail");
    this.recordMetadataJson = page.getByTestId("rag-record-metadata-json");
    this.chunkMetadataJson = page.getByTestId("rag-chunk-metadata-json");
    this.actionIndex = page.getByTestId("rag-action-index");
    this.actionRetry = page.getByTestId("rag-action-retry");
    this.actionQuery = page.getByTestId("rag-action-query");
    this.actionIngestConnector = page.getByTestId("rag-action-ingest-connector");
    this.providerWarning = page.getByTestId("rag-provider-warning");
    this.healthError = page.getByTestId("rag-health-error");
    this.emptyIndexState = page.getByTestId("rag-empty-index-state");
    this.jobsFailureAlert = page.getByTestId("rag-jobs-failure-alert");
    this.settingsVectorDb = page.getByTestId("rag-settings-vector-db");
    this.settingsEmbeddingMode = page.getByTestId("rag-settings-embedding-mode");
    this.settingsEmbeddingProvider = page.getByTestId("rag-settings-embedding-provider");
    this.settingsEmbeddingModel = page.getByTestId("rag-settings-embedding-model");
    this.settingsSave = page.getByTestId("rag-settings-save");
    this.settingsError = page.getByTestId("rag-settings-error");
    this.settingsWarning = page.getByTestId("rag-settings-warning");
  }

  async gotoOverview(): Promise<void> {
    await this.page.goto("/plugins/rag");
    await expect(this.page).toHaveURL(/\/plugins\/rag$/);
    if ((await this.overviewNav.count()) === 0) {
      await this.page.reload();
      await expect(this.page).toHaveURL(/\/plugins\/rag$/);
    }
    await expect(this.overviewNav).toBeVisible({ timeout: 10000 });
  }

  async gotoSettings(): Promise<void> {
    await this.page.goto("/plugins/rag/settings");
    await expect(this.page).toHaveURL(/\/plugins\/rag\/settings$/);
  }

  async gotoInfo(): Promise<void> {
    await this.page.goto("/plugins/rag/info");
    await expect(this.page).toHaveURL(/\/plugins\/rag\/info$/);
  }
}
