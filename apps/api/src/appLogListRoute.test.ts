import assert from "node:assert/strict";
import { test } from "node:test";
import { handleAppLogList } from "./appLogListRoute";

test("handleAppLogList parses filters and returns matching entries", () => {
  let observedFilters: unknown;
  let responseBody: unknown;

  handleAppLogList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    query: { source: "api", limit: "10" } as never,
    readAppLogFilters: () => ({ limit: 10, source: "api" }),
    listLogs: (filters) => {
      observedFilters = filters;
      return [];
    },
  });

  assert.deepEqual(observedFilters, { limit: 10, source: "api" });
  assert.deepEqual(responseBody, { data: [] });
});
