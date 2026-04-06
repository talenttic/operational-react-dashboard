import assert from "node:assert/strict";
import { test } from "node:test";
import { escapeCsvValue } from "./csv";

test("escapeCsvValue quotes and escapes strings", () => {
  assert.equal(escapeCsvValue("plain"), "\"plain\"");
  assert.equal(escapeCsvValue("a\"b"), "\"a\"\"b\"");
  assert.equal(escapeCsvValue("a,b"), "\"a,b\"");
});

test("escapeCsvValue handles nullish and non-string values", () => {
  assert.equal(escapeCsvValue(null), "\"\"");
  assert.equal(escapeCsvValue(undefined), "\"\"");
  assert.equal(escapeCsvValue(123), "\"123\"");
  assert.equal(escapeCsvValue({ key: "value" }), "\"{\"\"key\"\":\"\"value\"\"}\"");
});
