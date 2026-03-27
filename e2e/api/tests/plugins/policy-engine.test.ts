import { describe, expect, it } from "vitest";
import { authenticatedFetch } from "../../helpers/auth-helper";

describe("Policy Engine Plugin API", () => {
  it("evaluates deny deterministically when rule matches", async () => {
    const ruleName = `e2e-deny-rule-${Date.now()}`;

    const createResponse = await authenticatedFetch("/plugin/policy-engine/rules", {
      method: "POST",
      body: JSON.stringify({
        name: ruleName,
        description: "Deny matching dispatch requests",
        conditions: {
          resourceType: "ai_workflow_dispatch",
          action: "dispatch",
          subjectId: "subject-e2e",
        },
        actions: ["deny"],
        priority: 900,
      }),
    });
    expect(createResponse.status).toBe(201);

    const listResponse = await authenticatedFetch("/plugin/policy-engine/rules?limit=200");
    expect(listResponse.status).toBe(200);
    const listJson = await listResponse.json();
    const createdRule = (listJson?.data as Array<{ id: string; name: string }>).find((rule) => rule.name === ruleName);
    expect(createdRule?.id).toBeDefined();

    const evaluateResponse = await authenticatedFetch("/plugin/policy-engine/evaluate", {
      method: "POST",
      body: JSON.stringify({
        resourceType: "ai_workflow_dispatch",
        resourceId: "wf-e2e-policy",
        action: "dispatch",
        subjectId: "subject-e2e",
      }),
    });

    expect(evaluateResponse.status).toBe(200);
    const evaluateJson = await evaluateResponse.json();
    expect(evaluateJson?.ok).toBe(true);
    expect(evaluateJson?.data?.overallResult).toBe("deny");
    expect(Array.isArray(evaluateJson?.data?.evaluations)).toBe(true);
    expect(Array.isArray(evaluateJson?.data?.violations)).toBe(true);

    await authenticatedFetch(`/plugin/policy-engine/rules/${createdRule?.id ?? ""}`, {
      method: "PUT",
      body: JSON.stringify({ status: "archived" }),
    });
  });

  it("returns allow when conditions do not match", async () => {
    const evaluateResponse = await authenticatedFetch("/plugin/policy-engine/evaluate", {
      method: "POST",
      body: JSON.stringify({
        resourceType: "ai_workflow_dispatch",
        resourceId: "wf-e2e-policy-allow",
        action: "read",
        subjectId: "subject-e2e",
      }),
    });

    expect(evaluateResponse.status).toBe(200);
    const evaluateJson = await evaluateResponse.json();
    expect(evaluateJson?.ok).toBe(true);
    expect(["allow", "audit"]).toContain(String(evaluateJson?.data?.overallResult ?? ""));
  });

  it("supports simulation contract shape", async () => {
    const response = await authenticatedFetch("/plugin/policy-engine/evaluate", {
      method: "POST",
      body: JSON.stringify({
        resourceType: "generic",
        resourceId: "resource-1",
        action: "inspect",
        subjectId: "subject-contract",
      }),
    });

    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toHaveProperty("ok", true);
    expect(json).toHaveProperty("data");
    expect(json.data).toHaveProperty("overallResult");
    expect(json.data).toHaveProperty("evaluations");
    expect(json.data).toHaveProperty("violations");
    expect(Array.isArray(json.data.evaluations)).toBe(true);
    expect(Array.isArray(json.data.violations)).toBe(true);
  });
});
