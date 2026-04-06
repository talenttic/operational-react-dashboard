import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnvConfig } from "./envConfig";
import { runStartupValidation } from "./startupValidation";

test("runStartupValidation throws when startup config is invalid", () => {
  const envConfig = loadEnvConfig("/repo", {
    WEB_URL: "invalid-url",
  } as NodeJS.ProcessEnv);

  assert.throws(
    () => runStartupValidation(envConfig),
    /Startup config validation failed/,
  );
});

test("runStartupValidation warns but does not throw in warn mode", () => {
  const envConfig = loadEnvConfig("/repo", {
    SECRET_VALIDATION_MODE: "warn",
  } as NodeJS.ProcessEnv);

  const warnings: string[] = [];
  const result = runStartupValidation(envConfig, {
    warn: (message) => warnings.push(message),
  });

  assert.equal(result.secretValidation.mode, "warn");
  assert.equal(result.secretValidation.issueCount > 0, true);
  assert.equal(warnings.length > 0, true);
});

test("runStartupValidation throws in strict mode when secret issues exist", () => {
  const envConfig = loadEnvConfig("/repo", {
    SECRET_VALIDATION_MODE: "strict",
  } as NodeJS.ProcessEnv);

  const warnings: string[] = [];
  assert.throws(
    () =>
      runStartupValidation(envConfig, {
        warn: (message) => warnings.push(message),
      }),
    /Startup secret validation failed/,
  );
  assert.equal(warnings.length > 0, true);
});
