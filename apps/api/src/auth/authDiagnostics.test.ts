import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import { buildAuthDiagnostics } from "./authDiagnostics";

const createRuntimeConfig = (): RuntimePublicConfig =>
  ({
    authProviders: {
      direct: { enabled: true },
      oidc: { enabled: true },
      saml: { enabled: true },
    },
    oidc: {
      discoveryUrl: "https://idp.example/.well-known/openid-configuration",
      clientId: "oidc_client",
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
    saml: {
      entryPoint: "https://idp.example/saml/start",
    },
  }) as RuntimePublicConfig;

test("buildAuthDiagnostics composes readiness and runtime sections", () => {
  const diagnostics = buildAuthDiagnostics({
    runtimeConfig: createRuntimeConfig(),
    oidcEnv: {
      redirectUri: "https://app.example/auth/oidc/callback",
      roleClaimKeys: ["roles"],
      adminRoleValues: ["admin"],
      postLoginRedirectUrl: "https://app.example/login",
    },
    samlEnv: {
      trustProxyAssertion: false,
      allowUnsignedAssertion: true,
      idpCert: "",
      callbackUrl: "https://app.example/auth/saml/acs",
      roleAttributeNames: ["roles"],
      adminRoleValues: ["admin"],
      postLoginRedirectUrl: "https://app.example/login",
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
      timeoutMs: 3000,
      url: "https://logs.example/sink",
    },
    appLogExternalSink: {
      enabled: true,
    },
    appLogRuntimeSettings: {
      retentionDays: 30,
      exportRetentionDays: 60,
      purgeIntervalMinutes: 30,
      purgeEnabled: true,
      redactionEnabled: true,
    },
    csrfBypassAnalysis: {
      enabled: true,
      tokenCount: 2,
      weakCount: 0,
    },
    secretValidation: {
      mode: "strict",
      enabled: true,
      issueCount: 1,
      highSeverityCount: 0,
    },
    pendingOidcStatesCount: 3,
  });

  assert.equal(diagnostics.oidc.ready, true);
  assert.equal(diagnostics.saml.ready, true);
  assert.equal(diagnostics.runtime.pendingOidcStates, 3);
  assert.equal(diagnostics.runtime.observability.externalLogSink.urlConfigured, true);
  assert.equal(diagnostics.runtime.postLoginRedirects.oidc, "https://app.example/login");
});

test("buildAuthDiagnostics flags missing provider config", () => {
  const runtimeConfig = createRuntimeConfig();
  runtimeConfig.oidc.discoveryUrl = "";
  runtimeConfig.saml.entryPoint = "";

  const diagnostics = buildAuthDiagnostics({
    runtimeConfig,
    oidcEnv: {
      redirectUri: "",
      roleClaimKeys: [],
      adminRoleValues: [],
      postLoginRedirectUrl: "https://app.example/login",
    },
    samlEnv: {
      trustProxyAssertion: false,
      allowUnsignedAssertion: false,
      idpCert: "",
      callbackUrl: "",
      roleAttributeNames: [],
      adminRoleValues: [],
      postLoginRedirectUrl: "https://app.example/login",
    },
    auditEnv: {
      purgeEnabled: false,
      retentionDays: 30,
      purgeIntervalMinutes: 120,
    },
    observabilityEnv: {
      structuredRequestLogsEnabled: false,
      metricsEnabled: false,
      traceHeaderEnabled: false,
    },
    appLogExternalSinkEnv: {
      timeoutMs: 3000,
      url: "",
    },
    appLogExternalSink: {
      enabled: false,
    },
    appLogRuntimeSettings: {
      retentionDays: 30,
      exportRetentionDays: 60,
      purgeIntervalMinutes: 30,
      purgeEnabled: true,
      redactionEnabled: true,
    },
    csrfBypassAnalysis: {
      enabled: false,
      tokenCount: 0,
      weakCount: 0,
    },
    secretValidation: {
      mode: "warn",
      enabled: false,
      issueCount: 0,
      highSeverityCount: 0,
    },
    pendingOidcStatesCount: 0,
  });

  assert.equal(diagnostics.oidc.ready, false);
  assert.equal(diagnostics.saml.ready, false);
  assert.equal(diagnostics.runtime.observability.externalLogSink.urlConfigured, false);
  assert.equal(diagnostics.oidc.checks[0]?.detail, "Missing OIDC_DISCOVERY_URL");
  assert.equal(diagnostics.saml.checks[0]?.detail, "Missing SAML_ENTRY_POINT");
});
