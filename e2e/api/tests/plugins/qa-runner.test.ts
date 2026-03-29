import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("QA Runner Plugin API", () => {
  let baseUrl = "";
  let adminToken = "";
  let originalAdminPermissions: string[] = [];
  let runId = "";
  let caseId = "";
  let stepId = "";
  let generationJobId = "";
  let aiRunId = "";
  let aiExecutionJobId = "";
  let aiExecutionLastStatus = "";
  let adminSuiteId = "";
  let adminCaseId = "";

  const adminFetch = async (path: string, options: RequestInit = {}) =>
    fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        ...options.headers,
      },
    });

  const setAdminPermissions = async (permissions: string[]): Promise<void> => {
    const response = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions }),
    });
    expect(response.status).toBe(200);
  };

  beforeAll(async () => {
    baseUrl = getBaseUrl();
    const login = await loginAsAdmin();
    adminToken = login.token;

    const permissionResponse = await adminFetch("/rbac/roles/role_admin/permissions");
    expect(permissionResponse.status).toBe(200);
    const permissionData = (await permissionResponse.json()) as { data?: string[] };
    originalAdminPermissions = permissionData.data ?? [];
    expect(originalAdminPermissions.length).toBeGreaterThan(0);
  });

  afterAll(async () => {
    if (!adminToken || originalAdminPermissions.length === 0) {
      return;
    }
    await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: originalAdminPermissions,
      }),
    });
  });

  it("denies unauthenticated access", async () => {
    const response = await fetch(`${baseUrl}/plugin/qa/suites`);
    expect(response.status).toBe(401);
  });

  it("exposes runtime flags including Playwright UI bridge state", async () => {
    const runtime = await authenticatedFetch("/plugin/qa/runtime");
    expect(runtime.status).toBe(200);
    const runtimeData = (await runtime.json()) as {
      data?: {
        aiEnabled?: unknown;
        playwrightUiEnabled?: unknown;
        evidenceStorageMode?: unknown;
        executionIsolationMode?: unknown;
        qaDataScopeMode?: unknown;
        extractionTiming?: unknown;
      };
    };
    expect(typeof runtimeData?.data?.aiEnabled).toBe("boolean");
    expect(typeof runtimeData?.data?.playwrightUiEnabled).toBe("boolean");
    expect(String(runtimeData?.data?.evidenceStorageMode ?? "")).toBe("metadata_only");
    expect(String(runtimeData?.data?.executionIsolationMode ?? "")).toBe("local_worker");
    expect(String(runtimeData?.data?.qaDataScopeMode ?? "")).toBe("global");
    expect(String(runtimeData?.data?.extractionTiming ?? "")).toBe("in_repo_until_v1");
  });

  it("denies access when qa:list permission is missing", async () => {
    const narrowedPermissions = originalAdminPermissions.filter((permission) => !permission.startsWith("qa:"));
    await setAdminPermissions(narrowedPermissions);

    const denied = await adminFetch("/plugin/qa/suites");
    expect(denied.status).toBe(403);

    await setAdminPermissions(originalAdminPermissions);
  });

  it("enforces QA permission matrix across protected endpoints", async () => {
    const scenarios: Array<{
      missingPermission: string;
      method: "GET" | "POST";
      path: string;
      body?: Record<string, unknown>;
    }> = [
      {
        missingPermission: "qa:list",
        method: "GET",
        path: "/plugin/qa/runs",
      },
      {
        missingPermission: "qa:execute",
        method: "POST",
        path: "/plugin/qa/runs",
        body: { suiteId: "qa-suite-core-manual", mode: "manual" },
      },
      {
        missingPermission: "qa:evidence",
        method: "POST",
        path: "/plugin/qa/runs/perm-check/cases/perm-check/evidence",
        body: { type: "note", label: "permission-check", ref: "qa://perm-check" },
      },
      {
        missingPermission: "qa:generate",
        method: "POST",
        path: "/plugin/qa/generate",
        body: { prompt: "permission-check prompt" },
      },
      {
        missingPermission: "qa:run-ai",
        method: "POST",
        path: "/plugin/qa/runs/perm-check/ai/prepare",
        body: { generationJobId: "perm-check" },
      },
      {
        missingPermission: "qa:admin",
        method: "GET",
        path: "/plugin/qa/suites/archived",
      },
    ];

    try {
      for (const scenario of scenarios) {
        const narrowedPermissions = originalAdminPermissions.filter(
          (permission) => permission !== scenario.missingPermission,
        );
        await setAdminPermissions(narrowedPermissions);

        const response = await authenticatedFetch(scenario.path, {
          method: scenario.method,
          body: scenario.body ? JSON.stringify(scenario.body) : undefined,
        });
        expect(response.status).toBe(403);
      }
    } finally {
      await setAdminPermissions(originalAdminPermissions);
    }
  });

  it("creates a run and returns run details", async () => {
    const createRun = await authenticatedFetch("/plugin/qa/runs", {
      method: "POST",
      body: JSON.stringify({
        suiteId: "qa-suite-core-manual",
        mode: "manual",
      }),
    });
    expect(createRun.status).toBe(201);
    const createRunData = await createRun.json();
    runId = String(createRunData?.data?.id ?? "");
    expect(runId.length).toBeGreaterThan(0);

    const detail = await authenticatedFetch(`/plugin/qa/runs/${runId}`);
    expect(detail.status).toBe(200);
    const detailData = await detail.json();
    expect(String(detailData?.data?.run?.id ?? "")).toBe(runId);
    expect(Array.isArray(detailData?.data?.cases)).toBe(true);
    expect(detailData.data.cases.length).toBeGreaterThan(0);

    caseId = String(detailData?.data?.cases?.[0]?.id ?? "");
    stepId = String(detailData?.data?.cases?.[0]?.steps?.[0]?.id ?? "");
    expect(caseId.length).toBeGreaterThan(0);
    expect(stepId.length).toBeGreaterThan(0);
  });

  it("lists markdown-backed suite files with feature metadata", async () => {
    const response = await authenticatedFetch("/plugin/qa/suites/files");
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      data?: Array<{
        suiteId?: string;
        fileName?: string;
        relativePath?: string;
        feature?: string;
      }>;
    };
    expect(Array.isArray(payload.data)).toBe(true);
    expect((payload.data?.length ?? 0) > 0).toBe(true);
    const first = payload.data?.[0];
    expect(String(first?.suiteId ?? "").startsWith("qa_md_suite_")).toBe(true);
    expect(String(first?.fileName ?? "").endsWith(".md")).toBe(true);
    expect(String(first?.relativePath ?? "").includes("docs/qa-cases/")).toBe(true);
    expect(String(first?.feature ?? "").length).toBeGreaterThan(0);
  });

  it("supports admin suite and case CRUD APIs for database-backed content", async () => {
    const createSuite = await authenticatedFetch("/plugin/qa/suites", {
      method: "POST",
      body: JSON.stringify({
        name: "QA Admin CRUD Suite",
        description: "Suite created through admin API coverage.",
        status: "active",
      }),
    });
    expect(createSuite.status).toBe(201);
    const createSuiteData = await createSuite.json();
    adminSuiteId = String(createSuiteData?.data?.id ?? "");
    expect(adminSuiteId.length).toBeGreaterThan(0);
    expect(String(createSuiteData?.data?.name ?? "")).toBe("QA Admin CRUD Suite");

    const updateSuite = await authenticatedFetch(`/plugin/qa/suites/${encodeURIComponent(adminSuiteId)}`, {
      method: "PUT",
      body: JSON.stringify({
        name: "QA Admin CRUD Suite Updated",
        description: "Updated suite metadata",
      }),
    });
    expect(updateSuite.status).toBe(200);
    const updateSuiteData = await updateSuite.json();
    expect(String(updateSuiteData?.data?.name ?? "")).toBe("QA Admin CRUD Suite Updated");

    const createCase = await authenticatedFetch("/plugin/qa/cases", {
      method: "POST",
      body: JSON.stringify({
        suiteId: adminSuiteId,
        title: "Admin CRUD Case",
        useCase: "Validate admin APIs for QA cases",
        expectedResult: "Case is persisted with steps and mapping",
        priority: "high",
        tags: ["@admin", "@qa"],
        playwrightMap: {
          source: "db",
          feature: "qa-admin-crud",
        },
        steps: [
          { text: "Open QA admin section" },
          { text: "Create case from admin endpoint", expectedStepResult: "Case is created" },
        ],
      }),
    });
    expect(createCase.status).toBe(201);
    const createCaseData = await createCase.json();
    adminCaseId = String(createCaseData?.data?.id ?? "");
    expect(adminCaseId.length).toBeGreaterThan(0);
    expect(Number(createCaseData?.data?.steps?.length ?? 0)).toBe(2);

    const updateCase = await authenticatedFetch(`/plugin/qa/cases/${encodeURIComponent(adminCaseId)}`, {
      method: "PUT",
      body: JSON.stringify({
        title: "Admin CRUD Case Updated",
        expectedResult: "Case update endpoint updates fields",
        steps: [{ text: "Run updated step" }],
      }),
    });
    expect(updateCase.status).toBe(200);
    const updateCaseData = await updateCase.json();
    expect(String(updateCaseData?.data?.title ?? "")).toBe("Admin CRUD Case Updated");
    expect(Number(updateCaseData?.data?.steps?.length ?? 0)).toBe(1);

    const updateMapping = await authenticatedFetch(`/plugin/qa/cases/${encodeURIComponent(adminCaseId)}/mapping`, {
      method: "PUT",
      body: JSON.stringify({
        playwrightMap: {
          source: "db",
          generatedSpecPath: "e2e/ui/tests/qa-generated/admin-crud.spec.ts",
          tags: ["@qa-generated", "@admin"],
        },
      }),
    });
    expect(updateMapping.status).toBe(200);
    const updateMappingData = await updateMapping.json();
    expect(String(updateMappingData?.data?.playwrightMap?.generatedSpecPath ?? "")).toContain(
      "qa-generated/admin-crud.spec.ts",
    );

    const listCases = await authenticatedFetch(`/plugin/qa/suites/${encodeURIComponent(adminSuiteId)}/cases`);
    expect(listCases.status).toBe(200);
    const listCasesData = await listCases.json();
    const createdCase = (listCasesData?.data as Array<{ id?: string; title?: string }> | undefined)?.find(
      (entry) => String(entry.id ?? "") === adminCaseId,
    );
    expect(String(createdCase?.title ?? "")).toBe("Admin CRUD Case Updated");
  });

  it("updates step checks and persists case status", async () => {
    const stepUpdate = await authenticatedFetch(`/plugin/qa/runs/${runId}/cases/${caseId}/steps/${stepId}`, {
      method: "PUT",
      body: JSON.stringify({
        checked: true,
      }),
    });
    expect(stepUpdate.status).toBe(200);

    const detail = await authenticatedFetch(`/plugin/qa/runs/${runId}`);
    expect(detail.status).toBe(200);
    const detailData = await detail.json();
    const firstCase = detailData?.data?.cases?.find((item: { id: string }) => item.id === caseId);
    expect(firstCase?.result?.status).toBe("in_progress");
    expect(firstCase?.steps?.[0]?.check?.checked).toBe(true);
  });

  it("persists tester attribution on case update", async () => {
    const update = await authenticatedFetch(`/plugin/qa/runs/${runId}/cases/${caseId}`, {
      method: "PUT",
      body: JSON.stringify({
        status: "in_progress",
        notes: "Tester attribution check",
        testerName: "QA Automation",
      }),
    });
    expect(update.status).toBe(200);

    const detail = await authenticatedFetch(`/plugin/qa/runs/${runId}`);
    expect(detail.status).toBe(200);
    const detailData = await detail.json();
    const firstCase = detailData?.data?.cases?.find((item: { id: string }) => item.id === caseId);
    expect(firstCase?.result?.status).toBe("in_progress");
    expect(firstCase?.result?.testedBy).toBe("QA Automation");
    expect(String(firstCase?.result?.notes ?? "")).toContain("Tester attribution check");
  });

  it("rejects malformed step payload with 400", async () => {
    const response = await authenticatedFetch(`/plugin/qa/runs/${runId}/cases/${caseId}/steps/${stepId}`, {
      method: "PUT",
      body: JSON.stringify({
        checked: "true",
      }),
    });
    expect(response.status).toBe(400);
  });

  it("rejects binary evidence payloads in metadata-only mode", async () => {
    const response = await authenticatedFetch(`/plugin/qa/runs/${runId}/cases/${caseId}/evidence`, {
      method: "POST",
      body: JSON.stringify({
        type: "screenshot",
        label: "Inline binary",
        ref: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA",
      }),
    });
    expect(response.status).toBe(409);
  });

  it("creates and fetches a QA generation job", async () => {
    const create = await authenticatedFetch("/plugin/qa/generate", {
      method: "POST",
      body: JSON.stringify({
        prompt: "Trello -> AI/RAG -> InDesign -> Canto pipeline runs.",
        context: {
          pluginIds: ["integrations", "webhooks"],
          routes: ["/plugins/integrations", "/plugins/webhooks"],
        },
      }),
    });
    expect(create.status).toBe(201);
    const createData = await create.json();
    generationJobId = String(createData?.data?.id ?? "");
    expect(generationJobId.length).toBeGreaterThan(0);
    expect(String(createData?.data?.status ?? "")).toBe("completed");
    expect(Array.isArray(createData?.data?.result?.cases)).toBe(true);

    const detail = await authenticatedFetch(`/plugin/qa/generate/${generationJobId}`);
    expect(detail.status).toBe(200);
    const detailData = await detail.json();
    expect(String(detailData?.data?.id ?? "")).toBe(generationJobId);
    expect(String(detailData?.data?.status ?? "")).toBe("completed");
    expect((detailData?.data?.result?.cases?.length ?? 0) > 0).toBe(true);
  });

  it("generates test artifacts with selected test types", async () => {
    const create = await authenticatedFetch("/plugin/qa/generate/tests", {
      method: "POST",
      body: JSON.stringify({
        prompt: "Plugin settings page should include clear icons and descriptions.",
        testTypes: ["ui_functional", "visual_regression", "accessibility"],
        context: {
          pluginIds: ["settings"],
          routes: ["/settings"],
        },
      }),
    });
    expect(create.status).toBe(201);
    const createData = await create.json();
    expect((createData?.data?.result?.tests?.length ?? 0) > 0).toBe(true);
    expect(Array.isArray(createData?.data?.result?.selectedTestTypes)).toBe(true);
  });

  it("persists model/provider metadata for intelligent review suggestions", async () => {
    const loadExisting = await authenticatedFetch("/plugin/qa/tests/load-existing", {
      method: "POST",
      body: JSON.stringify({
        source: "playwright",
        testTypes: ["ui_functional"],
      }),
    });
    expect(loadExisting.status).toBe(201);
    const loadExistingData = await loadExisting.json();
    const existingJobId = String(loadExistingData?.data?.id ?? "");
    expect(existingJobId.length).toBeGreaterThan(0);

    const intelligentReview = await authenticatedFetch("/plugin/qa/tests/review-intelligent", {
      method: "POST",
      body: JSON.stringify({
        generationJobId: existingJobId,
      }),
    });
    expect(intelligentReview.status).toBe(201);
    const intelligentReviewData = await intelligentReview.json();
    const metadata = intelligentReviewData?.data?.result?.intelligentReview?.metadata as
      | { provider?: string; model?: string; mode?: string }
      | undefined;
    expect(String(metadata?.provider ?? "").length).toBeGreaterThan(0);
    expect(String(metadata?.model ?? "").length).toBeGreaterThan(0);
    expect(["heuristic", "llm", "hybrid"]).toContain(String(metadata?.mode ?? ""));
  });

  it("loads generated tests and prepares AI run", async () => {
    const runtime = await authenticatedFetch("/plugin/qa/runtime");
    expect(runtime.status).toBe(200);
    const runtimeData = (await runtime.json()) as { data?: { executionMode?: unknown } };
    const executionMode = String(runtimeData?.data?.executionMode ?? "stub");

    const createAiRun = await authenticatedFetch("/plugin/qa/runs", {
      method: "POST",
      body: JSON.stringify({
        suiteId: "qa-suite-core-manual",
        mode: "ai",
      }),
    });
    expect(createAiRun.status).toBe(201);
    const createAiRunData = await createAiRun.json();
    aiRunId = String(createAiRunData?.data?.id ?? "");
    expect(aiRunId.length).toBeGreaterThan(0);

    const load = await authenticatedFetch("/plugin/qa/tests/load", {
      method: "POST",
      body: JSON.stringify({
        generationJobId,
        runId: aiRunId,
      }),
    });
    expect(load.status).toBe(201);
    const loadData = await load.json();
    expect(Number(loadData?.data?.loadedCount ?? 0)).toBeGreaterThan(0);

    const prepare = await authenticatedFetch(`/plugin/qa/runs/${aiRunId}/ai/prepare`, {
      method: "POST",
      body: JSON.stringify({
        generationJobId,
        testTypes: ["ui_functional", "integration_e2e"],
      }),
    });
    expect(prepare.status).toBe(201);
    const prepareData = await prepare.json();
    aiExecutionJobId = String(prepareData?.data?.executionJobId ?? "");
    expect(String(prepareData?.data?.status ?? "")).toBe("prepared");
    expect(Number(prepareData?.data?.loadedCount ?? 0)).toBeGreaterThan(0);

    const execute = await authenticatedFetch(`/plugin/qa/runs/${aiRunId}/ai/execute`, {
      method: "POST",
      body: JSON.stringify({
        executionJobId: String(prepareData?.data?.executionJobId ?? ""),
      }),
    });
    expect(execute.status).toBe(202);
    const executeData = await execute.json();
    expect(String(executeData?.data?.status ?? "")).toBe("running");

    let lastStatus = "running";
    let lastReportRef = "";
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const status = await authenticatedFetch(
        `/plugin/qa/runs/${aiRunId}/ai/executions/${encodeURIComponent(String(prepareData?.data?.executionJobId ?? ""))}`,
      );
      expect(status.status).toBe(200);
      const statusData = await status.json();
      lastStatus = String(statusData?.data?.status ?? "");
      lastReportRef = String(statusData?.data?.reportRef ?? "");
      if (lastStatus === "completed" || lastStatus === "failed") {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    aiExecutionLastStatus = lastStatus;
    if (executionMode === "stub") {
      expect(lastStatus).toBe("completed");
      expect(lastReportRef.length).toBeGreaterThan(0);
      return;
    }
    expect(["running", "completed", "failed"]).toContain(lastStatus);
    if (lastStatus === "completed") {
      expect(lastReportRef.length).toBeGreaterThan(0);
    }
  }, 90000);

  it("imports and reads Playwright artifacts for a run", async () => {
    expect(aiRunId.length).toBeGreaterThan(0);
    const importedExecutionId = aiExecutionJobId || `ai_exec_import_${Date.now().toString(36)}`;

    const importResponse = await authenticatedFetch(`/plugin/qa/runs/${aiRunId}/playwright/import`, {
      method: "POST",
      body: JSON.stringify({
        executionJobId: importedExecutionId,
        status: "completed",
        playwrightCommand: "npm --prefix e2e/ui run test",
        reportRef: `qa://playwright/${aiRunId}/${importedExecutionId}/report.json`,
        traceRef: `qa://playwright/${aiRunId}/${importedExecutionId}/trace.zip`,
        videoRef: `qa://playwright/${aiRunId}/${importedExecutionId}/video.webm`,
      }),
    });
    expect(importResponse.status).toBe(201);
    const importData = await importResponse.json();
    expect(String(importData?.data?.id ?? "")).toBe(importedExecutionId);
    expect(String(importData?.data?.status ?? "")).toBe("completed");

    const artifactsResponse = await authenticatedFetch(
      `/plugin/qa/runs/${aiRunId}/playwright/artifacts?executionJobId=${encodeURIComponent(importedExecutionId)}`,
    );
    expect(artifactsResponse.status).toBe(200);
    const artifactsData = await artifactsResponse.json();
    expect(String(artifactsData?.data?.executionJobId ?? "")).toBe(importedExecutionId);
    expect(String(artifactsData?.data?.artifacts?.reportRef ?? "").includes("/report.json")).toBe(true);
    expect(String(artifactsData?.data?.artifacts?.traceRef ?? "").includes("/trace.zip")).toBe(true);
    expect(String(artifactsData?.data?.artifacts?.videoRef ?? "").includes("/video.webm")).toBe(true);
  });

  it("rejects malformed generation payload with 400", async () => {
    const response = await authenticatedFetch("/plugin/qa/generate", {
      method: "POST",
      body: JSON.stringify({
        prompt: "",
      }),
    });
    expect(response.status).toBe(400);
  });

  it("finalizes run and emits QA activity logs", async () => {
    const evidence = await authenticatedFetch(`/plugin/qa/runs/${runId}/cases/${caseId}/evidence`, {
      method: "POST",
      body: JSON.stringify({
        type: "note",
        label: "Manual check",
        ref: "qa://manual/check-1",
      }),
    });
    expect(evidence.status).toBe(201);

    const finalize = await authenticatedFetch(`/plugin/qa/runs/${runId}/finalize`, {
      method: "POST",
      body: JSON.stringify({
        testerName: "QA Automation",
        notes: "Finalize with tester attribution",
      }),
    });
    expect(finalize.status).toBe(200);
    const finalizeData = await finalize.json();
    expect(String(finalizeData?.data?.completedAt ?? "").length).toBeGreaterThan(0);
    expect(String(finalizeData?.data?.testedBy ?? "")).toBe("QA Automation");

    const reportJson = await authenticatedFetch(`/plugin/qa/runs/${runId}/report?format=json`);
    expect(reportJson.status).toBe(200);
    const reportJsonData = (await reportJson.json()) as {
      data?: { format?: string; report?: { run?: { id?: string } } };
    };
    expect(String(reportJsonData?.data?.format ?? "")).toBe("json");
    expect(String(reportJsonData?.data?.report?.run?.id ?? "")).toBe(runId);

    const reportMarkdown = await authenticatedFetch(`/plugin/qa/runs/${runId}/report?format=markdown`);
    expect(reportMarkdown.status).toBe(200);
    const reportMarkdownData = (await reportMarkdown.json()) as {
      data?: { format?: string; markdown?: string };
    };
    expect(String(reportMarkdownData?.data?.format ?? "")).toBe("markdown");
    expect(String(reportMarkdownData?.data?.markdown ?? "").includes("# QA Manual Run Report")).toBe(true);

    const logs = await authenticatedFetch("/logs?source=plugin.qa-runner&limit=200");
    expect(logs.status).toBe(200);
    const logsData = await logs.json();
    const messages = new Set(
      (logsData?.data as Array<{ message?: string }> | undefined)?.map((entry) =>
        String(entry.message ?? ""),
      ) ?? [],
    );

    expect(messages.has("qa.run.created")).toBe(true);
    expect(messages.has("qa.step.toggled")).toBe(true);
    expect(messages.has("qa.evidence.attached")).toBe(true);
    expect(messages.has("qa.run.finalized")).toBe(true);
    expect(messages.has("qa.generation.completed")).toBe(true);
    expect(messages.has("qa.generation.tests.completed")).toBe(true);
    expect(messages.has("qa.tests.loaded")).toBe(true);
    expect(messages.has("qa.ai.prepared")).toBe(true);
    if (aiExecutionJobId) {
      const executionStatus = await authenticatedFetch(
        `/plugin/qa/runs/${aiRunId}/ai/executions/${encodeURIComponent(aiExecutionJobId)}`,
      );
      if (executionStatus.status === 200) {
        const statusData = await executionStatus.json();
        aiExecutionLastStatus = String(statusData?.data?.status ?? aiExecutionLastStatus);
      }
    }
    if (aiExecutionLastStatus === "completed" || aiExecutionLastStatus === "failed") {
      expect(messages.has("qa.ai.executed") || messages.has("qa.playwright.imported")).toBe(true);
    }
  });
});
