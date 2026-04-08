import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import type { AppUser, RuntimePublicConfig } from "@shared";
import {
  createDirectLoginHandler,
  createOidcCallbackHandler,
  createOidcStartHandler,
  createSamlAcsHandler,
  createSamlStartHandler,
} from "./ssoHandlers";

const user: AppUser = {
  id: "user_1",
  email: "user@example.com",
  name: "User One",
  role: "admin",
};

const createResponse = () => {
  const redirected: { value: string | null } = { value: null };
  const jsonBody: { value: unknown } = { value: null };
  const res = {
    redirect: (value: string) => {
      redirected.value = value;
      return res;
    },
    json: (value: unknown) => {
      jsonBody.value = value;
      return res;
    },
  } as unknown as Response;
  return { res, redirected, jsonBody };
};

const createRequest = (input: { query?: Record<string, unknown>; body?: unknown; headers?: Record<string, string> }) =>
  ({
    query: input.query ?? {},
    body: input.body ?? {},
    header: (name: string) => input.headers?.[name.toLowerCase()],
  }) as unknown as Request;

const runtimeConfig = {
  authProviders: {
    direct: { enabled: true },
    oidc: { enabled: true },
    saml: { enabled: true },
  },
  oidc: {
    discoveryUrl: "https://idp.example/.well-known/openid-configuration",
    clientId: "client_1",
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
    entityId: "entity_1",
    entryPoint: "https://idp.example/saml/start",
  },
} as unknown as RuntimePublicConfig;

test("createOidcCallbackHandler redirects with mapped missing-state failure", async () => {
  const audits: unknown[] = [];
  const handler = createOidcCallbackHandler({
    oidcPendingStates: new Map(),
    env: {
      redirectUri: "https://app.example/auth/oidc/callback",
      postLoginRedirectUrl: "https://app.example/login",
      clientSecret: "",
      adminEmails: [],
      roleClaimKeys: [],
      adminRoleValues: [],
    },
    resolveRoleFromOidcClaims: () => "user",
    userStore: {
      upsertSsoUser: () => user,
    },
    finalizeLogin: () => ({ token: "token", user }),
    setAuthCookies: () => undefined,
    createSsoRedirectUrl: () => "https://app.example/login?ssoUser=1",
    createSsoErrorRedirectUrl: (message, redirect) => `${redirect}?ssoError=${encodeURIComponent(message)}`,
    writeActivityAudit: (_req, input) => audits.push(input),
  });

  const { res, redirected } = createResponse();
  await handler(createRequest({ query: {} }), res, runtimeConfig);

  assert.equal(redirected.value?.includes("Missing%20OIDC%20callback%20state%2Fcode"), true);
  assert.equal(audits.length, 1);
});

test("createSamlAcsHandler redirects when relay state is invalid", async () => {
  const audits: unknown[] = [];
  const handler = createSamlAcsHandler({
    samlPendingStates: new Map(),
    env: {
      trustProxyAssertion: false,
      allowUnsignedAssertion: true,
      idpCert: "",
      roleAttributeNames: ["roles"],
      adminEmails: [],
      adminRoleValues: [],
      postLoginRedirectUrl: "https://app.example/login",
    },
    resolveRoleFromSamlIdentity: () => "user",
    validateSignedAssertion: async () => null,
    userStore: {
      upsertSsoUser: () => user,
    },
    finalizeLogin: () => ({ token: "token", user }),
    setAuthCookies: () => undefined,
    createSsoRedirectUrl: () => "https://app.example/login?ssoUser=1",
    createSsoErrorRedirectUrl: (message, redirect) => `${redirect}?ssoError=${encodeURIComponent(message)}`,
    writeActivityAudit: (_req, input) => audits.push(input),
  });

  const { res, redirected } = createResponse();
  await handler(
    createRequest({
      body: { RelayState: "missing_relay" },
    }),
    res,
    runtimeConfig,
  );

  assert.equal(redirected.value?.includes("Invalid%20or%20expired%20SAML%20RelayState"), true);
  assert.equal(audits.length, 1);
});

