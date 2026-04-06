import assert from "node:assert/strict";
import { test } from "node:test";
import { warnOnCsrfBypassAnalysis } from "./startupWarnings";

test("warnOnCsrfBypassAnalysis does nothing when bypass is disabled", () => {
  const warnings: string[] = [];
  warnOnCsrfBypassAnalysis(
    { enabled: false, tokenCount: 0, weakCount: 0 },
    { warn: (message) => warnings.push(message) },
  );
  assert.deepEqual(warnings, []);
});

test("warnOnCsrfBypassAnalysis emits enabled warning and weak-token warning", () => {
  const warnings: string[] = [];
  warnOnCsrfBypassAnalysis(
    { enabled: true, tokenCount: 2, weakCount: 1 },
    { warn: (message) => warnings.push(message) },
  );
  assert.equal(warnings.length, 2);
  assert.equal(warnings[0]?.includes("CSRF bypass tokens enabled (2)"), true);
  assert.equal(warnings[1]?.includes("Detected 1 weak CSRF bypass token(s)"), true);
});
