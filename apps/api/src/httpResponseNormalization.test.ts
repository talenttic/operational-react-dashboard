import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeApiJsonBody } from "./httpResponseNormalization";

test("normalizeApiJsonBody preserves explicit ok payloads", () => {
  const payload = { ok: true, data: { id: "1" } };
  assert.equal(normalizeApiJsonBody(payload), payload);
});

test("normalizeApiJsonBody wraps error payloads with standardized errorInfo", () => {
  const result = normalizeApiJsonBody({
    error: "Something failed",
  }) as {
    ok: boolean;
    error: string;
    errorInfo: { code: string; message: string };
  };

  assert.equal(result.ok, false);
  assert.equal(result.error, "Something failed");
  assert.deepEqual(result.errorInfo, {
    code: "api_error",
    message: "Something failed",
  });
});

test("normalizeApiJsonBody preserves valid errorInfo and wraps success payloads", () => {
  const errorResult = normalizeApiJsonBody({
    error: "Bad request",
    errorInfo: {
      code: "bad_request",
      message: "Bad request",
      details: { field: "name" },
    },
  }) as { ok: boolean; errorInfo: { code: string; message: string; details?: unknown } };

  assert.equal(errorResult.ok, false);
  assert.deepEqual(errorResult.errorInfo, {
    code: "bad_request",
    message: "Bad request",
    details: { field: "name" },
  });

  const successResult = normalizeApiJsonBody({
    data: [{ id: "1" }],
  }) as { ok: boolean; data: Array<{ id: string }> };
  assert.equal(successResult.ok, true);
  assert.deepEqual(successResult.data, [{ id: "1" }]);
});
