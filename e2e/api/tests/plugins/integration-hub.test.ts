import { beforeAll, describe, expect, it } from "vitest";
import { authenticatedFetch } from "../../helpers/auth-helper";

describe("Integration Hub Plugin API", () => {
  let connectorId = "";

  beforeAll(async () => {
    const createResponse = await authenticatedFetch("/plugin/integrations/connectors", {
      method: "POST",
      body: JSON.stringify({
        name: "E2E Trello Connector",
        provider: "trello",
        baseUrl: "https://api.trello.com",
      }),
    });

    expect(createResponse.status).toBe(201);
    const createData = await createResponse.json();
    connectorId = String(createData?.data?.id ?? "");
    expect(connectorId.length).toBeGreaterThan(0);
  });

  it("lists connectors", async () => {
    const response = await authenticatedFetch("/plugin/integrations/connectors");
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(Array.isArray(data.data)).toBe(true);
    expect(data.data.some((item: { id: string }) => item.id === connectorId)).toBe(true);
  });

  it("updates connector baseUrl", async () => {
    const response = await authenticatedFetch(`/plugin/integrations/connectors/${connectorId}`, {
      method: "PUT",
      body: JSON.stringify({
        baseUrl: "https://api.trello.com/1",
      }),
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data?.data?.baseUrl).toBe("https://api.trello.com/1");
  });

  it("tests connector and records sync run", async () => {
    const testResponse = await authenticatedFetch(`/plugin/integrations/connectors/${connectorId}/test`, {
      method: "POST",
    });
    expect(testResponse.status).toBe(200);
    const testData = await testResponse.json();
    expect(testData.ok).toBe(true);

    const syncRunsResponse = await authenticatedFetch("/plugin/integrations/sync-runs?limit=20");
    expect(syncRunsResponse.status).toBe(200);
    const syncRunsData = await syncRunsResponse.json();
    expect(Array.isArray(syncRunsData.data)).toBe(true);
    expect(
      syncRunsData.data.some(
        (run: { connectorId: string; status: string }) =>
          run.connectorId === connectorId && (run.status === "success" || run.status === "failed"),
      ),
    ).toBe(true);
  });
});
