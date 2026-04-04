import assert from "node:assert/strict";
import { test } from "node:test";
import {
  handleAllExportEventsList,
  handleOwnerExportEventsList,
} from "./appLogExportEventsRoute";

test("handleOwnerExportEventsList sends unauthorized when auth user missing", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;

  handleOwnerExportEventsList({
    res: {
      json: () => {
        throw new Error("should not respond");
      },
    },
    user: undefined,
    query: {},
    listExportEvents: () => [],
    readOwnerExportEventsLimit: () => 20,
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 401,
    code: "auth_unauthorized",
    message: "Unauthorized",
  });
});

test("handleOwnerExportEventsList parses limit and returns owner events", () => {
  let observedLimit: number | undefined;
  let responseBody: unknown;

  handleOwnerExportEventsList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    user: { id: "u-1" } as never,
    query: { limit: "77" },
    listExportEvents: (_ownerUserId, limit) => {
      observedLimit = limit;
      return [];
    },
    readOwnerExportEventsLimit: (query) =>
      Number((query as { limit?: string }).limit) || undefined,
    sendError: () => {
      throw new Error("should not send error");
    },
  });

  assert.equal(observedLimit, 77);
  assert.deepEqual(responseBody, { data: [] });
});

test("handleAllExportEventsList resolves filters and returns events", () => {
  let observedFilters: unknown;
  let responseBody: unknown;

  handleAllExportEventsList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    query: { owner: "ops@example.com" },
    listAllExportEvents: (filters) => {
      observedFilters = filters;
      return [];
    },
    readAllExportEventsFilters: (query) => ({
      owner: String((query as { owner?: string }).owner ?? ""),
      limit: 10,
    }),
  });

  assert.deepEqual(observedFilters, { owner: "ops@example.com", limit: 10 });
  assert.deepEqual(responseBody, { data: [] });
});
