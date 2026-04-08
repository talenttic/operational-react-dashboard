import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDatabaseStatusResponse, buildHealthResponse } from "./apiStatus";

test("buildHealthResponse includes config source, provider, and status", () => {
  const payload = buildHealthResponse({
    runtimeConfig: {
      source: "db",
      dbConfigEnabled: true,
      activeConfigProfile: "default",
      availableConfigProfiles: ["default"],
      databaseProvider: "postgres",
      authProviders: {
        direct: { enabled: true, label: "Direct" },
        oidc: { enabled: false, label: "OIDC" },
        saml: { enabled: false, label: "SAML" },
      },
      branding: {
        appName: "App",
        logoUrl: "",
        primaryColor: "#000000",
        navLabels: {
          dashboard: "Dashboard",
          workflows: "Workflows",
          logs: "Logs",
          settings: "Settings",
          admin: "Admin",
          authDiagnostics: "Auth",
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
    },
    databaseStatus: {
      provider: "postgres",
      ready: false,
      message: "POSTGRES_URL is missing",
    },
  });

  assert.deepEqual(payload, {
    ok: true,
    configSource: "db",
    databaseProvider: "postgres",
    databaseStatus: {
      provider: "postgres",
      ready: false,
      message: "POSTGRES_URL is missing",
    },
  });
});

test("buildDatabaseStatusResponse passes through database status object", () => {
  const status = {
    provider: "sqlite" as const,
    ready: true,
    message: "Using sqlite file at /tmp/app.sqlite",
  };
  assert.deepEqual(buildDatabaseStatusResponse(status), status);
});
