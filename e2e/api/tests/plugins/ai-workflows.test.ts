import { beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch } from "../../helpers/auth-helper";

describe("AI Workflow Orchestrator Plugin API", () => {
  let runId = "";

  beforeAll(async () => {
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
    const dispatchId = String(createData?.data?.id ?? "");
    expect(dispatchId.length).toBeGreaterThan(0);
    expect(createData?.data?.status).toBe("failed");

    const retryResponse = await authenticatedFetch(`/plugin/ai-workflows/dispatches/${dispatchId}/retry`, {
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
});
