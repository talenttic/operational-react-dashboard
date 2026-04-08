import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import { createConfigAdminExportPayload, readConfigAdminImportPatch } from "./configAdminTransfer";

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

test("createConfigAdminExportPayload returns stable payload shape", () => {
  const payload = createConfigAdminExportPayload({
    profile: "staging",
    patch: { branding: { appName: "Staging Console" } },
    runtime: runtimeConfig,
    nowIso: "2026-04-04T00:00:00.000Z",
  });

  assert.deepEqual(payload, {
    version: 1,
    profile: "staging",
    exportedAt: "2026-04-04T00:00:00.000Z",
    patch: { branding: { appName: "Staging Console" } },
    runtime: runtimeConfig,
  });
});

test("readConfigAdminImportPatch resolves nested patch payload", () => {
  assert.deepEqual(
    readConfigAdminImportPatch({
      patch: {
        authProviders: {
          saml: {
            enabled: true,
          },
        },
      },
    }),
    {
      authProviders: {
        saml: {
          enabled: true,
        },
      },
    },
  );
});

test("readConfigAdminImportPatch resolves direct patch payload", () => {
  assert.deepEqual(
    readConfigAdminImportPatch({
      dbConfigEnabled: false,
      databaseProvider: "postgres",
    }),
    {
      dbConfigEnabled: false,
      databaseProvider: "postgres",
    },
  );
});
