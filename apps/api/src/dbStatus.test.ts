import assert from "node:assert/strict";
import { test } from "node:test";
import { createDatabaseStatusResolver } from "./dbStatus";

test("createDatabaseStatusResolver returns sqlite ready status", () => {
  const resolve = createDatabaseStatusResolver({
    sqlitePath: "/tmp/app.sqlite",
    postgresUrl: "",
    supabaseUrl: "",
    supabaseServiceRoleKey: "",
  });

  const status = resolve({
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
  });

  assert.deepEqual(status, {
    provider: "sqlite",
    ready: true,
    message: "Using sqlite file at /tmp/app.sqlite",
  });
});

test("createDatabaseStatusResolver handles postgres and supabase readiness", () => {
  const resolve = createDatabaseStatusResolver({
    sqlitePath: "/tmp/app.sqlite",
    postgresUrl: "",
    supabaseUrl: "https://supabase.example.com",
    supabaseServiceRoleKey: "",
  });

  const postgresStatus = resolve({
    source: "env",
    dbConfigEnabled: false,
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
  });

  assert.deepEqual(postgresStatus, {
    provider: "postgres",
    ready: false,
    message: "POSTGRES_URL is missing",
  });

  const supabaseStatus = resolve({
    source: "env",
    dbConfigEnabled: false,
    activeConfigProfile: "default",
    availableConfigProfiles: ["default"],
    databaseProvider: "supabase-direct",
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
  });

  assert.deepEqual(supabaseStatus, {
    provider: "supabase-direct",
    ready: false,
    message: "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing",
  });
});
