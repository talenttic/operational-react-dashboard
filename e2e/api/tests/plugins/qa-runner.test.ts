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
    const runtimeData = (await runtime.json()) as { data?: { aiEnabled?: unknown; playwrightUiEnabled?: unknown } };
    expect(typeof runtimeData?.data?.aiEnabled).toBe("boolean");
    expect(typeof runtimeData?.data?.playwrightUiEnabled).toBe("boolean");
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

  it("rejects malformed step payload with 400", async () => {
    const response = await authenticatedFetch(`/plugin/qa/runs/${runId}/cases/${caseId}/steps/${stepId}`, {
      method: "PUT",
      body: JSON.stringify({
        checked: "true",
      }),
    });
    expect(response.status).toBe(400);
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
    });
    expect(finalize.status).toBe(200);
    const finalizeData = await finalize.json();
    expect(String(finalizeData?.data?.completedAt ?? "").length).toBeGreaterThan(0);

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
      expect(messages.has("qa.ai.executed")).toBe(true);
    }
  });
});
