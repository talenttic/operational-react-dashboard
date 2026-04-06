import assert from "node:assert/strict";
import { test } from "node:test";
import { readParam, readQueryParam, toIsoDateString } from "./httpParams";

test("readParam handles scalar, array, and undefined", () => {
  assert.equal(readParam("value"), "value");
  assert.equal(readParam(["first", "second"]), "first");
  assert.equal(readParam([]), "");
  assert.equal(readParam(undefined), "");
});

test("readQueryParam normalizes query values", () => {
  assert.equal(readQueryParam(" value "), "value");
  assert.equal(readQueryParam(["first", "second"]), "first");
  assert.equal(readQueryParam("   "), undefined);
  assert.equal(readQueryParam(123), undefined);
  assert.equal(readQueryParam(undefined), undefined);
});

test("toIsoDateString returns normalized iso or undefined", () => {
  assert.equal(toIsoDateString("2026-04-04"), "2026-04-04T00:00:00.000Z");
  assert.equal(toIsoDateString("2026-04-04T12:30:45.000Z"), "2026-04-04T12:30:45.000Z");
  assert.equal(toIsoDateString(""), undefined);
  assert.equal(toIsoDateString("not-a-date"), undefined);
  assert.equal(toIsoDateString(undefined), undefined);
});
