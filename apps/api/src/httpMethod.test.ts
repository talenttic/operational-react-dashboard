import assert from "node:assert/strict";
import { test } from "node:test";
import { isUnsafeMethod } from "./httpMethod";

test("isUnsafeMethod matches unsafe HTTP verbs", () => {
  assert.equal(isUnsafeMethod("POST"), true);
  assert.equal(isUnsafeMethod("put"), true);
  assert.equal(isUnsafeMethod("Patch"), true);
  assert.equal(isUnsafeMethod("DELETE"), true);
});

test("isUnsafeMethod excludes safe/non-mutating verbs", () => {
  assert.equal(isUnsafeMethod("GET"), false);
  assert.equal(isUnsafeMethod("HEAD"), false);
  assert.equal(isUnsafeMethod("OPTIONS"), false);
});
