import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("Cronjob Orchestrator Plugin API", () => {
  let jobId = "";
  let runId = "";
  let adminToken = "";
  let baseUrl = "";
  let originalAdminPermissions: string[] = [];

  const adminFetch = async (path: string, options: RequestInit = {}) =>
    fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        ...options.headers,
      },
    });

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
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
  });

  it("creates cron job and validates scheduler next-fire contract", async () => {
    const createResponse = await authenticatedFetch("/plugin/cronjobs/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "E2E Cron Job",
        targetPath: "/plugin/integrations/connectors",
        scheduleType: "cron",
        cronExpression: "*/10 * * * *",
        timezone: "UTC",
        retryLimit: 2,
      }),
    });
    expect(createResponse.status).toBe(201);
    const createData = await createResponse.json();
    jobId = String(createData?.data?.id ?? "");
    expect(jobId.length).toBeGreaterThan(0);
    const nextRunAt = String(createData?.data?.nextRunAt ?? "");
    expect(nextRunAt.length).toBeGreaterThan(0);
    expect(Date.parse(nextRunAt)).toBeGreaterThan(Date.now());

    const listResponse = await authenticatedFetch("/plugin/cronjobs/jobs");
    expect(listResponse.status).toBe(200);
    const listData = await listResponse.json();
    expect(Array.isArray(listData.data)).toBe(true);
    expect(listData.data.some((item: { id: string }) => item.id === jobId)).toBe(true);
  });

  it("updates cron job settings and keeps schedule valid", async () => {
    const updateResponse = await authenticatedFetch(`/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}`, {
      method: "PUT",
      body: JSON.stringify({
        scheduleType: "interval",
        intervalMinutes: 20,
        timezone: "UTC",
        enabled: true,
      }),
    });
    expect(updateResponse.status).toBe(200);
    const updateData = await updateResponse.json();
    expect(updateData?.data?.scheduleType).toBe("interval");
    expect(Number(updateData?.data?.intervalMinutes ?? 0)).toBe(20);
    expect(Date.parse(String(updateData?.data?.nextRunAt ?? ""))).toBeGreaterThan(Date.now());
  });

  it("supports manual run, idempotency, run history, and dead-letter behavior", async () => {
    const runResponse = await authenticatedFetch(`/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}/run`, {
      method: "POST",
      body: JSON.stringify({
        fireWindow: "2026-03-27T00:00",
      }),
    });
    expect(runResponse.status).toBe(201);
    const runData = await runResponse.json();
    runId = String(runData?.data?.id ?? "");
    expect(runId.length).toBeGreaterThan(0);
    expect(runData?.data?.status).toBe("succeeded");

    const dedupeResponse = await authenticatedFetch(`/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}/run`, {
      method: "POST",
      body: JSON.stringify({
        fireWindow: "2026-03-27T00:00",
      }),
    });
    expect(dedupeResponse.status).toBe(200);
    const dedupeData = await dedupeResponse.json();
    expect(dedupeData?.deduplicated).toBe(true);
    expect(String(dedupeData?.data?.id ?? "")).toBe(runId);

    const failedResponse = await authenticatedFetch(`/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}/run`, {
      method: "POST",
      body: JSON.stringify({
        fireWindow: "2026-03-27T00:01",
        simulateFailure: true,
        retryAttempt: 1,
      }),
    });
    expect(failedResponse.status).toBe(201);
    const failedData = await failedResponse.json();
    expect(failedData?.data?.status).toBe("failed");

    const deadLetterResponse = await authenticatedFetch(`/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}/run`, {
      method: "POST",
      body: JSON.stringify({
        fireWindow: "2026-03-27T00:02",
        simulateFailure: true,
        retryAttempt: 3,
      }),
    });
    expect(deadLetterResponse.status).toBe(201);
    const deadLetterData = await deadLetterResponse.json();
    expect(deadLetterData?.data?.status).toBe("dead_letter");

    const runsResponse = await authenticatedFetch(`/plugin/cronjobs/runs?jobId=${encodeURIComponent(jobId)}`);
    expect(runsResponse.status).toBe(200);
    const runsData = await runsResponse.json();
    expect(Array.isArray(runsData.data)).toBe(true);
    expect(runsData.data.some((item: { status: string }) => item.status === "dead_letter")).toBe(true);

    const runDetailResponse = await authenticatedFetch(`/plugin/cronjobs/runs/${encodeURIComponent(runId)}`);
    expect(runDetailResponse.status).toBe(200);
    const runDetailData = await runDetailResponse.json();
    expect(runDetailData?.data?.id).toBe(runId);
  });

  it("enforces authz deny/allow for cron management and run actions", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => !permission.startsWith("cronjobs:"));
    const updateResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updateResponse.status).toBe(200);

    const denyChecks = await Promise.all([
      adminFetch("/plugin/cronjobs/jobs"),
      adminFetch("/plugin/cronjobs/jobs", {
        method: "POST",
        body: JSON.stringify({
          name: "Denied Cron",
          targetPath: "/plugin/health",
          scheduleType: "interval",
          intervalMinutes: 5,
          timezone: "UTC",
        }),
      }),
      adminFetch(`/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}`, {
        method: "PUT",
        body: JSON.stringify({ enabled: false }),
      }),
      adminFetch(`/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}/run`, { method: "POST", body: JSON.stringify({}) }),
      adminFetch("/plugin/cronjobs/runs"),
      adminFetch(`/plugin/cronjobs/runs/${encodeURIComponent(runId)}`),
    ]);
    for (const response of denyChecks) {
      expect(response.status).toBe(403);
    }

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);

    const allowResponse = await adminFetch("/plugin/cronjobs/jobs");
    expect(allowResponse.status).toBe(200);
  });
});
