import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("Audit & Compliance Center Plugin API", () => {
  let adminToken = "";
  let baseUrl = "";
  let originalAdminPermissions: string[] = [];
  let originalUserPermissions: string[] = [];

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

    const adminPermsResponse = await adminFetch("/rbac/roles/role_admin/permissions");
    expect(adminPermsResponse.status).toBe(200);
    const adminPermsData = (await adminPermsResponse.json()) as { data?: string[] };
    originalAdminPermissions = adminPermsData.data ?? [];
    expect(originalAdminPermissions.length).toBeGreaterThan(0);

    const userPermsResponse = await adminFetch("/rbac/roles/role_user/permissions");
    expect(userPermsResponse.status).toBe(200);
    const userPermsData = (await userPermsResponse.json()) as { data?: string[] };
    originalUserPermissions = userPermsData.data ?? [];

    // Touch RBAC permissions to ensure at least one RBAC audit event exists for domain filter checks.
    const touchRbacResponse = await adminFetch("/rbac/roles/role_user/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: originalUserPermissions,
      }),
    });
    expect(touchRbacResponse.status).toBe(200);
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

    await adminFetch("/rbac/roles/role_user/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: originalUserPermissions,
      }),
    });
  });

  it("returns filtered compliance events with stable contract shape", async () => {
    const response = await authenticatedFetch("/plugin/compliance/events?domain=rbac&limit=50");
    expect(response.status).toBe(200);

    const data = (await response.json()) as {
      data?: {
        items?: Array<{
          id: string;
          timestamp: string;
          domain: string;
          action: string;
          status: string;
          source: string;
        }>;
      };
    };
    const items = data.data?.items ?? [];
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.id.length).toBeGreaterThan(0);
      expect(item.timestamp.length).toBeGreaterThan(0);
      expect(item.domain).toBe("rbac");
      expect(item.action.length).toBeGreaterThan(0);
      expect(item.status === "success" || item.status === "failure").toBe(true);
      expect(item.source).toBe("rbac_audit");
    }
  });

  it("returns control status list", async () => {
    const response = await authenticatedFetch("/plugin/compliance/controls?limit=20");
    expect(response.status).toBe(200);
    const data = (await response.json()) as {
      data?: {
        items?: Array<{ id: string; name: string; status: string; detail: string; lastCheckedAt: string }>;
      };
    };
    const items = data.data?.items ?? [];
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((item) => item.id === "ctrl-rbac-audit-stream")).toBe(true);
  });

  it("creates compliance export metadata record", async () => {
    const response = await authenticatedFetch("/plugin/compliance/reports/export", {
      method: "POST",
      body: JSON.stringify({
        format: "json",
        filters: {
          domain: "rbac",
          query: "rbac",
        },
        rowCount: 12,
      }),
    });
    expect(response.status).toBe(201);
    const data = await response.json();
    expect(String(data?.data?.id ?? "")).toContain("compliance_report_");
    expect(String(data?.data?.format ?? "")).toBe("json");
    expect(String(data?.data?.fileRef ?? "")).toContain("compliance://reports/");
    expect(Number(data?.data?.rowCount ?? -1)).toBe(12);
  });

  it("enforces authz deny/allow on compliance list/export permissions", async () => {
    const restrictedPermissions = originalAdminPermissions.filter(
      (permission) => permission !== "compliance:list" && permission !== "compliance:export",
    );
    const updateResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: restrictedPermissions,
      }),
    });
    expect(updateResponse.status).toBe(200);

    const denyChecks = await Promise.all([
      adminFetch("/plugin/compliance/events?limit=5"),
      adminFetch("/plugin/compliance/controls"),
      adminFetch("/plugin/compliance/reports/export", {
        method: "POST",
        body: JSON.stringify({ format: "csv", filters: {}, rowCount: 0 }),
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

    const allowResponse = await adminFetch("/plugin/compliance/events?limit=5");
    expect(allowResponse.status).toBe(200);
  });
});
