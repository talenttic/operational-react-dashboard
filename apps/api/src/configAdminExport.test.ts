import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import { handleConfigAdminExport } from "./configAdminExport";

test("handleConfigAdminExport resolves profile, audits success, and returns export payload", () => {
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

  const calls: { audited?: unknown; response?: unknown } = {};
  handleConfigAdminExport({
    req: {} as never,
    res: {
      json: (payload) => {
        calls.response = payload;
        return {} as never;
      },
    },
    rawProfile: " Staging ",
    getRequestedConfigProfile: (profile) => String(profile).trim().toLowerCase(),
    resolveRuntimeConfig: () => runtimeConfig,
    readProfilePatch: () => ({ branding: { appName: "Staging Console" } }),
    writeAdminSuccess: ({ action, payload }) => {
      calls.audited = { action, payload };
    },
  });

  assert.deepEqual(calls.audited, {
    action: "admin.config.export",
    payload: { profile: "staging" },
  });
  const response = calls.response as {
    version: number;
    profile: string;
    patch: { branding?: { appName?: string } };
    runtime: RuntimePublicConfig;
    exportedAt: string;
  };
  assert.equal(response.version, 1);
  assert.equal(response.profile, "staging");
  assert.equal(response.patch.branding?.appName, "Staging Console");
  assert.equal(response.runtime.activeConfigProfile, "staging");
  assert.equal(typeof response.exportedAt, "string");
});
