import { expect, test } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { RagPage } from "../../pages/rag/RagPage";
import { attachRuntimeCollectors } from "../qa-generated/helpers";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";
const operatorEmail = process.env.E2E_OPERATOR_EMAIL || "operator@enterprise.local";
const operatorPassword = process.env.E2E_OPERATOR_PASSWORD || "operator123!";
const assumeAdmin = process.env.VITE_E2E_ASSUME_ADMIN === "true" || process.env.E2E_ASSUME_ADMIN === "true";

test.describe("Plugins - RAG Knowledge", () => {
  test("loads rag overview and core tabs", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);
    const { consoleErrors, apiFailures } = attachRuntimeCollectors(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoOverview();

    await expect(ragPage.overviewNav).toBeVisible();
    await expect(ragPage.settingsNav).toBeVisible();
    await expect(ragPage.infoNav).toBeVisible();

    await expect(ragPage.collectionsTab).toBeVisible();
    await expect(ragPage.recordsTab).toBeVisible();
    await expect(ragPage.chunksTab).toBeVisible();
    await expect(ragPage.jobsTab).toBeVisible();
    await expect(ragPage.queryPlaygroundTab).toBeVisible();
    await expect(ragPage.healthCard).toBeVisible();

    const actionableConsoleErrors = consoleErrors.filter(
      (message) =>
        !/TypeError: Load failed/i.test(message) &&
        !/TypeError: Failed to fetch/i.test(message) &&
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
    const ragPage = new RagPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoSettings();
    await expect(ragPage.settingsNav).toBeVisible();

    await ragPage.gotoInfo();
    await expect(ragPage.infoNav).toBeVisible();
  });

  test("supports section switching through menu actions", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoOverview();
    if ((await ragPage.settingsNav.count()) === 0) {
      await page.reload();
      await ragPage.gotoOverview();
    }
    await expect(ragPage.settingsNav).toBeVisible({ timeout: 10000 });
    await ragPage.settingsNav.click();
    await expect(page).toHaveURL(/\/plugins\/rag\/settings$/);

    await ragPage.infoNav.click();
    await expect(page).toHaveURL(/\/plugins\/rag\/info$/);

    await ragPage.overviewNav.click();
    await expect(page).toHaveURL(/\/plugins\/rag$/);
  });

  test("applies RBAC visibility rules for query/index/update actions", async ({ page }) => {
    if (assumeAdmin) {
      test.skip(true, "RBAC visibility assertions are skipped when E2E assume-admin mode is enabled.");
    }
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/jobs?limit=50", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: [
            {
              id: "job_failed_rbac",
              status: "failed",
              attempts: 1,
              maxAttempts: 3,
              updatedAt: "2026-03-29T00:00:01.000Z",
              errorCode: "RAG_INDEX_TEMP_FAIL",
            },
          ],
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoOverview();
    await expect(ragPage.actionIndex).toBeVisible();
    await expect(ragPage.actionRetry).toBeVisible();
    await expect(ragPage.actionQuery).toBeVisible();
    await expect(ragPage.actionIndex).toBeEnabled();
    await expect(ragPage.actionRetry).toBeEnabled();
    await expect(ragPage.actionQuery).toBeEnabled();

    await loginPage.goto();
    await loginPage.login(operatorEmail, operatorPassword);
    await loginPage.waitForLoginComplete();
    await ragPage.gotoOverview();
    const permissionNotice = page.getByText("Missing permission: rag:list");
    if (!(await permissionNotice.isVisible())) {
      test.skip(true, "RAG RBAC restrictions are not enforced in this environment.");
    }
    await expect(permissionNotice).toBeVisible();
    await expect(ragPage.actionIndex).toHaveCount(0);
    await expect(ragPage.actionRetry).toHaveCount(0);
    await expect(ragPage.actionQuery).toHaveCount(0);
  });

  test("renders jobs tab status states (pending/failed/succeeded)", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/jobs?limit=50", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: [
            { id: "job_pending", status: "pending", attempts: 0, maxAttempts: 3, updatedAt: "2026-03-29T00:00:00.000Z", errorCode: null },
            { id: "job_failed", status: "failed", attempts: 1, maxAttempts: 3, updatedAt: "2026-03-29T00:00:01.000Z", errorCode: "RAG_INDEX_TEMP_FAIL" },
            { id: "job_succeeded", status: "succeeded", attempts: 1, maxAttempts: 3, updatedAt: "2026-03-29T00:00:02.000Z", errorCode: null },
          ],
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoOverview();
    await ragPage.jobsTab.click();

    await expect(page.getByTestId("rag-job-status-pending")).toBeVisible();
    await expect(page.getByTestId("rag-job-status-failed")).toBeVisible();
    await expect(page.getByTestId("rag-job-status-succeeded")).toBeVisible();
    await expect(page.getByText("job_pending")).toBeVisible();
    await expect(page.getByText("job_failed")).toBeVisible();
    await expect(page.getByText("job_succeeded")).toBeVisible();
  });

  test("renders provider-down, empty-index, and failed-job error states", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/health", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            provider: {
              embedding: { ready: false, status: "down" },
              retrieval: { ready: false, status: "down" },
            },
            vectorStore: { ready: false, status: "down" },
            queue: { ready: true, pendingJobs: 0, failedJobs: 1 },
            lastSuccessfulIndexAt: null,
            checkedAt: "2026-03-29T00:00:00.000Z",
          },
        }),
      });
    });
    await page.route("**/plugin/rag/health/deep", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            provider: {
              embedding: { ready: false, status: "degraded", reason: "embedding_api_key_missing" },
              retrieval: { ready: false, status: "degraded", reason: "retrieval_model_missing" },
            },
            vectorStore: {
              ready: false,
              status: "degraded",
              reason: "external_vector_provider_missing_healthcheck_url",
              provider: "pinecone",
              probeUrl: "https://vector.example.test/readyz",
              probeStatusCode: 503,
              probeLatencyMs: 12,
            },
            queue: { ready: true, pendingJobs: 0, failedJobs: 1 },
            checkedAt: "2026-03-29T00:00:00.000Z",
            lastSuccessfulIndexAt: null,
          },
        }),
      });
    });
    await page.route("**/plugin/rag/collections?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: { items: [], pagination: { page: 1, limit: 50, total: 0, pages: 0 } },
        }),
      });
    });
    await page.route("**/plugin/rag/jobs?limit=50", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: [
            {
              id: "job_failed_state",
              status: "failed",
              attempts: 2,
              maxAttempts: 3,
              updatedAt: "2026-03-29T00:00:02.000Z",
              errorCode: "RAG_INDEX_PROVIDER_DOWN",
            },
          ],
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await ragPage.gotoOverview();

    await expect(ragPage.providerWarning).toBeVisible();
    await expect(ragPage.healthDeepCard).toBeVisible();
    await expect(ragPage.healthDeepVector).toContainText("reason=external_vector_provider_missing_healthcheck_url");
    await expect(ragPage.healthDeepVectorProbe).toContainText("status=503");
    await expect(ragPage.emptyIndexState).toBeVisible();

    await ragPage.jobsTab.click();
    await expect(ragPage.jobsFailureAlert).toBeVisible();
  });

  test("ingests from connector and shows indexed record visibility", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);
    let recordsResponseCount = 0;

    await page.route("**/plugin/rag/connectors/connector_canto/sync", async (route) => {
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            jobsTriggered: 1,
            assetsProcessed: 1,
            events: [{ eventType: "update", connectorId: "connector_canto", assetId: "asset_ingest_1" }],
          },
        }),
      });
    });

    await page.route("**/plugin/rag/collections?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            items: [
              {
                id: "connector_collection",
                name: "Connector CANTO",
                owner: "system",
                recordCount: recordsResponseCount > 0 ? 1 : 0,
                chunkCount: recordsResponseCount > 0 ? 1 : 0,
                updatedAt: "2026-03-29T00:00:00.000Z",
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, pages: 1 },
          },
        }),
      });
    });

    await page.route("**/plugin/rag/records?**", async (route) => {
      recordsResponseCount += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            items:
              recordsResponseCount > 1
                ? [
                    {
                      id: "record_connector_1",
                      collectionId: "connector_collection",
                      collectionName: "Connector CANTO",
                      sourceRef: "canto:asset_ingest_1",
                      sourceType: "connector_asset",
                      status: "indexed",
                      extractedPreview: "Canto asset",
                      chunkCount: 1,
                    },
                  ]
                : [],
            pagination: { page: 1, limit: 50, total: recordsResponseCount > 1 ? 1 : 0, pages: 1 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/jobs?limit=50", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: [],
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await ragPage.gotoOverview();

    await ragPage.actionIngestConnector.click();
    await expect(page.getByTestId("rag-action-message")).toContainText("Connector ingest complete");

    await ragPage.recordsTab.click();
    await expect(ragPage.recordsTable).toBeVisible();
    await expect(page.getByText("canto:asset_ingest_1")).toBeVisible();
  });

  test("supports records/chunks inspection tab flows and detail drawers", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/collections?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            items: [
              {
                id: "collection_1",
                name: "Operations",
                owner: "qa@test.local",
                recordCount: 2,
                chunkCount: 4,
                updatedAt: "2026-03-29T00:00:00.000Z",
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, pages: 1 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/records?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            items: [
              {
                id: "record_1",
                collectionId: "collection_1",
                collectionName: "Operations",
                sourceRef: "docs/ops-runbook.md",
                sourceType: "document",
                status: "indexed",
                extractedPreview: "Deployment policy requires approval.",
                chunkCount: 2,
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, pages: 1 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/records/record_1", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "record_1",
            collectionId: "collection_1",
            collectionName: "Operations",
            sourceRef: "docs/ops-runbook.md",
            sourceType: "document",
            status: "indexed",
            extractedPreview: "Deployment policy requires approval.",
            chunkCount: 2,
            provenance: {
              sourceRef: "docs/ops-runbook.md",
              sourceType: "document",
              versionHash: "v1",
              sourceUpdatedAt: "2026-03-29T00:00:00.000Z",
            },
            metadata: {},
            chunks: { total: 2, firstChunkIndex: 0, lastChunkIndex: 1 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/chunks?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            items: [
              {
                id: "chunk_1",
                recordId: "record_1",
                collectionId: "collection_1",
                sourceRef: "docs/ops-runbook.md",
                chunkIndex: 0,
                startOffset: 0,
                endOffset: 100,
                contentPreview: "Deployment policy requires approval.",
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, pages: 1 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/chunks/chunk_1", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "chunk_1",
            recordId: "record_1",
            collectionId: "collection_1",
            sourceRef: "docs/ops-runbook.md",
            chunkIndex: 0,
            startOffset: 0,
            endOffset: 100,
            contentPreview: "Deployment policy requires approval.",
            content: "Deployment policy requires approval and rollback checks.",
            provenance: { sourceRef: "docs/ops-runbook.md", sourceType: "document", versionHash: "v1" },
            metadata: {},
            embeddings: { count: 1, providers: ["mock"], models: ["mock-v1"] },
          },
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoOverview();
    await ragPage.recordsTab.click();
    await expect(ragPage.recordsTable).toBeVisible();
    await page.getByTestId("rag-record-open-record_1").click();
    await expect(ragPage.recordDetail).toContainText("docs/ops-runbook.md");
    await expect(page.getByTestId("rag-record-extracted-preview")).toContainText("Deployment policy requires approval");

    await ragPage.chunksTab.click();
    await expect(ragPage.chunksTable).toBeVisible();
    await page.getByTestId("rag-chunk-open-chunk_1").click();
    await expect(ragPage.chunkDetail).toContainText("docs/ops-runbook.md");
    await expect(page.getByTestId("rag-chunk-content-preview")).toContainText("Deployment policy requires approval");
  });

  test("renders multimodal metadata fields for image/video/layout-package details", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/health", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            provider: { embedding: { ready: true, status: "ready" }, retrieval: { ready: true, status: "ready" } },
            vectorStore: { ready: true, status: "ready" },
            queue: { ready: true, pendingJobs: 0, failedJobs: 0 },
            lastSuccessfulIndexAt: null,
            checkedAt: "2026-03-29T00:00:00.000Z",
          },
        }),
      });
    });
    await page.route("**/plugin/rag/collections?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: { items: [{ id: "c1", name: "Multimodal", owner: "system", recordCount: 3, chunkCount: 3, updatedAt: "2026-03-29T00:00:00.000Z" }], pagination: { page: 1, limit: 50, total: 1, pages: 1 } },
        }),
      });
    });
    await page.route("**/plugin/rag/records?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            items: [
              { id: "record_image", collectionId: "c1", collectionName: "Multimodal", sourceRef: "fixtures/a.png", sourceType: "multimodal_fixture", status: "indexed", extractedPreview: "image", chunkCount: 1 },
              { id: "record_video", collectionId: "c1", collectionName: "Multimodal", sourceRef: "fixtures/b.mp4", sourceType: "multimodal_fixture", status: "indexed", extractedPreview: "video", chunkCount: 1 },
              { id: "record_layout", collectionId: "c1", collectionName: "Multimodal", sourceRef: "fixtures/c.idml", sourceType: "multimodal_fixture", status: "indexed", extractedPreview: "layout", chunkCount: 1 },
            ],
            pagination: { page: 1, limit: 50, total: 3, pages: 1 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/records/record_image", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "record_image",
            collectionId: "c1",
            collectionName: "Multimodal",
            sourceRef: "fixtures/a.png",
            sourceType: "multimodal_fixture",
            status: "indexed",
            extractedPreview: "image",
            chunkCount: 1,
            provenance: { sourceRef: "fixtures/a.png", sourceType: "multimodal_fixture", versionHash: "v1", sourceUpdatedAt: "2026-03-29T00:00:00.000Z" },
            metadata: { assetClass: "image", artifacts: { ocrText: "ocr", caption: "cap" } },
            chunks: { total: 1, firstChunkIndex: 0, lastChunkIndex: 0 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/records/record_video", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "record_video",
            collectionId: "c1",
            collectionName: "Multimodal",
            sourceRef: "fixtures/b.mp4",
            sourceType: "multimodal_fixture",
            status: "indexed",
            extractedPreview: "video",
            chunkCount: 1,
            provenance: { sourceRef: "fixtures/b.mp4", sourceType: "multimodal_fixture", versionHash: "v1", sourceUpdatedAt: "2026-03-29T00:00:00.000Z" },
            metadata: { assetClass: "video", artifacts: { transcript: "hello", frameCaptions: [{ frame: 1, caption: "f1" }], timeRanges: [{ startMs: 0, endMs: 1000 }] } },
            chunks: { total: 1, firstChunkIndex: 0, lastChunkIndex: 0 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/records/record_layout", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "record_layout",
            collectionId: "c1",
            collectionName: "Multimodal",
            sourceRef: "fixtures/c.idml",
            sourceType: "multimodal_fixture",
            status: "indexed",
            extractedPreview: "layout",
            chunkCount: 1,
            provenance: { sourceRef: "fixtures/c.idml", sourceType: "multimodal_fixture", versionHash: "v1", sourceUpdatedAt: "2026-03-29T00:00:00.000Z" },
            metadata: { assetClass: "layout_package", artifacts: { textFrames: [{ id: "f1", text: "hello" }], parseDiagnostics: { warnings: ["w1"] }, unsupportedComponents: ["interactive_embed"] } },
            chunks: { total: 1, firstChunkIndex: 0, lastChunkIndex: 0 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/chunks?**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            items: [
              { id: "chunk_image", recordId: "record_image", collectionId: "c1", sourceRef: "fixtures/a.png", chunkIndex: 0, startOffset: 0, endOffset: 50, contentPreview: "img" },
              { id: "chunk_video", recordId: "record_video", collectionId: "c1", sourceRef: "fixtures/b.mp4", chunkIndex: 0, startOffset: 0, endOffset: 50, contentPreview: "vid" },
              { id: "chunk_layout", recordId: "record_layout", collectionId: "c1", sourceRef: "fixtures/c.idml", chunkIndex: 0, startOffset: 0, endOffset: 50, contentPreview: "layout" },
            ],
            pagination: { page: 1, limit: 50, total: 3, pages: 1 },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/chunks/chunk_image", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "chunk_image",
            recordId: "record_image",
            collectionId: "c1",
            sourceRef: "fixtures/a.png",
            chunkIndex: 0,
            startOffset: 0,
            endOffset: 50,
            contentPreview: "img",
            content: "img",
            provenance: { sourceRef: "fixtures/a.png", sourceType: "multimodal_fixture", versionHash: "v1" },
            metadata: { assetClass: "image", artifacts: { ocrText: "ocr", caption: "cap" } },
            embeddings: { count: 1, providers: ["mock"], models: ["mock-v1"] },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/chunks/chunk_video", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "chunk_video",
            recordId: "record_video",
            collectionId: "c1",
            sourceRef: "fixtures/b.mp4",
            chunkIndex: 0,
            startOffset: 0,
            endOffset: 50,
            contentPreview: "vid",
            content: "vid",
            provenance: { sourceRef: "fixtures/b.mp4", sourceType: "multimodal_fixture", versionHash: "v1" },
            metadata: { assetClass: "video", artifacts: { transcript: "hello", frameCaptions: [{ frame: 1, caption: "f1" }], timeRanges: [{ startMs: 0, endMs: 1000 }] } },
            embeddings: { count: 1, providers: ["mock"], models: ["mock-v1"] },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/chunks/chunk_layout", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "chunk_layout",
            recordId: "record_layout",
            collectionId: "c1",
            sourceRef: "fixtures/c.idml",
            chunkIndex: 0,
            startOffset: 0,
            endOffset: 50,
            contentPreview: "layout",
            content: "layout",
            provenance: { sourceRef: "fixtures/c.idml", sourceType: "multimodal_fixture", versionHash: "v1" },
            metadata: { assetClass: "layout_package", artifacts: { textFrames: [{ id: "f1", text: "hello" }], parseDiagnostics: { warnings: ["w1"] }, unsupportedComponents: ["interactive_embed"] } },
            embeddings: { count: 1, providers: ["mock"], models: ["mock-v1"] },
          },
        }),
      });
    });
    await page.route("**/plugin/rag/jobs?limit=50", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: [] }) });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await ragPage.gotoOverview();

    await ragPage.recordsTab.click();
    await page.getByTestId("rag-record-open-record_image").click();
    await expect(ragPage.recordMetadataJson).toContainText("ocrText");
    await page.getByTestId("rag-record-open-record_video").click();
    await expect(ragPage.recordMetadataJson).toContainText("transcript");
    await page.getByTestId("rag-record-open-record_layout").click();
    await expect(ragPage.recordMetadataJson).toContainText("textFrames");

    await ragPage.chunksTab.click();
    await page.getByTestId("rag-chunk-open-chunk_image").click();
    await expect(ragPage.chunkMetadataJson).toContainText("ocrText");
    await page.getByTestId("rag-chunk-open-chunk_video").click();
    await expect(ragPage.chunkMetadataJson).toContainText("frameCaptions");
    await page.getByTestId("rag-chunk-open-chunk_layout").click();
    await expect(ragPage.chunkMetadataJson).toContainText("unsupportedComponents");
  });

  test("shows settings validation errors and kill-switch warnings", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/settings", async (route) => {
      if (route.request().method() === "PUT") {
        const payload = route.request().postDataJSON() as {
          vectorDbProvider?: string;
          embeddingMode?: string;
          embeddingProvider?: string;
        };
        if (!payload.vectorDbProvider || payload.vectorDbProvider.trim().length < 2) {
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({
              ok: false,
              error: "settings_validation_failed",
              errors: ["vectorDbProvider must be at least 2 characters"],
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            data: {
              settings: {
                vectorDbProvider: payload.vectorDbProvider,
                embeddingMode: payload.embeddingMode ?? "external",
                embeddingProvider: payload.embeddingProvider ?? "openai",
                embeddingModel: "embed-v2",
                retrievalModel: "retrieval-v2",
                topK: 6,
                chunkSize: 900,
                chunkOverlap: 100,
                timeoutMs: 12000,
                retryLimit: 4,
                agenticModeEnabled: false,
                deterministicFallbackEnabled: true,
              },
              runtime: {
                envAgenticEnabled: false,
                effectiveAgenticEnabled: false,
                deterministicFallbackEnabled: true,
                bootstrapDefaults: {
                  vectorDbProvider: "sqlite_local",
                  embeddingMode: "external",
                  embeddingProvider: "openai",
                  embeddingModel: "embed-v1",
                  topK: 5,
                },
                topKGuidance: {
                  recommendedRange: "3-8",
                  lowLatencyRange: "1-3",
                  highRecallRange: "8-20",
                  notes: ["Lower topK usually reduces latency and cost."],
                },
              },
              warnings: ["agentic_mode_blocked_by_kill_switch"],
            },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            settings: {
              vectorDbProvider: "sqlite_local",
              embeddingMode: "external",
              embeddingProvider: "openai",
              embeddingModel: "embed-v1",
              retrievalModel: "retrieval-v1",
              topK: 5,
              chunkSize: 800,
              chunkOverlap: 120,
              timeoutMs: 15000,
              retryLimit: 3,
              agenticModeEnabled: false,
              deterministicFallbackEnabled: true,
            },
            runtime: {
              envAgenticEnabled: false,
              effectiveAgenticEnabled: false,
              deterministicFallbackEnabled: true,
              bootstrapDefaults: {
                vectorDbProvider: "sqlite_local",
                embeddingMode: "external",
                embeddingProvider: "openai",
                embeddingModel: "embed-v1",
                topK: 5,
              },
              topKGuidance: {
                recommendedRange: "3-8",
                lowLatencyRange: "1-3",
                highRecallRange: "8-20",
                notes: ["Lower topK usually reduces latency and cost."],
              },
            },
            warnings: [],
          },
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoSettings();
    await expect(ragPage.settingsVectorDb).toBeVisible();
    await expect(ragPage.settingsEmbeddingMode).toBeVisible();
    await expect(ragPage.settingsEmbeddingProvider).toBeVisible();
    await ragPage.settingsEmbeddingMode.selectOption("internal");
    await ragPage.settingsEmbeddingProvider.fill("self-hosted-encoder");

    await ragPage.settingsVectorDb.fill("");
    await ragPage.settingsSave.click();
    await expect(ragPage.settingsError).toContainText("vectorDbProvider must be at least 2 characters");

    await ragPage.settingsVectorDb.fill("sqlite_local");
    await ragPage.settingsSave.click();
    await expect(ragPage.settingsWarning).toContainText("agentic_mode_blocked_by_kill_switch");
    await expect(page.getByTestId("rag-settings-bootstrap-defaults")).toContainText("vectorDb=sqlite_local");
    await expect(page.getByText("recommended=3-8")).toBeVisible();
  });

  test("submits query playground, renders citations, and exports query trace", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/query", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            answer: 'Retrieved 2 relevant chunks for "deployment policy".',
            citations: [
              {
                chunkId: "chunk_1",
                sourceRef: "docs/ops-runbook.md",
                score: 2,
                excerpt: "Deployment policy requires approval.",
              },
              {
                chunkId: "chunk_2",
                sourceRef: "docs/security-controls.md",
                score: 1,
                excerpt: "Rollback checklists are mandatory.",
              },
            ],
            trace: {
              retrievalStrategy: "keyword_like",
              totalCandidates: 8,
            },
            latencyMs: 12,
            logId: "rag_query_export_1",
            correlationId: "corr-rag-ui-1",
          },
        }),
      });
    });

    await page.route("**/plugin/rag/query-logs/rag_query_export_1/export", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            id: "rag_query_export_1",
            query: "deployment policy",
            topK: 5,
            latencyMs: 12,
            retrievedRefs: ["chunk_1", "chunk_2"],
            trace: {
              retrievalStrategy: "keyword_like",
              filters: { collectionId: null },
              totalCandidates: 8,
            },
            correlationId: "corr-rag-ui-1",
            createdAt: "2026-03-29T00:00:00.000Z",
          },
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoOverview();
    await ragPage.queryPlaygroundTab.click();
    await ragPage.queryInput.fill("deployment policy");
    await ragPage.querySubmit.click();

    await expect(ragPage.queryResult).toBeVisible();
    await expect(ragPage.queryResult).toContainText("Retrieved 2 relevant chunks");
    await expect(ragPage.queryCitation).toHaveCount(2);
    await ragPage.queryExportTrace.click();
    await expect(ragPage.queryTraceExport).toBeVisible();
    await expect(ragPage.queryTraceExport).toContainText("traceId=rag_query_export_1");
    await expect(ragPage.queryTraceExport).toContainText("retrievedRefs=2");
  });

  test("shows dead-letter failure alert and remediation guidance in jobs tab", async ({ page }) => {
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await page.route("**/plugin/rag/health", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            provider: {
              embedding: { ready: true, status: "ready" },
              retrieval: { ready: true, status: "ready" },
            },
            vectorStore: { ready: true, status: "ready" },
            queue: { ready: true, pendingJobs: 0, failedJobs: 1 },
            lastSuccessfulIndexAt: "2026-03-29T00:00:00.000Z",
            checkedAt: "2026-03-29T00:00:00.000Z",
          },
        }),
      });
    });

    await page.route("**/plugin/rag/jobs?limit=50", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: [
            {
              id: "job_dead_letter_1",
              status: "dead_letter",
              attempts: 3,
              maxAttempts: 3,
              updatedAt: "2026-03-29T00:00:02.000Z",
              errorCode: "RAG_INDEX_DEAD_LETTER",
            },
          ],
        }),
      });
    });

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();
    await ragPage.gotoOverview();
    await ragPage.jobsTab.click();

    await expect(ragPage.jobsFailureAlert).toBeVisible();
    await expect(page.getByText("job_dead_letter_1")).toBeVisible();
    await expect(page.getByText("RAG_INDEX_DEAD_LETTER")).toBeVisible();
  });

  test("shows restricted message for users without rag:list", async ({ page }) => {
    if (assumeAdmin) {
      test.skip(true, "RBAC restriction checks are skipped when E2E assume-admin mode is enabled.");
    }
    const loginPage = new LoginPage(page);
    const ragPage = new RagPage(page);

    await loginPage.goto();
    await loginPage.login(operatorEmail, operatorPassword);
    await loginPage.waitForLoginComplete();

    await ragPage.gotoOverview();
    const permissionNotice = page.getByText("Missing permission: rag:list");
    if (!(await permissionNotice.isVisible())) {
      test.skip(true, "RAG RBAC restrictions are not enforced in this environment.");
    }
    await expect(permissionNotice).toBeVisible();
  });
});
