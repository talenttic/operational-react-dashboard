import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppLogQueryFilters } from "./appLogFilters";
import { handleAppLogExport } from "./appLogExportRoute";

const baseFilters: AppLogQueryFilters = {
  limit: 25,
  source: "api",
};

const baseEntry = {
  id: "log-1",
  timestamp: "2026-04-04T00:00:00.000Z",
  level: "info" as const,
  direction: "in" as const,
  source: "api",
  path: "/plugin/logging/export",
  method: "GET",
  statusCode: 200,
  correlationId: "corr-1",
  traceId: "trace-1",
  actorUserId: "u-1",
  actorEmail: "ops@example.com",
  message: "ok",
  payload: { ok: true },
};

test("handleAppLogExport records export event and admin audit when actor exists", () => {
  let listLimit = 0;
  let recordedEvent: unknown;
  let auditPayload: unknown;
  let exportInput: unknown;
  const headers = new Map<string, string>();
  let body = "";

  handleAppLogExport({
    req: {} as never,
    res: {
      setHeader: (key, value) => {
        headers.set(String(key), String(value));
        return {} as never;
      },
      send: (value) => {
        body = String(value);
        return {} as never;
      },
    },
    user: { id: "u-1", email: "ops@example.com" } as never,
    query: { format: "csv" } as never,
    readAppLogFilters: () => baseFilters,
    readFormat: () => "csv",
    listLogs: (filters) => {
      listLimit = filters.limit;
      return [baseEntry];
    },
    toFilterSnapshot: (filters) => ({ limit: String(filters.limit), source: String(filters.source) }),
    recordExportEvent: (args) => {
      recordedEvent = args;
    },
    writeAdminSuccess: (args) => {
      auditPayload = args;
    },
    createExportResponse: (args) => {
      exportInput = args;
      return {
        contentType: "text/csv; charset=utf-8",
        disposition: "attachment; filename=\"app-logs-2026.csv\"",
        body: "csv-body",
      };
    },
    now: new Date("2026-04-04T10:20:30.456Z"),
  });

  assert.equal(listLimit, 1000);
  assert.deepEqual(recordedEvent, {
    ownerUserId: "u-1",
    ownerEmail: "ops@example.com",
    format: "csv",
    filterSnapshot: { limit: "25", source: "api" },
    rowCount: 1,
  });
  assert.deepEqual(auditPayload, {
    req: {},
    action: "admin.logging.export",
    actor: { id: "u-1", email: "ops@example.com" },
    payload: {
      format: "csv",
      rowCount: 1,
      filters: { limit: "25", source: "api" },
    },
  });
  assert.deepEqual(exportInput, {
    format: "csv",
    timestamp: "2026-04-04T10-20-30-456Z",
    filters: baseFilters,
    data: [baseEntry],
  });
  assert.equal(headers.get("Content-Type"), "text/csv; charset=utf-8");
  assert.equal(headers.get("Content-Disposition"), "attachment; filename=\"app-logs-2026.csv\"");
  assert.equal(body, "csv-body");
});

test("handleAppLogExport skips export-event/audit when actor missing", () => {
  let recordCount = 0;
  let auditCount = 0;
  let responseSent = false;

  handleAppLogExport({
    req: {} as never,
    res: {
      setHeader: () => ({} as never),
      send: () => {
        responseSent = true;
        return {} as never;
      },
    },
    user: undefined,
    query: {} as never,
    readAppLogFilters: () => ({ limit: 200 }),
    readFormat: () => "json",
    listLogs: () => [],
    toFilterSnapshot: () => ({}),
    recordExportEvent: () => {
      recordCount += 1;
    },
    writeAdminSuccess: () => {
      auditCount += 1;
    },
    createExportResponse: () => ({
      contentType: "application/json; charset=utf-8",
      disposition: "attachment; filename=\"app-logs-2026.json\"",
      body: "{}",
    }),
    now: new Date("2026-04-04T00:00:00.000Z"),
  });

  assert.equal(recordCount, 0);
  assert.equal(auditCount, 0);
  assert.equal(responseSent, true);
});
