import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import { buildRuntimeAdminConfig, handleConfigAdminRead } from "./configAdminRead";

test("buildRuntimeAdminConfig appends allowConfigWrites to runtime config", () => {
  const runtimeConfig: RuntimePublicConfig = {
    source: "db",
    dbConfigEnabled: true,
    activeConfigProfile: "default",
    availableConfigProfiles: ["default", "staging"],
    databaseProvider: "sqlite",
    authProviders: {
      direct: { enabled: true, label: "Email" },
      oidc: { enabled: false, label: "OIDC" },
      saml: { enabled: false, label: "SAML" },
    },
    branding: {
      appName: "Console",
      logoUrl: "/logo.svg",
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

  const payload = buildRuntimeAdminConfig(runtimeConfig, false);
  assert.equal(payload.allowConfigWrites, false);
  assert.equal(payload.activeConfigProfile, "default");
  assert.equal(payload.authProviders.direct.enabled, true);
});

test("handleConfigAdminRead resolves profile, audits success, and returns admin config", () => {
  const runtimeConfig: RuntimePublicConfig = {
    source: "db",
    dbConfigEnabled: true,
    activeConfigProfile: "staging",
    availableConfigProfiles: ["default", "staging"],
    databaseProvider: "sqlite",
    authProviders: {
      direct: { enabled: true, label: "Email" },
      oidc: { enabled: false, label: "OIDC" },
      saml: { enabled: false, label: "SAML" },
    },
    branding: {
      appName: "Console",
      logoUrl: "/logo.svg",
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
  const calls: { audited?: unknown; response?: unknown } = {};

  handleConfigAdminRead({
    req: {} as never,
    res: {
      json: (payload) => {
        calls.response = payload;
        return {} as never;
      },
    },
    rawProfile: " Staging ",
    allowConfigWrites: false,
    getRequestedConfigProfile: (profile) => String(profile).trim().toLowerCase(),
    resolveRuntimeConfig: () => runtimeConfig,
    writeAdminSuccess: ({ action, payload }) => {
      calls.audited = { action, payload };
    },
  });

  assert.deepEqual(calls.audited, {
    action: "admin.config.read",
    payload: { profile: "staging" },
  });
  assert.deepEqual(calls.response, {
    ...runtimeConfig,
    allowConfigWrites: false,
  });
});
