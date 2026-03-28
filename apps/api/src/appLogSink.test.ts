import assert from "node:assert/strict";
import { test } from "node:test";
import { createExternalAppLogSink } from "./appLogSink";
import type { AppLogEntry } from "./appLogs";

const sampleEntry: AppLogEntry = {
  id: "log_test",
  timestamp: "2026-03-28T10:00:00.000Z",
  level: "info",
  direction: "out",
  source: "http",
  path: "/health",
  method: "GET",
  statusCode: 200,
  correlationId: "corr-1",
  traceId: "trace-1",
  actorUserId: "user_1",
  actorEmail: "user@example.local",
  message: "test message",
  payload: { ok: true },
};

test("external sink is no-op when disabled", async () => {
  let called = false;
  const sink = createExternalAppLogSink({
    enabled: false,
    endpoint: "https://logs.example.com/ingest",
    timeoutMs: 1000,
    fetchImpl: async () => {
      called = true;
      return new Response(null, { status: 204 });
    },
  });

  assert.equal(sink.enabled, false);
  await sink.emit(sampleEntry);
  assert.equal(called, false);
});

test("external sink is disabled for self-target endpoints", async () => {
  const warnings: string[] = [];
  const sink = createExternalAppLogSink({
    enabled: true,
    endpoint: "http://127.0.0.1:3001/ingest",
    timeoutMs: 1000,
    selfBaseUrl: "http://127.0.0.1:3001",
    logger: {
      warn: (message: string) => warnings.push(message),
    },
  });

  assert.equal(sink.enabled, false);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0] ?? "", /prevent recursion/i);
});

test("external sink posts log entry with auth header when enabled", async () => {
  let calledUrl = "";
  let calledMethod = "";
  let authHeader = "";
  let markerHeader = "";
  let calledBody = "";

  const sink = createExternalAppLogSink({
    enabled: true,
    endpoint: "https://logs.example.com/ingest",
    authToken: "sink-token",
    timeoutMs: 1000,
    fetchImpl: async (input: string | URL | Request, init?: RequestInit) => {
      calledUrl =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      calledMethod = init?.method ?? "";
      authHeader = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? "");
      markerHeader = String(
        (init?.headers as Record<string, string> | undefined)?.["x-app-log-sink-delivery"] ?? "",
      );
      calledBody = String(init?.body ?? "");
      return new Response(null, { status: 202 });
    },
  });

  assert.equal(sink.enabled, true);
  await sink.emit(sampleEntry);

  assert.equal(calledUrl, "https://logs.example.com/ingest");
  assert.equal(calledMethod, "POST");
  assert.equal(authHeader, "Bearer sink-token");
  assert.equal(markerHeader, "1");
  assert.match(calledBody, /"entry":/);
  assert.match(calledBody, /"id":"log_test"/);
});
