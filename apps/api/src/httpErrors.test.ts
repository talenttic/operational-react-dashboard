import assert from "node:assert/strict";
import { test } from "node:test";
import type { Response } from "express";
import { buildErrorInfo, sendError } from "./httpErrors";

test("buildErrorInfo includes optional details only when provided", () => {
  assert.deepEqual(buildErrorInfo("code_1", "message_1"), {
    code: "code_1",
    message: "message_1",
  });

  assert.deepEqual(buildErrorInfo("code_2", "message_2", { field: "value" }), {
    code: "code_2",
    message: "message_2",
    details: { field: "value" },
  });
});

test("sendError writes standardized response payload", () => {
  const payload: { status?: number; body?: unknown } = {};
  const res = {
    status: (status: number) => {
      payload.status = status;
      return res;
    },
    json: (body: unknown) => {
      payload.body = body;
      return res;
    },
  } as unknown as Response;

  sendError(res, 403, "auth_forbidden", "Forbidden", { reason: "missing_permission" });

  assert.equal(payload.status, 403);
  assert.deepEqual(payload.body, {
    ok: false,
    error: "Forbidden",
    errorInfo: {
      code: "auth_forbidden",
      message: "Forbidden",
      details: { reason: "missing_permission" },
    },
  });
});
