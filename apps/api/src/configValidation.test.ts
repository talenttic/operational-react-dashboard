import assert from "node:assert/strict";
import { test } from "node:test";
import { validateStartupConfig, type StartupConfig } from "./configValidation";

const createValidConfig = (): StartupConfig => ({
  port: 3001,
  webUrl: "http://localhost:5173",
  apiPublicUrl: "http://localhost:3001",
  session: {
    ttlMinutes: 480,
  },
  audit: {
    retentionDays: 90,
    purgeIntervalMinutes: 60,
  },
  rateLimit: {
    authWindowMs: 60_000,
    authMax: 30,
    adminWindowMs: 60_000,
    adminMax: 120,
  },
  configProfiles: {
    active: "default",
    available: ["default", "staging"],
  },
});

test("validateStartupConfig returns no errors for valid startup config", () => {
  const errors = validateStartupConfig(createValidConfig());
  assert.equal(errors.length, 0);
});

test("validateStartupConfig reports invalid startup config values", () => {
  const invalid: StartupConfig = {
    ...createValidConfig(),
    port: -1,
    webUrl: "not-a-url",
    apiPublicUrl: "ftp://not-allowed",
    session: {
      ttlMinutes: 0,
    },
    audit: {
      retentionDays: -1,
      purgeIntervalMinutes: 0,
    },
    rateLimit: {
      authWindowMs: 0,
      authMax: -1,
      adminWindowMs: 0,
      adminMax: 0,
    },
    configProfiles: {
      active: "production",
      available: [],
    },
  };

  const errors = validateStartupConfig(invalid);
  assert.ok(errors.length >= 10);
  assert.ok(errors.some((item) => item.includes("PORT")));
  assert.ok(errors.some((item) => item.includes("WEB_URL")));
  assert.ok(errors.some((item) => item.includes("API_PUBLIC_URL")));
  assert.ok(errors.some((item) => item.includes("SESSION_TTL_MINUTES")));
  assert.ok(errors.some((item) => item.includes("CONFIG_PROFILES")));
});
