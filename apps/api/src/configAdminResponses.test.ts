import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import { buildConfigAdminImportResponse, buildConfigAdminUpdateResponse } from "./configAdminResponses";

const runtimeConfig: RuntimePublicConfig = {
  source: "db",
  dbConfigEnabled: true,
  activeConfigProfile: "default",
  availableConfigProfiles: ["default", "staging"],
  databaseProvider: "sqlite",
  authProviders: {
    direct: { enabled: true, label: "Direct" },
    oidc: { enabled: false, label: "OIDC" },
    saml: { enabled: false, label: "SAML" },
  },
  branding: {
    appName: "Console",
    logoUrl: "",
    primaryColor: "#0f172a",
    navLabels: {
      dashboard: "Dashboard",
      workflows: "Workflows",
      logs: "Logs",
      settings: "Settings",
      admin: "Admin",
      authDiagnostics: "Auth Diagnostics",
      rbac: "RBAC",
      rbacAudit: "RBAC Audit",
    },
  },
  discovery: {
    allowClientSessionCreation: false,
      aiAssistEnabled: false,
      verificationCodeLength: 6,
      verificationMaxAttempts: 5,
      verificationLockMinutes: 10,
      customGuardrailPrompts: [],
      customGuardrailRules: [],
  },
  oidc: {
    discoveryUrl: "",
    clientId: "",
  },
  saml: {
    entryPoint: "",
    entityId: "",
  },
};

test("buildConfigAdminUpdateResponse returns stable update response shape", () => {
  assert.deepEqual(buildConfigAdminUpdateResponse({ config: runtimeConfig }), {
    ok: true,
    config: runtimeConfig,
  });
});

test("buildConfigAdminImportResponse returns stable import response shape", () => {
  assert.deepEqual(
    buildConfigAdminImportResponse({
      profile: "staging",
      config: runtimeConfig,
    }),
    {
      ok: true,
      profile: "staging",
      config: runtimeConfig,
    },
  );
});