test("createOidcStartHandler writes start-state and returns redirectUrl payload", async () => {
  const oidcPendingStates = new Map<string, { createdAt: number; nonce: string }>();
  const sentErrors: Array<{ status: number; code: string; message: string }> = [];
  const handler = createOidcStartHandler({
    oidcPendingStates,
    env: {
      redirectUri: "https://app.example/auth/oidc/callback",
      scopes: "openid profile email",
    },
    sendError: (_res, status, code, message) => sentErrors.push({ status, code, message }),
    fetchOidcDiscoveryDocument: async () => ({
      authorization_endpoint: "https://idp.example/authorize",
      token_endpoint: "https://idp.example/token",
    }),
    generateId: (() => {
      const values = ["state_1", "nonce_1"];
      return () => values.shift() ?? "id_fallback";
    })(),
    nowMs: () => 1000,
  });

  const { res, jsonBody } = createResponse();
  await handler(createRequest({}), res, runtimeConfig);

  assert.equal(sentErrors.length, 0);
  const body = jsonBody.value as { redirectUrl?: string };
  assert.equal(typeof body.redirectUrl, "string");
  assert.equal(body.redirectUrl?.includes("state=state_1"), true);
  assert.equal(body.redirectUrl?.includes("nonce=nonce_1"), true);
  assert.equal(oidcPendingStates.has("state_1"), true);
});

test("createSamlStartHandler enforces validation-mode guard", () => {
  const samlPendingStates = new Map<string, { createdAt: number }>();
  const sentErrors: Array<{ status: number; code: string; message: string }> = [];
  const handler = createSamlStartHandler({
    samlPendingStates,
    env: {
      trustProxyAssertion: false,
      allowUnsignedAssertion: false,
      idpCert: "",
    },
    sendError: (_res, status, code, message) => sentErrors.push({ status, code, message }),
  });

  const { res } = createResponse();
  handler(createRequest({}), res, runtimeConfig);

  assert.equal(sentErrors.length, 1);
  assert.equal(sentErrors[0]?.code, "auth_saml_acs_mode_missing");
});

test("createDirectLoginHandler returns disabled when direct provider is off", () => {
  const sentErrors: Array<{ status: number; code: string; message: string }> = [];
  const handler = createDirectLoginHandler({
    userStore: {
      authenticateDirect: () => null,
    },
    finalizeLogin: () => ({ token: "token", user }),
    setAuthCookies: () => undefined,
    writeActivityAudit: () => undefined,
    sendError: (_res, status, code, message) => sentErrors.push({ status, code, message }),
  });

  const { res } = createResponse();
  const config = {
    ...runtimeConfig,
    authProviders: { ...runtimeConfig.authProviders, direct: { enabled: false } },
  } as RuntimePublicConfig;
  handler(createRequest({ body: { provider: "direct", email: "user@example.com", password: "password" } }), res, config);

  assert.equal(sentErrors.length, 1);
  assert.equal(sentErrors[0]?.code, "auth_direct_disabled");
});

test("createDirectLoginHandler audits invalid credentials and returns 401", () => {
  const sentErrors: Array<{ status: number; code: string; message: string }> = [];
  const audits: unknown[] = [];
  const handler = createDirectLoginHandler({
    userStore: {
      authenticateDirect: () => null,
    },
    finalizeLogin: () => ({ token: "token", user }),
    setAuthCookies: () => undefined,
    writeActivityAudit: (_req, input) => audits.push(input),
    sendError: (_res, status, code, message) => sentErrors.push({ status, code, message }),
  });

  const { res } = createResponse();
  handler(createRequest({ body: { provider: "direct", email: "user@example.com", password: "bad" } }), res, runtimeConfig);

  assert.equal(sentErrors[0]?.code, "auth_invalid_credentials");
  assert.equal(audits.length, 1);
});

test("createDirectLoginHandler sets cookies and returns payload on success", () => {
  const sentErrors: Array<{ status: number; code: string; message: string }> = [];
  const audits: unknown[] = [];
  const setCookieTokens: string[] = [];
  const handler = createDirectLoginHandler({
    userStore: {
      authenticateDirect: () => user,
    },
    finalizeLogin: () => ({ token: "token_success", user }),
    setAuthCookies: (_res, token) => setCookieTokens.push(token),
    writeActivityAudit: (_req, input) => audits.push(input),
    sendError: (_res, status, code, message) => sentErrors.push({ status, code, message }),
  });

  const { res, jsonBody } = createResponse();
  handler(createRequest({ body: { provider: "direct", email: "user@example.com", password: "ok" } }), res, runtimeConfig);

  assert.equal(sentErrors.length, 0);
  assert.deepEqual(setCookieTokens, ["token_success"]);
  assert.equal(audits.length, 1);
  assert.equal((jsonBody.value as { token?: string }).token, "token_success");
});
