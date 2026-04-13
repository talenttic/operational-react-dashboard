import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldWrapQaCommandWithXvfb, wrapQaCommandWithXvfb } from "./qaRunnerExecutionShell";

test("shouldWrapQaCommandWithXvfb only wraps on linux headless hosts when xvfb-run is available", () => {
  assert.equal(
    shouldWrapQaCommandWithXvfb({
      platform: "linux",
      display: undefined,
      xvfbRunAvailable: true,
    }),
    true,
  );
  assert.equal(
    shouldWrapQaCommandWithXvfb({
      platform: "linux",
      display: ":0",
      xvfbRunAvailable: true,
    }),
    false,
  );
  assert.equal(
    shouldWrapQaCommandWithXvfb({
      platform: "darwin",
      display: undefined,
      xvfbRunAvailable: true,
    }),
    false,
  );
  assert.equal(
    shouldWrapQaCommandWithXvfb({
      platform: "linux",
      display: undefined,
      xvfbRunAvailable: false,
    }),
    false,
  );
});

test("wrapQaCommandWithXvfb wraps command through xvfb-run + sh -lc", () => {
  const wrapped = wrapQaCommandWithXvfb("npm --prefix ./e2e/ui run test -- --config=playwright.config.ts");
  assert.match(wrapped, /^xvfb-run -a sh -lc /);
  assert.match(wrapped, /playwright\.config\.ts/);
});
