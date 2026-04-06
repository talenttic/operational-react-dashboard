import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import { createRequestResponseLoggingMiddleware } from "./requestResponseLogging";

const createResponseStub = () => {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let jsonBody: unknown;
  const res = {
    setHeader: (name: string, value: string) => {
      headers.set(name, value);
    },
    get statusCode() {
      return statusCode;
    },
    set statusCode(value: number) {
      statusCode = value;
    },
    json: (body: unknown) => {
      jsonBody = body;
      return res as unknown as Response;
    },
  } as unknown as Response;

  return {
    res,
    getHeader: (name: string) => headers.get(name),
    getJsonBody: () => jsonBody,
    setStatusCode: (value: number) => {
      statusCode = value;
    },
  };
};

test("createRequestResponseLoggingMiddleware sets correlation and trace headers and records in/out logs", () => {
  const records: Array<{ direction: string; payload: unknown; level: string }> = [];
  const emitted: unknown[] = [];
  let nextCalled = false;
  const response = createResponseStub();

  const middleware = createRequestResponseLoggingMiddleware({
    traceHeaderEnabled: true,
    isRedactionEnabled: () => false,
    recordAppLog: (entry) => {
      records.push({ direction: entry.direction, payload: entry.payload, level: entry.level });
      return { id: records.length };
    },
    emitAppLog: (entry) => {
      emitted.push(entry);
    },
    redactSensitiveData: (value) => value,
    normalizeApiJsonBody: (value) => ({ ok: true, ...(value as Record<string, unknown>) }),
    createCorrelationId: () => "corr-1",
  });

  const req = {
    method: "GET",
    path: "/system",
    body: { raw: true },
    header: (name: string) => (name === "x-trace-id" ? "trace-1" : undefined),
  } as unknown as Request;

  middleware(req, response.res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(response.getHeader("x-correlation-id"), "corr-1");
  assert.equal(response.getHeader("x-trace-id"), "trace-1");

  response.res.json({ data: { ok: 1 } });
  assert.equal(records.length, 2);
  assert.equal(records[0]?.direction, "in");
  assert.equal(records[1]?.direction, "out");
  assert.equal(emitted.length, 2);
  assert.deepEqual(response.getJsonBody(), { ok: true, data: { ok: 1 } });
});

test("createRequestResponseLoggingMiddleware redacts payloads and omits recursive /logs payload", () => {
  const records: Array<{ payload: unknown; level: string }> = [];
  const response = createResponseStub();
  response.setStatusCode(500);
  const middleware = createRequestResponseLoggingMiddleware({
    traceHeaderEnabled: false,
    isRedactionEnabled: () => true,
    recordAppLog: (entry) => {
      records.push({ payload: entry.payload, level: entry.level });
      return entry;
    },
    emitAppLog: () => undefined,
    redactSensitiveData: () => ({ redacted: true }),
    normalizeApiJsonBody: (value) => value,
    createCorrelationId: () => "corr-2",
  });

  const req = {
    method: "GET",
    path: "/logs",
    body: { secret: "value" },
    header: () => undefined,
    authUser: { id: "user_1", email: "user@example.com" },
  } as unknown as Request;

  middleware(req, response.res, () => undefined);
  response.res.json({ data: [{ id: 1 }] });

  assert.equal(response.getHeader("x-trace-id"), undefined);
  assert.deepEqual(records[0]?.payload, { redacted: true });
  assert.deepEqual(records[1]?.payload, { redacted: true });
  assert.equal(records[1]?.level, "error");
});
