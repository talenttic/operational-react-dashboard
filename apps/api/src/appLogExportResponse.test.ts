import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppLogExportResponse } from "./appLogExportResponse";

test("createAppLogExportResponse builds csv body and csv headers", () => {
  const response = createAppLogExportResponse({
    format: "csv",
    timestamp: "2026-01-01T00-00-00-000Z",
    filters: { limit: 100 },
    data: [
      {
        id: "log_1",
        timestamp: "2026-01-01T00:00:00.000Z",
        level: "info",
        direction: "in",
        source: "http",
        path: "/health",
        method: "GET",
        statusCode: 200,
        correlationId: "corr_1",
        traceId: "trace_1",
        actorUserId: null,
        actorEmail: null,
        message: "GET /health request",
        payload: { a: 1 },
      },
    ],
    escapeCsvValue: (value) => String(value),
  });

  assert.equal(response.contentType, "text/csv; charset=utf-8");
  assert.equal(
    response.disposition,
    'attachment; filename="app-logs-2026-01-01T00-00-00-000Z.csv"',
  );
  assert.equal(response.body.includes("timestamp,level,direction"), true);
  assert.equal(response.body.includes("GET,/health,200"), true);
});

test("createAppLogExportResponse builds json payload and json headers", () => {
  const response = createAppLogExportResponse({
    format: "json",
    timestamp: "2026-01-01T00-00-00-000Z",
    filters: { limit: 10, level: "error" },
    data: [],
    escapeCsvValue: (value) => String(value),
    nowIso: "2026-01-01T00:00:01.000Z",
  });

  assert.equal(response.contentType, "application/json; charset=utf-8");
  assert.equal(
    response.disposition,
    'attachment; filename="app-logs-2026-01-01T00-00-00-000Z.json"',
  );
  const payload = JSON.parse(response.body) as {
    exportedAt: string;
    format: string;
    count: number;
    filters: { level?: string };
  };
  assert.equal(payload.exportedAt, "2026-01-01T00:00:01.000Z");
  assert.equal(payload.format, "json");
  assert.equal(payload.count, 0);
  assert.equal(payload.filters.level, "error");
});
