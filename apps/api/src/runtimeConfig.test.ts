import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import {
  DEFAULT_CONFIG_PROFILE,
  applyRuntimeConfigPatch,
  mergeRuntimeConfigPatches,
  normalizeConfigProfile,
  resolveImportRuntimeConfigPatch,
  sanitizeRuntimeConfigPatch,
} from "./runtimeConfig";

const baseConfig: RuntimePublicConfig = {
  source: "env",
  dbConfigEnabled: false,
  activeConfigProfile: "default",
  availableConfigProfiles: ["default", "staging"],
  databaseProvider: "sqlite",
  authProviders: {
    direct: { enabled: true, label: "Direct" },
    oidc: { enabled: false, label: "OIDC" },
    saml: { enabled: false, label: "SAML" },
  },
  branding: {
    appName: "Admin Console",
    logoUrl: "",
    primaryColor: "#0f766e",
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

test("normalizeConfigProfile sanitizes profile keys and falls back on invalid input", () => {
  assert.equal(DEFAULT_CONFIG_PROFILE, "default");
  assert.equal(normalizeConfigProfile("staging"), "staging");
  assert.equal(normalizeConfigProfile("Prod_1"), "prod_1");
  assert.equal(normalizeConfigProfile(""), "default");
  assert.equal(normalizeConfigProfile("bad profile"), "default");
  assert.equal(normalizeConfigProfile("..", "fallback"), "fallback");
});

test("sanitizeRuntimeConfigPatch keeps only allowed runtime config patch fields", () => {
  const sanitized = sanitizeRuntimeConfigPatch({
    dbConfigEnabled: true,
    databaseProvider: "postgres",
    authProviders: {
      direct: { enabled: false, label: "Password" },
      oidc: { enabled: true, label: "OIDC SSO" },
      bad: { enabled: true },
    },
    branding: {
      appName: "Ops",
      logoUrl: "https://example.com/logo.png",
      primaryColor: "#123456",
      navLabels: {
        dashboard: "Home",
        logs: "Events",
        unknown: "x",
      },
      ignored: "x",
    },
    discovery: {
      allowClientSessionCreation: true,
      aiAssistEnabled: true,
      verificationCodeLength: 7,
      verificationMaxAttempts: 6,
      verificationLockMinutes: 12,
      customGuardrailPrompts: [],
      customGuardrailRules: [],
      customGuardrailPrompts: [],
      customGuardrailRules: [],
      ignored: "x",
    
    },
    oidc: {
      discoveryUrl: "https://issuer/.well-known/openid-configuration",
      clientId: "client-id",
      secret: "ignored",
    },
    saml: {
      entryPoint: "https://idp/sso",
      entityId: "urn:app",
    },
    unknown: "ignored",
  });

  assert.deepEqual(sanitized, {
    dbConfigEnabled: true,
    databaseProvider: "postgres",
    authProviders: {
      direct: { enabled: false, label: "Password" },
      oidc: { enabled: true, label: "OIDC SSO" },
    },
    branding: {
      appName: "Ops",
      logoUrl: "https://example.com/logo.png",
      primaryColor: "#123456",
      navLabels: {
        dashboard: "Home",
        logs: "Events",
      },
    },
    discovery: {
      allowClientSessionCreation: true,
      aiAssistEnabled: true,
      verificationCodeLength: 7,
      verificationMaxAttempts: 6,
      verificationLockMinutes: 12,
      customGuardrailPrompts: [],
      customGuardrailRules: [],
      customGuardrailPrompts: [],
      customGuardrailRules: [],
    
    },
    oidc: {
      discoveryUrl: "https://issuer/.well-known/openid-configuration",
      clientId: "client-id",
    },
    saml: {
      entryPoint: "https://idp/sso",
      entityId: "urn:app",
    },
  });
});

test("mergeRuntimeConfigPatches deep-merges nested runtime patch sections", () => {
  const merged = mergeRuntimeConfigPatches(
    {
      authProviders: {
        direct: { enabled: true, label: "Direct" },
      },
      branding: {
        appName: "A",
        navLabels: {
          dashboard: "Dash",
          logs: "Logs",
        },
      },
    },
    {
      authProviders: {
        direct: { enabled: false },
        saml: { enabled: true, label: "SAML SSO" },
      },
      branding: {
        primaryColor: "#101010",
        navLabels: {
          logs: "Events",
        },
      },
    },
  );

  assert.deepEqual(merged.authProviders?.direct, { enabled: false });
  assert.deepEqual(merged.authProviders?.saml, { enabled: true, label: "SAML SSO" });
  assert.equal(merged.branding?.appName, "A");
  assert.equal(merged.branding?.primaryColor, "#101010");
  assert.equal(merged.branding?.navLabels?.dashboard, "Dash");
  assert.equal(merged.branding?.navLabels?.logs, "Events");
});

test("applyRuntimeConfigPatch overlays patch values while preserving base defaults", () => {
  const merged = applyRuntimeConfigPatch(baseConfig, {
    dbConfigEnabled: true,
    authProviders: {
      oidc: { enabled: true },
    },
    branding: {
      appName: "Enterprise Ops",
      navLabels: {
        workflows: "Automations",
      },
    },
    oidc: {
      clientId: "app-client",
    },
  });

  assert.equal(merged.dbConfigEnabled, true);
  assert.equal(merged.authProviders.oidc.enabled, true);
  assert.equal(merged.authProviders.oidc.label, "OIDC");
  assert.equal(merged.branding.appName, "Enterprise Ops");
  assert.equal(merged.branding.navLabels.workflows, "Automations");
  assert.equal(merged.branding.navLabels.logs, "Logs");
  assert.equal(merged.oidc.clientId, "app-client");
  assert.equal(merged.databaseProvider, "sqlite");
});

test("resolveImportRuntimeConfigPatch supports payload or envelope input", () => {
  const fromEnvelope = resolveImportRuntimeConfigPatch({
    patch: {
      branding: {
        appName: "From envelope",
      },
    },
  });
  const fromPayload = resolveImportRuntimeConfigPatch({
    branding: {
      appName: "From payload",
    },
  });

  assert.equal(fromEnvelope.branding?.appName, "From envelope");
  assert.equal(fromPayload.branding?.appName, "From payload");
});
