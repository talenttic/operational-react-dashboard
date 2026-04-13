import assert from "node:assert/strict";
import { test } from "node:test";
import { buildE2eUiSingleSpecCommand, buildE2eUiTestCommand } from "./qaRunnerRuntimeConfig";

test("buildE2eUiTestCommand always includes explicit playwright config", () => {
  const command = buildE2eUiTestCommand("/workspace");
  assert.match(command, /--config=playwright\.config\.ts/);
});

test("buildE2eUiTestCommand includes grep and config when pattern is provided", () => {
  const command = buildE2eUiTestCommand("/workspace", "Authentication - Login");
  assert.match(command, /--config=playwright\.config\.ts/);
  assert.match(command, /--grep="Authentication - Login"/);
});

test("buildE2eUiSingleSpecCommand includes explicit playwright config", () => {
  const command = buildE2eUiSingleSpecCommand("/workspace", "tests/auth/login.spec.ts");
  assert.match(command, /--config=playwright\.config\.ts/);
  assert.match(command, /tests\/auth\/login\.spec\.ts/);
});
