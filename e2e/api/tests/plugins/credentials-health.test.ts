import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("Credentials Health Plugin API", () => {
  let expiringItemId = "";
  let expiredItemId = "";
  let staleRotationItemId = "";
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
      body: JSON.stringify({
        permissions: originalAdminPermissions,
      }),
    });
  });

  it("stores metadata only and ignores secret-like payload fields", async () => {
    const expiresSoon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const response = await authenticatedFetch("/plugin/credentials/items", {
      method: "POST",
      body: JSON.stringify({
        name: `E2E Credentials Soon ${Date.now()}`,
        provider: "trello",
        owner: "team-ops",
        expiresAt: expiresSoon,
        rotationIntervalDays: 30,
        notes: "test metadata",
        secretValue: "should-not-be-stored",
        apiKey: "also-should-not-be-stored",
      }),
    });

    expect(response.status).toBe(201);
    const createData = await response.json();
    expiringItemId = String(createData?.data?.id ?? "");
    expect(expiringItemId.length).toBeGreaterThan(0);
    expect(createData?.data?.secretValue).toBeUndefined();
    expect(createData?.data?.apiKey).toBeUndefined();
  });

  it("calculates expired, expiring-soon, and stale-rotation statuses", async () => {
    const expiredResponse = await authenticatedFetch("/plugin/credentials/items", {
      method: "POST",
      body: JSON.stringify({
        name: `E2E Credentials Expired ${Date.now()}`,
        provider: "indesign",
        owner: "team-design",
        expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        rotationIntervalDays: 90,
      }),
    });
    expect(expiredResponse.status).toBe(201);
    const expiredData = await expiredResponse.json();
    expiredItemId = String(expiredData?.data?.id ?? "");
    expect(expiredItemId.length).toBeGreaterThan(0);

    const staleResponse = await authenticatedFetch("/plugin/credentials/items", {
      method: "POST",
      body: JSON.stringify({
        name: `E2E Credentials Stale ${Date.now()}`,
        provider: "canto",
        owner: "team-assets",
        lastRotatedAt: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString(),
        rotationIntervalDays: 30,
      }),
    });
    expect(staleResponse.status).toBe(201);
    const staleData = await staleResponse.json();
    staleRotationItemId = String(staleData?.data?.id ?? "");
    expect(staleRotationItemId.length).toBeGreaterThan(0);

    const healthResponse = await authenticatedFetch("/plugin/credentials/health");
    expect(healthResponse.status).toBe(200);
    const healthData = (await healthResponse.json()) as {
      data?: {
        summary: {
          expiringSoon: number;
          expired: number;
          staleRotation: number;
        };
        items: Array<{ id: string; status: string }>;
      };
    };

    const items = healthData?.data?.items ?? [];
    const byId = new Map(items.map((item) => [item.id, item.status]));

    expect(byId.get(expiringItemId)).toBe("expiring_soon");
    expect(byId.get(expiredItemId)).toBe("expired");
    expect(byId.get(staleRotationItemId)).toBe("stale_rotation");
    expect((healthData?.data?.summary.expiringSoon ?? 0)).toBeGreaterThanOrEqual(1);
    expect((healthData?.data?.summary.expired ?? 0)).toBeGreaterThanOrEqual(1);
    expect((healthData?.data?.summary.staleRotation ?? 0)).toBeGreaterThanOrEqual(1);
  });

  it("updates existing item metadata", async () => {
    const response = await authenticatedFetch(`/plugin/credentials/items/${encodeURIComponent(expiringItemId)}`, {
      method: "PUT",
      body: JSON.stringify({
        owner: "team-security",
        notes: "rotation tracked by secops",
      }),
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data?.data?.owner).toBe("team-security");
    expect(data?.data?.notes).toBe("rotation tracked by secops");
  });

  it("denies access when credentials permissions are removed", async () => {
    const restrictedPermissions = originalAdminPermissions.filter(
      (permission) => permission !== "credentials:list" && permission !== "credentials:update",
    );

    const updateResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: restrictedPermissions,
      }),
    });
    expect(updateResponse.status).toBe(200);

    const denyChecks = await Promise.all([
      adminFetch("/plugin/credentials/health"),
      adminFetch("/plugin/credentials/items", {
        method: "POST",
        body: JSON.stringify({
          name: "Denied Credential",
          provider: "trello",
          owner: "ops",
        }),
      }),
      adminFetch(`/plugin/credentials/items/${encodeURIComponent(expiringItemId)}`, {
        method: "PUT",
        body: JSON.stringify({ owner: "should-fail" }),
      }),
    ]);
    for (const response of denyChecks) {
      expect(response.status).toBe(403);
    }

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: originalAdminPermissions,
      }),
    });
    expect(restoreResponse.status).toBe(200);

    const allowResponse = await adminFetch("/plugin/credentials/health");
    expect(allowResponse.status).toBe(200);
  });
});
