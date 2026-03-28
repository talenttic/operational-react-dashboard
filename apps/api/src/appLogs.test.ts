import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { SqliteAppLogStore } from "./appLogs";

const tempDir = mkdtempSync(path.join(os.tmpdir(), "enterprise-app-logs-test-"));
const sqlitePath = path.join(tempDir, "app-logs.sqlite");

after(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const makeIso = (daysOffset: number) =>
  new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000).toISOString();

test("app log store filters by path/method/status/correlation/query", () => {
  const store = new SqliteAppLogStore(sqlitePath);

  store.record({
    timestamp: makeIso(-1),
    level: "info",
    direction: "out",
    source: "http",
    path: "/health",
    method: "GET",
    statusCode: 200,
    correlationId: "corr-health",
    traceId: "trace-health",
    actorUserId: "user-a",
    actorEmail: "user-a@example.local",
    message: "GET /health response",
    payload: { ok: true },
  });

  store.record({
    timestamp: makeIso(0),
    level: "warn",
    direction: "out",
    source: "http",
    path: "/auth/login",
    method: "POST",
    statusCode: 401,
    correlationId: "corr-login",
    traceId: "trace-login",
    actorUserId: null,
    actorEmail: null,
    message: "POST /auth/login response",
    payload: { error: "invalid_credentials", marker: "unique-marker" },
  });

  const byPathAndMethod = store.list({ path: "/auth/login", method: "post", limit: 10 });
  assert.equal(byPathAndMethod.length, 1);
  assert.equal(byPathAndMethod[0]?.method, "POST");
  assert.equal(byPathAndMethod[0]?.path, "/auth/login");

  const byStatus = store.list({ statusMin: 400, statusMax: 499, limit: 10 });
  assert.equal(byStatus.length, 1);
  assert.equal(byStatus[0]?.statusCode, 401);

  const byCorrelation = store.list({ correlationId: "corr-health", limit: 10 });
  assert.equal(byCorrelation.length, 1);
  assert.equal(byCorrelation[0]?.traceId, "trace-health");

  const byQuery = store.list({ query: "unique-marker", limit: 10 });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0]?.path, "/auth/login");
});

test("app log retention count and purge remove old rows only", () => {
  const store = new SqliteAppLogStore(sqlitePath);

  store.record({
    timestamp: makeIso(-15),
    level: "info",
    direction: "out",
    source: "http",
    path: "/old",
    method: "GET",
    statusCode: 200,
    correlationId: "corr-old",
    traceId: "trace-old",
    actorUserId: null,
    actorEmail: null,
    message: "old log",
    payload: {},
  });

  store.record({
    timestamp: makeIso(0),
    level: "info",
    direction: "out",
    source: "http",
    path: "/new",
    method: "GET",
    statusCode: 200,
    correlationId: "corr-new",
    traceId: "trace-new",
    actorUserId: null,
    actorEmail: null,
    message: "new log",
    payload: {},
  });

  assert.equal(store.countOlderThan(7), 1);
  assert.equal(store.purgeOlderThan(7), 1);

  const remaining = store.list({ limit: 50 });
  assert.ok(remaining.every((entry) => entry.path !== "/old"));
  assert.ok(remaining.some((entry) => entry.path === "/new"));
});

test("export retention count and purge remove old export events only", () => {
  const store = new SqliteAppLogStore(sqlitePath);
  const db = new DatabaseSync(sqlitePath);

  store.recordExportEvent({
    ownerUserId: "user-new",
    ownerEmail: "user-new@example.local",
    format: "json",
    filterSnapshot: { level: "info" },
    rowCount: 2,
  });

  db.prepare(
    `
      INSERT INTO log_export_events (
        id, owner_user_id, owner_email, format, filter_snapshot, row_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
  ).run(
    "export_old_row",
    "user-old",
    "user-old@example.local",
    "csv",
    JSON.stringify({ level: "warn" }),
    1,
    makeIso(-30),
  );

  assert.equal(store.countExportEventsOlderThan(7), 1);
  assert.equal(store.purgeExportEventsOlderThan(7), 1);

  const events = store.listAllExportEvents({ limit: 20 });
  assert.ok(events.every((event) => event.id !== "export_old_row"));
  assert.ok(events.some((event) => event.ownerUserId === "user-new"));
});
