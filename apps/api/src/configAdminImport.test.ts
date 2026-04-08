import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimeConfigPatch, RuntimePublicConfig } from "@shared";
import { handleConfigAdminImport } from "./configAdminImport";

test("handleConfigAdminImport resolves patch, saves, audits, and returns response payload", () => {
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
    oidc: {
      discoveryUrl: "",
      clientId: "",
    },
    saml: {
      entryPoint: "",
      entityId: "",
    },
  };

  const calls: { saved?: unknown; audited?: unknown; response?: unknown } = {};
  handleConfigAdminImport({
    req: {} as never,
    res: {
      json: (payload) => {
        calls.response = payload;
        return {} as never;
      },
    },
    profile: "staging",
    body: {
      patch: {
        branding: {
          appName: "Staging Console",
        },
      },
    },
    savePatch: (profile, patch) => {
      calls.saved = { profile, patch };
    },
    resolveRuntimeConfig: () => runtimeConfig,
    writeAdminSuccess: ({ action, payload }) => {
      calls.audited = { action, payload };
    },
  });

  assert.deepEqual(calls.saved, {
    profile: "staging",
    patch: {
      branding: {
        appName: "Staging Console",
      },
    },
  });
  assert.deepEqual(calls.audited, {
    action: "admin.config.import",
    payload: {
      profile: "staging",
      patch: {
        branding: {
          appName: "Staging Console",
        },
      },
    },
  });
  assert.deepEqual(calls.response, {
    ok: true,
    profile: "staging",
    config: runtimeConfig,
  });
});
