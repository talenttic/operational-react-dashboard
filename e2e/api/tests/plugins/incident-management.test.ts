import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("Incident Management Plugin API", () => {
  let baseUrl = "";
  let adminToken = "";
  let incidentId = "";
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

  it("creates and lists incidents via /plugin/incidents", async () => {
    const createResponse = await authenticatedFetch("/plugin/incidents/incidents", {
      method: "POST",
      body: JSON.stringify({
        title: "E2E Incident",
        description: "Incident seeded from e2e",
        severity: "high",
        owner: "team-oncall",
        slaDueAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
    });

    expect(createResponse.status).toBe(201);
    const createData = await createResponse.json();
    incidentId = String(createData?.data?.id ?? "");
    expect(incidentId.length).toBeGreaterThan(0);
    expect(createData?.data?.status).toBe("open");
    expect(createData?.data?.assigneeId).toBe("team-oncall");

    const listResponse = await authenticatedFetch("/plugin/incidents/incidents?status=open&limit=20");
    expect(listResponse.status).toBe(200);
    const listData = await listResponse.json();
    expect(Array.isArray(listData.data)).toBe(true);
    expect(listData.data.some((item: { id: string }) => item.id === incidentId)).toBe(true);
  });

  it("supports update, assign, and resolve lifecycle transitions", async () => {
    const updateResponse = await authenticatedFetch(`/plugin/incidents/incidents/${encodeURIComponent(incidentId)}`, {
      method: "PUT",
      body: JSON.stringify({ status: "investigating", severity: "critical" }),
    });
    expect(updateResponse.status).toBe(200);
    const updateData = await updateResponse.json();
    expect(updateData?.data?.status).toBe("investigating");

    const assignResponse = await authenticatedFetch(
      `/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/assign`,
      {
        method: "POST",
        body: JSON.stringify({ assigneeId: "incident-commander", reason: "handoff" }),
      },
    );
    expect(assignResponse.status).toBe(200);
    const assignData = await assignResponse.json();
    expect(assignData?.data?.assigneeId).toBe("incident-commander");

    const resolveResponse = await authenticatedFetch(
      `/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/resolve`,
      {
        method: "POST",
        body: JSON.stringify({ resolutionSummary: "Mitigated and verified" }),
      },
    );
    expect(resolveResponse.status).toBe(200);
    const resolveData = await resolveResponse.json();
    expect(resolveData?.data?.status).toBe("resolved");

    const invalidResolveResponse = await authenticatedFetch(
      `/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/resolve`,
      {
        method: "POST",
        body: JSON.stringify({ resolutionSummary: "double resolve should fail" }),
      },
    );
    expect(invalidResolveResponse.status).toBe(409);
  });

  it("returns timeline artifacts for comments, assignments, and status changes", async () => {
    const commentResponse = await authenticatedFetch(
      `/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/comments`,
      {
        method: "POST",
        body: JSON.stringify({ content: "Post-resolution note for timeline check" }),
      },
    );
    expect(commentResponse.status).toBe(201);

    const comments = await authenticatedFetch(`/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/comments`);
    expect(comments.status).toBe(200);
    const commentsData = await comments.json();
    expect(Array.isArray(commentsData.data)).toBe(true);
    expect(commentsData.data.length).toBeGreaterThan(0);

    const assignments = await authenticatedFetch(
      `/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/assignments`,
    );
    expect(assignments.status).toBe(200);
    const assignmentsData = await assignments.json();
    expect(Array.isArray(assignmentsData.data)).toBe(true);
    expect(assignmentsData.data.length).toBeGreaterThan(0);

    const statusChanges = await authenticatedFetch(
      `/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/status-changes`,
    );
    expect(statusChanges.status).toBe(200);
    const statusChangesData = await statusChanges.json();
    expect(Array.isArray(statusChangesData.data)).toBe(true);
    expect(statusChangesData.data.length).toBeGreaterThan(0);
  });

  it("denies incident endpoints when incident permissions are removed and restores allow", async () => {
    const restrictedPermissions = originalAdminPermissions.filter(
      (permission) => !permission.startsWith("incidents:"),
    );
    const updateResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: restrictedPermissions }),
    });
    expect(updateResponse.status).toBe(200);

    const denyChecks = await Promise.all([
      adminFetch("/plugin/incidents/incidents"),
      adminFetch("/plugin/incidents/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: "Denied Incident",
          description: "denied",
          severity: "low",
          owner: "team-denied",
        }),
      }),
      adminFetch(`/plugin/incidents/incidents/${encodeURIComponent(incidentId)}`, {
        method: "PUT",
        body: JSON.stringify({ status: "investigating" }),
      }),
      adminFetch(`/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/assign`, {
        method: "POST",
        body: JSON.stringify({ assigneeId: "x" }),
      }),
      adminFetch(`/plugin/incidents/incidents/${encodeURIComponent(incidentId)}/resolve`, {
        method: "POST",
        body: JSON.stringify({ resolutionSummary: "x" }),
      }),
    ]);

    for (const response of denyChecks) {
      expect(response.status).toBe(403);
    }

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions: originalAdminPermissions }),
    });
    expect(restoreResponse.status).toBe(200);

    const allowResponse = await adminFetch("/plugin/incidents/incidents?limit=5");
    expect(allowResponse.status).toBe(200);
  });
});
