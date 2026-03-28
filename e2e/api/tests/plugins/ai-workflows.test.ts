import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch, loginAsAdmin } from "../../helpers/auth-helper";
import { getBaseUrl } from "../../helpers/test-server";

describe("AI Workflow Orchestrator Plugin API", () => {
  let runId = "";
  let dispatchIdForRetry = "";
  let adminToken = "";
  let adminUserId = "";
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

    const createResponse = await authenticatedFetch("/plugin/ai-workflows/runs", {
      method: "POST",
      body: JSON.stringify({
        workflowKey: "trello_to_design_pipeline",
        triggerType: "api",
        input: {
          ticketId: "E2E-001",
          instruction: "Generate layout and publish asset",
        },
        idempotencyKey: "e2e-ai-workflow-seed-001",
      }),
    });

    expect(createResponse.status).toBe(201);
    const createData = await createResponse.json();
    runId = String(createData?.data?.id ?? "");
    expect(runId.length).toBeGreaterThan(0);

    const permissionResponse = await adminFetch("/rbac/roles/role_admin/permissions");
    expect(permissionResponse.status).toBe(200);
    const permissionData = (await permissionResponse.json()) as { data?: string[] };
    originalAdminPermissions = permissionData.data ?? [];
    expect(originalAdminPermissions.length).toBeGreaterThan(0);

    const meResponse = await adminFetch("/auth/me");
    expect(meResponse.status).toBe(200);
    const mePayload = (await meResponse.json()) as { user?: { id?: string } };
    adminUserId = String(mePayload.user?.id ?? "");
    expect(adminUserId.length).toBeGreaterThan(0);
  });

  afterAll(async () => {
    delete process.env.AI_WORKFLOWS_AGENTIC_MODE;
    delete process.env.AI_WORKFLOWS_REQUIRE_APPROVAL_FOR_HIGH_RISK;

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

  it("lists runs", async () => {
    const response = await authenticatedFetch("/plugin/ai-workflows/runs?limit=50");
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(Array.isArray(data.data)).toBe(true);
    expect(data.data.some((run: { id: string }) => run.id === runId)).toBe(true);
  });

  it("deduplicates create by idempotency key", async () => {
    const response = await authenticatedFetch("/plugin/ai-workflows/runs", {
      method: "POST",
      body: JSON.stringify({
        workflowKey: "trello_to_design_pipeline",
        triggerType: "api",
        input: { ticketId: "E2E-001" },
        idempotencyKey: "e2e-ai-workflow-seed-001",
      }),
    });

    expect(response.status).toBe(201);
    const data = await response.json();
    expect(String(data?.data?.id ?? "")).toBe(runId);
  });

  it("returns run detail", async () => {
    const response = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}`);
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data?.data?.run?.id).toBe(runId);
    expect(Array.isArray(data?.data?.steps)).toBe(true);
    expect(Array.isArray(data?.data?.decisions)).toBe(true);
  });

  it("replays a run", async () => {
    const response = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/replay`, {
      method: "POST",
    });
    expect(response.status).toBe(201);

    const data = await response.json();
    expect(String(data?.data?.id ?? "")).not.toBe(runId);
  });

  it("dispatches a run", async () => {
    const response = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
      method: "POST",
      body: JSON.stringify({
        targetSystem: "indesign",
        endpoint: "/jobs/create-design",
        payload: { runId },
      }),
    });
    expect(response.status).toBe(201);

    const data = await response.json();
    expect(data?.data?.runId).toBe(runId);
    expect(data?.data?.status).toBe("success");
    expect(Number(data?.data?.attempts ?? 0)).toBeGreaterThanOrEqual(1);
  });

  it("rejects invalid decision schema before dispatch", async () => {
    const response = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
      method: "POST",
      body: JSON.stringify({
        targetSystem: "indesign",
        endpoint: "/jobs/create-design",
        decision: {
          action: "dispatch_to_indesign",
          confidence: 0.9,
          rationale: "missing required fields",
        },
        payload: { runId },
      }),
    });

    expect(response.status).toBe(422);
    const data = await response.json();
    expect(typeof data?.error).toBe("string");
    expect(data.error.length).toBeGreaterThan(0);
  });

  it("falls back to deterministic decision when agentic mode is disabled", async () => {
    process.env.AI_WORKFLOWS_AGENTIC_MODE = "disabled";

    const response = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
      method: "POST",
      body: JSON.stringify({
        decisionSource: "agent",
        decision: {
          action: "agent_generated_action",
          destination: "agent-system",
          confidence: 0.99,
          rationale: "agent-proposed high confidence action",
          requiresHumanApproval: false,
        },
        targetSystem: "indesign",
        endpoint: "/jobs/create-design",
        payload: { runId, marker: "agent-mode-disabled" },
      }),
    });

    expect(response.status).toBe(201);
    const data = await response.json();
    expect(String(data?.guardrails?.agenticMode ?? "")).toBe("disabled");
    expect(Boolean(data?.guardrails?.fallbackApplied)).toBe(true);
    expect(String(data?.guardrails?.fallbackReason ?? "")).toBe("agentic_mode_disabled");
    const payload = JSON.parse(String(data?.data?.payloadJson ?? "{}")) as {
      decision?: { action?: string };
    };
    expect(String(payload.decision?.action ?? "")).toBe("dispatch_to_indesign");
  });

  it("retries failed dispatch and moves to dead-letter", async () => {
    const createResponse = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
      method: "POST",
      body: JSON.stringify({
        targetSystem: "indesign",
        endpoint: "/jobs/create-design",
        maxAttempts: 2,
        payload: { runId, simulateFailure: true },
      }),
    });
    expect(createResponse.status).toBe(201);
    const createData = await createResponse.json();
    dispatchIdForRetry = String(createData?.data?.id ?? "");
    expect(dispatchIdForRetry.length).toBeGreaterThan(0);
    expect(createData?.data?.status).toBe("failed");

    const retryResponse = await authenticatedFetch(`/plugin/ai-workflows/dispatches/${dispatchIdForRetry}/retry`, {
      method: "POST",
    });
    expect(retryResponse.status).toBe(200);
    const retryData = await retryResponse.json();
    expect(retryData?.data?.status).toBe("dead_letter");
    expect(Number(retryData?.data?.attempts ?? 0)).toBe(2);
  });

  it("creates run from Trello trigger", async () => {
    const response = await authenticatedFetch("/plugin/ai-workflows/triggers/trello", {
      method: "POST",
      body: JSON.stringify({
        boardId: "board-e2e",
        cardId: "card-e2e",
        instruction: "Review content and publish",
      }),
    });

    expect(response.status).toBe(201);
    const data = await response.json();
    expect(String(data?.data?.triggerType ?? "")).toBe("trello");
  });

  it("emits per-step workflow audit events", async () => {
    const response = await authenticatedFetch("/logs?source=plugin.ai-workflows&limit=300");
    expect(response.status).toBe(200);

    const data = await response.json();
    const messages = new Set(
      (data?.data as Array<{ message?: string }> | undefined)?.map((entry) => String(entry.message ?? "")) ?? [],
    );

    expect(messages.has("workflow.triggered")).toBe(true);
    expect(messages.has("workflow.assessed")).toBe(true);
    expect(messages.has("workflow.dispatched")).toBe(true);
    expect(messages.has("workflow.failed")).toBe(true);
  });

  it("blocks dispatch when active policy denies the action", async () => {
    const ruleName = `Deny InDesign Dispatch ${Date.now()}`;
    const createRuleResponse = await authenticatedFetch("/plugin/policy-engine/rules", {
      method: "POST",
      body: JSON.stringify({
        name: ruleName,
        description: "Block dispatches to InDesign for guardrail test",
        conditions: {
          resourceType: "ai_workflow_dispatch",
          action: "dispatch",
          targetSystem: "indesign",
        },
        actions: ["deny"],
        priority: 999,
      }),
    });
    expect(createRuleResponse.status).toBe(201);
    const listRulesResponse = await authenticatedFetch("/plugin/policy-engine/rules?limit=200");
    expect(listRulesResponse.status).toBe(200);
    const listRulesData = await listRulesResponse.json();
    const createdRule = (listRulesData?.data as Array<{ id: string; name: string }> | undefined)?.find(
      (rule) => rule.name === ruleName,
    );
    const ruleId = String(createdRule?.id ?? "");
    expect(ruleId.length).toBeGreaterThan(0);

    try {
      const response = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
        method: "POST",
        body: JSON.stringify({
          targetSystem: "indesign",
          endpoint: "/jobs/create-design",
          payload: { runId, reason: "policy-block-check" },
        }),
      });

      expect(response.status).toBe(403);
      const data = await response.json();
      expect(data?.ok).toBe(false);
      expect(String(data?.policy?.outcome ?? "")).toBe("deny");
    } finally {
      await authenticatedFetch(`/plugin/policy-engine/rules/${ruleId}`, {
        method: "PUT",
        body: JSON.stringify({ status: "archived" }),
      });
    }
  });

  it("requires approval for high-risk dispatch without approved request", async () => {
    process.env.AI_WORKFLOWS_REQUIRE_APPROVAL_FOR_HIGH_RISK = "true";

    const response = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
      method: "POST",
      body: JSON.stringify({
        targetSystem: "production-indesign",
        endpoint: "/prod/config/deploy",
        payload: { runId, production: true, configWrite: true },
      }),
    });

    expect(response.status).toBe(202);
    const data = await response.json();
    expect(data?.requiresApproval).toBe(true);
    expect(String(data?.guardrails?.reason ?? "")).toBe("high_risk_action");
  });

  it("allows high-risk dispatch with approved approval request", async () => {
    process.env.AI_WORKFLOWS_REQUIRE_APPROVAL_FOR_HIGH_RISK = "true";

    const createWorkflowResponse = await authenticatedFetch("/plugin/approval-workflows/workflows", {
      method: "POST",
      body: JSON.stringify({
        name: `AI Dispatch Approval ${Date.now()}`,
        description: "Approval workflow for high-risk AI dispatch testing",
        approvers: [adminUserId],
        conditions: { workflowKey: "trello_to_design_pipeline", action: "dispatch" },
      }),
    });
    expect(createWorkflowResponse.status).toBe(201);
    const workflowData = await createWorkflowResponse.json();
    const workflowId = String(workflowData?.data?.id ?? "");
    expect(workflowId.length).toBeGreaterThan(0);

    const createRequestResponse = await authenticatedFetch("/plugin/approval-workflows/requests", {
      method: "POST",
      body: JSON.stringify({
        workflowId,
        resourceType: "ai_workflow_dispatch",
        resourceId: runId,
        action: "dispatch",
        metadata: {
          targetSystem: "production-indesign",
          endpoint: "/prod/config/deploy",
        },
      }),
    });
    expect(createRequestResponse.status).toBe(201);
    const requestData = await createRequestResponse.json();
    const approvalRequestId = String(requestData?.data?.id ?? "");
    expect(approvalRequestId.length).toBeGreaterThan(0);

    const decisionResponse = await authenticatedFetch(
      `/plugin/approval-workflows/requests/${encodeURIComponent(approvalRequestId)}/decision`,
      {
        method: "POST",
        body: JSON.stringify({
          decision: "approve",
          comments: "Approved for guardrail test",
        }),
      },
    );
    expect(decisionResponse.status).toBe(200);

    const dispatchResponse = await authenticatedFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
      method: "POST",
      body: JSON.stringify({
        targetSystem: "production-indesign",
        endpoint: "/prod/config/deploy",
        approvalRequestId,
        payload: { runId, production: true, configWrite: true },
      }),
    });
    expect(dispatchResponse.status).toBe(201);
    const dispatchData = await dispatchResponse.json();
    expect(dispatchData?.data?.status).toBe("success");
  });

  it("denies access without aiworkflows permissions for each endpoint", async () => {
    const restrictedPermissions = originalAdminPermissions.filter((permission) => !permission.startsWith("aiworkflows:"));
    const updateResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: restrictedPermissions,
      }),
    });
    expect(updateResponse.status).toBe(200);

    const denyChecks: Array<Promise<Response>> = [
      adminFetch("/plugin/ai-workflows/triggers/trello", {
        method: "POST",
        body: JSON.stringify({
          boardId: "board-authz",
          cardId: "card-authz",
          instruction: "authz deny check",
        }),
      }),
      adminFetch("/plugin/ai-workflows/runs", {
        method: "POST",
        body: JSON.stringify({
          workflowKey: "trello_to_design_pipeline",
          triggerType: "api",
          input: { mode: "deny-check" },
        }),
      }),
      adminFetch("/plugin/ai-workflows/runs?limit=10"),
      adminFetch(`/plugin/ai-workflows/runs/${runId}`),
      adminFetch(`/plugin/ai-workflows/runs/${runId}`, {
        method: "PUT",
        body: JSON.stringify({ status: "completed" }),
      }),
      adminFetch(`/plugin/ai-workflows/runs/${runId}/replay`, { method: "POST" }),
      adminFetch(`/plugin/ai-workflows/runs/${runId}/dispatch`, {
        method: "POST",
        body: JSON.stringify({
          targetSystem: "indesign",
          endpoint: "/jobs/create-design",
          payload: { runId },
        }),
      }),
      adminFetch(`/plugin/ai-workflows/dispatches/${dispatchIdForRetry}/retry`, { method: "POST" }),
    ];

    const responses = await Promise.all(denyChecks);
    for (const response of responses) {
      expect(response.status).toBe(403);
    }

    const restoreResponse = await adminFetch("/rbac/roles/role_admin/permissions", {
      method: "PUT",
      body: JSON.stringify({
        permissions: originalAdminPermissions,
      }),
    });
    expect(restoreResponse.status).toBe(200);
  });
});
