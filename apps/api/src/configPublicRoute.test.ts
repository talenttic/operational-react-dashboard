import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import { handleConfigPublicRead } from "./configPublicRoute";

test("handleConfigPublicRead resolves profile and emits runtime config", () => {
  const runtimeConfig: RuntimePublicConfig = {
    source: "db",
    dbConfigEnabled: true,
    activeConfigProfile: "staging",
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
    oidc: { discoveryUrl: "", clientId: "" },
    saml: { entryPoint: "", entityId: "" },
  };
  let responseBody: unknown;

  handleConfigPublicRead({
    req: {} as never,
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    rawProfile: " Staging ",
    getRequestedConfigProfile: (profile) => String(profile).trim().toLowerCase(),
    resolveRuntimeConfig: () => runtimeConfig,
  });

  assert.deepEqual(responseBody, runtimeConfig);
});
