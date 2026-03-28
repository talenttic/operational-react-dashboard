import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("Approval Workflows Plugin API", () => {
  let adminToken = "";
  let adminUserId = "";
  let baseUrl = "";
  let originalAdminPermissions: string[] = [];
  let workflowId = "";
  let requestId = "";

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
    adminUserId = login.user.id;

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

  it("creates workflow and request and completes approval chain", async () => {
    const workflowResponse = await authenticatedFetch("/plugin/approval-workflows/workflows", {
      method: "POST",
      body: JSON.stringify({
        name: `E2E Approval Workflow ${Date.now()}`,
        description: "Workflow for approval chain validation",
        approvers: [adminUserId],
        conditions: { resourceType: "ai_workflow_dispatch", action: "dispatch" },
      }),
    });
    expect(workflowResponse.status).toBe(201);
    const workflowData = await workflowResponse.json();
    workflowId = String(workflowData?.data?.id ?? "");
    expect(workflowId.length).toBeGreaterThan(0);

    const requestResponse = await authenticatedFetch("/plugin/approval-workflows/requests", {
      method: "POST",
      body: JSON.stringify({
        workflowId,
        resourceType: "ai_workflow_dispatch",
        resourceId: "wf-e2e-approval",
        action: "dispatch",
        metadata: { note: "approval request" },
      }),
    });
    expect(requestResponse.status).toBe(201);
    const requestData = await requestResponse.json();
    requestId = String(requestData?.data?.id ?? "");
    expect(requestId.length).toBeGreaterThan(0);
    expect(String(requestData?.data?.status ?? "")).toBe("pending");

    const decisionResponse = await authenticatedFetch(`/plugin/approval-workflows/requests/${requestId}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "approve", comments: "approved in e2e" }),
    });
    expect(decisionResponse.status).toBe(200);
    const decisionData = await decisionResponse.json();
    expect(String(decisionData?.data?.status ?? "")).toBe("approved");

    const duplicateDecisionResponse = await authenticatedFetch(
      `/plugin/approval-workflows/requests/${requestId}/decision`,
      {
        method: "POST",
        body: JSON.stringify({ decision: "approve", comments: "duplicate" }),
      },
    );
    expect(duplicateDecisionResponse.status).toBe(409);
  });

  it("denies decision when approvals:decide permission is removed", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => permission !== "approvals:decide");
    const updatePermissionsResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updatePermissionsResponse.status).toBe(200);

    const denyResponse = await adminFetch(`/plugin/approval-workflows/requests/${requestId}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "reject", comments: "should be denied" }),
    });
    expect(denyResponse.status).toBe(403);

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);
  });

  it("denies policy hook read when approvals:read permission is removed", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => permission !== "approvals:read");
    const updatePermissionsResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updatePermissionsResponse.status).toBe(200);

    const denyResponse = await adminFetch("/plugin/approval-workflows/policy-hook");
    expect(denyResponse.status).toBe(403);

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);
  });

  it("exposes policy hook descriptor for approval workflows", async () => {
    const response = await authenticatedFetch("/plugin/approval-workflows/policy-hook");
    expect(response.status).toBe(200);
    const data = (await response.json()) as {
      ok?: boolean;
      data?: {
        enabled?: boolean;
        evaluateEndpoint?: string;
        targetPluginRoute?: string;
        defaultOutcome?: string;
        supportedResources?: string[];
        supportedActions?: string[];
      };
    };
    expect(data.ok).toBe(true);
    expect(data.data?.enabled).toBe(true);
    expect(data.data?.evaluateEndpoint).toBe("/plugin/policy-engine/evaluate");
    expect(data.data?.targetPluginRoute).toBe("/plugins/policy-engine");
    expect(data.data?.defaultOutcome).toBe("require_approval");
    expect(Array.isArray(data.data?.supportedResources)).toBe(true);
    expect(Array.isArray(data.data?.supportedActions)).toBe(true);
  });
});
