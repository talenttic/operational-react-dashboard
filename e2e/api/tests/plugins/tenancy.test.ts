import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("Tenancy Plugin API", () => {
  let baseUrl = "";
  let adminToken = "";
  let originalAdminPermissions: string[] = [];
  let tenantId = "";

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

  it("creates and updates tenants, then lists scoped environments", async () => {
    const suffix = Date.now();
    const createResponse = await authenticatedFetch("/plugin/tenancy/tenants", {
      method: "POST",
      body: JSON.stringify({
        name: `E2E Tenant ${suffix}`,
        slug: `e2e-tenant-${suffix}`,
        status: "active",
      }),
    });
    expect(createResponse.status).toBe(201);
    const created = (await createResponse.json()) as { data?: { id?: string } };
    tenantId = String(created.data?.id ?? "");
    expect(tenantId.length).toBeGreaterThan(0);

    const updateResponse = await authenticatedFetch(`/plugin/tenancy/tenants/${encodeURIComponent(tenantId)}`, {
      method: "PUT",
      body: JSON.stringify({
        status: "inactive",
      }),
    });
    expect(updateResponse.status).toBe(200);
    const updated = (await updateResponse.json()) as { data?: { status?: string } };
    expect(updated.data?.status).toBe("inactive");

    const listResponse = await authenticatedFetch("/plugin/tenancy/tenants");
    expect(listResponse.status).toBe(200);
    const listed = (await listResponse.json()) as { data?: Array<{ id: string }> };
    expect(Array.isArray(listed.data)).toBe(true);
    expect(listed.data?.some((tenant) => tenant.id === tenantId)).toBe(true);

    const defaultEnvResponse = await authenticatedFetch("/plugin/tenancy/environments?tenantId=tenant_default");
    expect(defaultEnvResponse.status).toBe(200);
    const defaultEnvs = (await defaultEnvResponse.json()) as {
      data?: Array<{ tenantId: string; environmentType: string }>;
    };
    expect(Array.isArray(defaultEnvs.data)).toBe(true);
    expect(defaultEnvs.data?.every((environment) => environment.tenantId === "tenant_default")).toBe(true);
    expect(defaultEnvs.data?.some((environment) => environment.environmentType === "production")).toBe(true);
  });

  it("denies tenant listing when tenancy:list permission is removed", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => permission !== "tenancy:list");
    const updatePermissionsResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updatePermissionsResponse.status).toBe(200);

    const denyResponse = await adminFetch("/plugin/tenancy/tenants");
    expect(denyResponse.status).toBe(403);

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);
  });

  it("denies tenant create when tenancy:update permission is removed", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => permission !== "tenancy:update");
    const updatePermissionsResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updatePermissionsResponse.status).toBe(200);

    const denyResponse = await adminFetch("/plugin/tenancy/tenants", {
      method: "POST",
      body: JSON.stringify({
        name: "Denied Tenant",
        slug: `denied-tenant-${Date.now()}`,
      }),
    });
    expect(denyResponse.status).toBe(403);

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);
  });
});
