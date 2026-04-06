import assert from "node:assert/strict";
import { test } from "node:test";
import { enforceConfigWritesEnabled } from "./configWriteGuard";

test("enforceConfigWritesEnabled returns true when writes are enabled", () => {
  let deniedCalled = false;
  let errorCalled = false;
  const allowed = enforceConfigWritesEnabled({
    allowConfigWrites: true,
    onDenied: () => {
      deniedCalled = true;
    },
    sendConfigWritesDisabled: () => {
      errorCalled = true;
    },
  });

  assert.equal(allowed, true);
  assert.equal(deniedCalled, false);
  assert.equal(errorCalled, false);
});

test("enforceConfigWritesEnabled runs denial handlers when writes are disabled", () => {
  const calls: string[] = [];
  const allowed = enforceConfigWritesEnabled({
    allowConfigWrites: false,
    onDenied: () => {
      calls.push("audit");
    },
    sendConfigWritesDisabled: () => {
      calls.push("error");
    },
  });

  assert.equal(allowed, false);
  assert.deepEqual(calls, ["audit", "error"]);
});
