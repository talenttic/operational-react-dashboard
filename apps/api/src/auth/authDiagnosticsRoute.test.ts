import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import type { AppLogSettings } from "../appLogs";
import { handleAuthDiagnosticsRead } from "./authDiagnosticsRoute";

test("handleAuthDiagnosticsRead builds diagnostics from runtime/env inputs and responds", () => {
  const runtimeConfig: RuntimePublicConfig = {
    source: "env",
    dbConfigEnabled: false,
    activeConfigProfile: "default",
    availableConfigProfiles: ["default"],
    databaseProvider: "sqlite",
    authProviders: {
      direct: { enabled: true, label: "Direct" },
      oidc: { enabled: false, label: "OIDC" },
      saml: { enabled: false, label: "SAML" },
    },
    branding: {
      appName: "Enterprise Dashboard",
      logoUrl: "",
      primaryColor: "#1f2937",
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

  const appLogRuntimeSettings: AppLogSettings = {
    retentionDays: 30,
    exportRetentionDays: 90,
    purgeIntervalMinutes: 60,
    purgeEnabled: true,
    redactionEnabled: true,
  };

  let responseBody: unknown;
  handleAuthDiagnosticsRead({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    resolveRuntimeConfig: () => runtimeConfig,
    oidcEnv: {
      redirectUri: "http://localhost:3000/auth/oidc/callback",
      roleClaimKeys: ["groups", "roles"],
      adminRoleValues: ["admin"],
      postLoginRedirectUrl: "http://localhost:3000/",
    },
    samlEnv: {
      trustProxyAssertion: false,
      allowUnsignedAssertion: false,
      idpCert: "",
      callbackUrl: "http://localhost:3000/auth/saml/acs",
      roleAttributeNames: ["role", "groups"],
      adminRoleValues: ["admin"],
      postLoginRedirectUrl: "http://localhost:3000/",
    },
    auditEnv: {
      purgeEnabled: true,
      retentionDays: 90,
      purgeIntervalMinutes: 60,
    },
    observabilityEnv: {
      structuredRequestLogsEnabled: true,
      metricsEnabled: true,
      traceHeaderEnabled: true,
    },
    appLogExternalSinkEnv: {
      timeoutMs: 5000,
      url: "https://logs.example.com/ingest",
    },
    appLogExternalSink: {
      enabled: true,
    },
    appLogRuntimeSettings,
    csrfBypassAnalysis: {
      enabled: false,
      tokenCount: 0,
      weakCount: 0,
    },
    secretValidation: {
      mode: "warn",
      enabled: true,
      issueCount: 0,
      highSeverityCount: 0,
    },
    pendingOidcStatesCount: 2,
  });

  assert.equal(typeof responseBody, "object");
  assert.ok(responseBody && "runtime" in (responseBody as Record<string, unknown>));
  const runtime = (responseBody as { runtime: { pendingOidcStates: number } }).runtime;
  assert.equal(runtime.pendingOidcStates, 2);
});
