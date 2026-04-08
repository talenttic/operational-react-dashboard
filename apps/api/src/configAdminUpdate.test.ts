import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import { handleConfigAdminUpdate, resolveMergedConfigAdminPatch } from "./configAdminUpdate";

test("resolveMergedConfigAdminPatch sanitizes body and merges into current patch", () => {
  const result = resolveMergedConfigAdminPatch({
    body: {
      authProviders: {
        direct: { enabled: false },
        saml: { enabled: true, label: "SAML SSO" },
      },
      branding: {
        navLabels: {
          logs: "Events",
        },
      },
      ignored: true,
    },
    currentPatch: {
      branding: {
        appName: "Ops Console",
        navLabels: {
          dashboard: "Home",
          logs: "Logs",
        },
      },
    },
  });

  assert.deepEqual(result.patch, {
    authProviders: {
      direct: { enabled: false },
      saml: { enabled: true, label: "SAML SSO" },
    },
    branding: {
      navLabels: {
        logs: "Events",
      },
    },
  });
  assert.deepEqual(result.mergedPatch, {
    authProviders: {
      direct: { enabled: false },
      saml: { enabled: true, label: "SAML SSO" },
    },
    branding: {
      appName: "Ops Console",
      navLabels: {
        dashboard: "Home",
        logs: "Events",
      },
    },
  });
});

test("resolveMergedConfigAdminPatch returns empty patch for invalid body", () => {
  const result = resolveMergedConfigAdminPatch({
    body: null,
    currentPatch: {
      dbConfigEnabled: true,
    },
  });

  assert.deepEqual(result.patch, {});
  assert.deepEqual(result.mergedPatch, {
    dbConfigEnabled: true,
  });
});

test("handleConfigAdminUpdate merges/saves patch, emits success audit, and returns response", () => {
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
    oidc: { discoveryUrl: "", clientId: "" },
    saml: { entryPoint: "", entityId: "" },
  };
  const calls: { saved?: unknown; audited?: unknown; response?: unknown } = {};

  handleConfigAdminUpdate({
    req: {} as never,
    res: {
      json: (payload) => {
        calls.response = payload;
        return {} as never;
      },
    },
    profile: "default",
    body: {
      branding: {
        appName: "Updated Console",
      },
    },
    readProfilePatch: () => ({
      dbConfigEnabled: true,
    }),
    savePatch: (profile, patch) => {
      calls.saved = { profile, patch };
    },
    resolveRuntimeConfig: () => runtimeConfig,
    writeAdminSuccess: ({ action, payload }) => {
      calls.audited = { action, payload };
    },
  });

  assert.deepEqual(calls.saved, {
    profile: "default",
    patch: {
      dbConfigEnabled: true,
      branding: {
        appName: "Updated Console",
      },
    },
  });
  assert.deepEqual(calls.audited, {
    action: "admin.config.update",
    payload: {
      profile: "default",
      patch: {
        branding: {
          appName: "Updated Console",
        },
      },
    },
  });
  assert.deepEqual(calls.response, {
    ok: true,
    config: runtimeConfig,
  });
});
