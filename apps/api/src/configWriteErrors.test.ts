import assert from "node:assert/strict";
import { test } from "node:test";
import type { Response } from "express";
import { sendConfigWritesDisabledError } from "./configWriteErrors";

test("sendConfigWritesDisabledError writes standardized disabled-config response", () => {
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

  sendConfigWritesDisabledError(res);

  assert.equal(payload.status, 403);
  assert.deepEqual(payload.body, {
    ok: false,
    error: "Config writes are disabled",
    errorInfo: {
      code: "config_writes_disabled",
      message: "Config writes are disabled",
    },
  });
});
