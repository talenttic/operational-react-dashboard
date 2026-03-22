import assert from "node:assert/strict";
import { test } from "node:test";
import { validateSecrets, type SecretValidationInput } from "./secretValidation";

const baseInput = (): SecretValidationInput => ({
  mode: "warn",
  authProviders: {
    directEnabled: true,
    oidcEnabled: false,
  },
  databaseProvider: "sqlite",
  directAuthPassword: "Very-Strong-Password-2026!",
  oidcClientSecret: "",
  supabaseServiceRoleKey: "",
});

test("validateSecrets returns no issues for strong direct auth setup", () => {
  const result = validateSecrets(baseInput());
  assert.equal(result.issueCount, 0);
  assert.equal(result.highSeverityCount, 0);
});

test("validateSecrets reports weak direct auth password", () => {
  const result = validateSecrets({
    ...baseInput(),
    directAuthPassword: "admin123!",
  });
  assert.ok(result.issueCount >= 1);
  assert.ok(result.issues.some((issue) => issue.key === "DIRECT_AUTH_PASSWORD"));
});

test("validateSecrets reports missing supabase key when supabase-direct is selected", () => {
  const result = validateSecrets({
    ...baseInput(),
    databaseProvider: "supabase-direct",
    supabaseServiceRoleKey: "",
  });
  assert.ok(result.issues.some((issue) => issue.key === "SUPABASE_SERVICE_ROLE_KEY"));
});

test("validateSecrets off mode skips checks", () => {
  const result = validateSecrets({
    ...baseInput(),
    mode: "off",
    directAuthPassword: "admin123!",
  });
  assert.equal(result.enabled, false);
  assert.equal(result.issueCount, 0);
});
