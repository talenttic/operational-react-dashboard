import { beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch } from "../../helpers/auth-helper";

describe("Queue Ops Plugin API", () => {
  let failedJobId = "";
  const queueName = "trello_ingest";

  beforeAll(async () => {
    const createResponse = await authenticatedFetch("/plugin/queue-ops/jobs", {
      method: "POST",
      body: JSON.stringify({
        queueName,
        workflowId: "wf-e2e-queue-ops",
        stepName: "ingest_card",
        state: "failed",
        error: "seeded failure for retry test",
      }),
    });

    expect(createResponse.status).toBe(201);
    const createData = await createResponse.json();
    failedJobId = String(createData?.data?.id ?? "");
    expect(failedJobId.length).toBeGreaterThan(0);
  });

  it("returns queue health", async () => {
    const response = await authenticatedFetch("/plugin/queue-ops/health");
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(Array.isArray(data.data)).toBe(true);
    expect(data.data.some((item: { queueName: string }) => item.queueName === queueName)).toBe(true);
  });

  it("can pause and resume a queue", async () => {
    const pauseResponse = await authenticatedFetch(`/plugin/queue-ops/queues/${queueName}/pause`, {
      method: "POST",
    });
    expect(pauseResponse.status).toBe(200);

    const resumeResponse = await authenticatedFetch(`/plugin/queue-ops/queues/${queueName}/resume`, {
      method: "POST",
    });
    expect(resumeResponse.status).toBe(200);
  });

  it("retries a failed job", async () => {
    const retryResponse = await authenticatedFetch(`/plugin/queue-ops/jobs/${failedJobId}/retry`, {
      method: "POST",
    });
    expect(retryResponse.status).toBe(200);

    const jobsResponse = await authenticatedFetch("/plugin/queue-ops/jobs?queueName=trello_ingest&limit=100");
    expect(jobsResponse.status).toBe(200);
    const jobsData = await jobsResponse.json();
    const retriedJob = (jobsData.data as Array<{ id: string; state: string }>).find((job) => job.id === failedJobId);
    expect(retriedJob?.state).toBe("queued");
  });
});
