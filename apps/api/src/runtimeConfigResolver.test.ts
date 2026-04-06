import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnvConfig } from "./envConfig";
import { createRuntimeConfigResolver } from "./runtimeConfigResolver";

test("createRuntimeConfigResolver returns env source when db config is disabled", () => {
  const envConfig = loadEnvConfig("/repo", {
    ENABLE_DB_CONFIG: "false",
    CONFIG_PROFILE: "default",
  } as NodeJS.ProcessEnv);

  const resolveRuntimeConfig = createRuntimeConfigResolver({
    envConfig,
    readPatch: () => ({ branding: { appName: "Ignored" } }),
  });

  const runtime = resolveRuntimeConfig();
  assert.equal(runtime.source, "env");
  assert.equal(runtime.dbConfigEnabled, false);
  assert.notEqual(runtime.branding.appName, "Ignored");
});

test("createRuntimeConfigResolver returns db source when enabled with no patch", () => {
  const envConfig = loadEnvConfig("/repo", {
    ENABLE_DB_CONFIG: "true",
    CONFIG_PROFILE: "default",
  } as NodeJS.ProcessEnv);

  const resolveRuntimeConfig = createRuntimeConfigResolver({
    envConfig,
    readPatch: () => null,
  });

  const runtime = resolveRuntimeConfig();
  assert.equal(runtime.source, "db");
  assert.equal(runtime.dbConfigEnabled, true);
});

test("createRuntimeConfigResolver applies patch and respects dbConfigEnabled toggle", () => {
  const envConfig = loadEnvConfig("/repo", {
    ENABLE_DB_CONFIG: "true",
    CONFIG_PROFILE: "default",
  } as NodeJS.ProcessEnv);

  const resolveWithPatch = createRuntimeConfigResolver({
    envConfig,
    readPatch: () => ({
      branding: { appName: "Patched App" },
      dbConfigEnabled: true,
    }),
  });
  const patched = resolveWithPatch();
  assert.equal(patched.source, "db");
  assert.equal(patched.branding.appName, "Patched App");

  const resolveDisabled = createRuntimeConfigResolver({
    envConfig,
    readPatch: () => ({ dbConfigEnabled: false }),
  });
  const disabled = resolveDisabled();
  assert.equal(disabled.source, "env");
  assert.equal(disabled.dbConfigEnabled, false);
});
