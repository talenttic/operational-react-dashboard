import assert from "node:assert/strict";
import { test } from "node:test";
import { getSourceIp } from "./httpRequest";

test("getSourceIp prefers x-forwarded-for first value", () => {
  const req = {
    header: (name: string) =>
      name === "x-forwarded-for" ? "203.0.113.10, 198.51.100.20" : undefined,
    ip: "10.0.0.1",
  };
  assert.equal(getSourceIp(req), "203.0.113.10");
});

test("getSourceIp falls back to request ip when forwarded header missing", () => {
  const req = {
    header: () => undefined,
    ip: "10.0.0.1",
  };
  assert.equal(getSourceIp(req), "10.0.0.1");
});

test("getSourceIp returns empty string when no source is present", () => {
  const req = {
    header: () => undefined,
    ip: undefined,
  };
  assert.equal(getSourceIp(req), "");
});
