import assert from "node:assert/strict";
import { test } from "node:test";
import { redactSensitiveData } from "./redaction";

test("redactSensitiveData redacts sensitive keys recursively", () => {
  const input = {
    password: "p@ss",
    nested: {
      apiKey: "abc123",
      authToken: "tok",
      safe: "value",
    },
    list: [{ client_secret: "xyz" }, { note: "ok" }],
  };

  assert.deepEqual(redactSensitiveData(input), {
    password: "[REDACTED]",
    nested: {
      apiKey: "[REDACTED]",
      authToken: "[REDACTED]",
      safe: "value",
    },
    list: [{ client_secret: "[REDACTED]" }, { note: "ok" }],
  });
});

test("redactSensitiveData enforces depth cap and preserves primitive values", () => {
  const deep = { a: { b: { c: { d: { e: { f: { g: { h: "too-deep" } } } } } } } };
  const redacted = redactSensitiveData(deep) as Record<string, unknown>;
  assert.deepEqual(redacted, {
    a: { b: { c: { d: { e: { f: { g: "[redacted:depth-limit]" } } } } } },
  });

  assert.equal(redactSensitiveData("plain"), "plain");
  assert.equal(redactSensitiveData(123), 123);
  assert.equal(redactSensitiveData(null), null);
});
