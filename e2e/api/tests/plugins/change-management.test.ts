import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("Change Management Plugin API", () => {
  let requestId = "";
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

  it("creates and lists draft change requests", async () => {
    const windowsResponse = await authenticatedFetch("/plugin/change-management/windows");
    expect(windowsResponse.status).toBe(200);
    const windowsData = (await windowsResponse.json()) as { data?: Array<{ id: string }> };
    const maintenanceWindowId = windowsData.data?.[0]?.id ?? null;

    const createResponse = await authenticatedFetch("/plugin/change-management/requests", {
      method: "POST",
      body: JSON.stringify({
        title: "E2E Change Request",
        summary: "Patch runtime env profile",
        owner: "platform-team",
        riskScore: 42,
        maintenanceWindowId,
      }),
    });
    expect(createResponse.status).toBe(201);
    const createData = await createResponse.json();
    requestId = String(createData?.data?.id ?? "");
    expect(requestId.length).toBeGreaterThan(0);
    expect(createData?.data?.status).toBe("draft");

    const listResponse = await authenticatedFetch("/plugin/change-management/requests?status=draft");
    expect(listResponse.status).toBe(200);
    const listData = await listResponse.json();
    expect(Array.isArray(listData.data)).toBe(true);
    expect(listData.data.some((item: { id: string }) => item.id === requestId)).toBe(true);
  });

  it("enforces lifecycle transitions and deploy state machine", async () => {
    const submitResponse = await authenticatedFetch(
      `/plugin/change-management/requests/${encodeURIComponent(requestId)}/submit`,
      { method: "POST" },
    );
    expect(submitResponse.status).toBe(200);
    const submitData = await submitResponse.json();
    expect(submitData?.data?.status).toBe("submitted");

    const deployResponse = await authenticatedFetch(
      `/plugin/change-management/requests/${encodeURIComponent(requestId)}/deploy`,
      { method: "POST" },
    );
    expect(deployResponse.status).toBe(200);
    const deployData = await deployResponse.json();
    expect(deployData?.data?.status).toBe("deployed");

    const invalidSubmit = await authenticatedFetch(
      `/plugin/change-management/requests/${encodeURIComponent(requestId)}/submit`,
      { method: "POST" },
    );
    expect(invalidSubmit.status).toBe(409);
  });

  it("denies deploy endpoint when changes:deploy permission is removed", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => permission !== "changes:deploy");
    const updateResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updateResponse.status).toBe(200);

    const response = await adminFetch(
      `/plugin/change-management/requests/${encodeURIComponent(requestId)}/deploy`,
      { method: "POST" },
    );
    expect(response.status).toBe(403);

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);
  });

  it("denies all endpoints when change permissions are removed and restores allow", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => !permission.startsWith("changes:"));
    const updateResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updateResponse.status).toBe(200);

    const denyChecks = await Promise.all([
      adminFetch("/plugin/change-management/requests"),
      adminFetch("/plugin/change-management/windows"),
      adminFetch("/plugin/change-management/requests", {
        method: "POST",
        body: JSON.stringify({
          title: "Denied Request",
          summary: "Denied summary",
          owner: "ops",
        }),
      }),
      adminFetch(`/plugin/change-management/requests/${encodeURIComponent(requestId)}/submit`, { method: "POST" }),
      adminFetch(`/plugin/change-management/requests/${encodeURIComponent(requestId)}/deploy`, { method: "POST" }),
    ]);

    for (const response of denyChecks) {
      expect(response.status).toBe(403);
    }

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);

    const allowResponse = await adminFetch("/plugin/change-management/requests");
    expect(allowResponse.status).toBe(200);
  });
});
