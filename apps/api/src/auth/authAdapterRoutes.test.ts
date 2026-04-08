import assert from "node:assert/strict";
import { test } from "node:test";
import type { RuntimePublicConfig } from "@shared";
import type { Request, RequestHandler, Response } from "express";
import type { AuthAdapterRegistry } from "./adapters";
import { registerAuthAdapterRoutes } from "./authAdapterRoutes";

const createRuntimeConfig = (): RuntimePublicConfig =>
  ({
    authProviders: {
      direct: { enabled: true },
      oidc: { enabled: true },
      saml: { enabled: true },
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
  }) as RuntimePublicConfig;

const createFakeApp = () => {
  const routes = new Map<string, RequestHandler[]>();
  return {
    routes,
    app: {
      post: (path: string, ...handlers: RequestHandler[]) => {
        routes.set(`POST ${path}`, handlers);
      },
      get: (path: string, ...handlers: RequestHandler[]) => {
        routes.set(`GET ${path}`, handlers);
      },
    },
  };
};

const createRegistry = (calls: string[]): AuthAdapterRegistry => ({
  direct: {
    provider: "direct",
    login: async () => {
      calls.push("direct:login");
    },
  },
  oidc: {
    provider: "oidc",
    startSso: async () => {
      calls.push("oidc:start");
    },
    callback: async () => {
      calls.push("oidc:callback");
    },
  },
  saml: {
    provider: "saml",
    startSso: async () => {
      calls.push("saml:start");
    },
    callback: async () => {
      calls.push("saml:callback");
    },
  },
});

test("registerAuthAdapterRoutes wires login/sso/callback routes", async () => {
  const calls: string[] = [];
  const errors: Array<{ code: string }> = [];
  const { app, routes } = createFakeApp();

  registerAuthAdapterRoutes(app, {
    authAdapters: createRegistry(calls),
    resolveRuntimeConfig: createRuntimeConfig,
    sendError: (_res, _status, code) => {
      errors.push({ code });
    },
    loginValidationMiddleware: ((_req, _res, next) => next()) as RequestHandler,
  });

  const loginHandlers = routes.get("POST /auth/login");
  assert.ok(loginHandlers);
  const loginHandler = loginHandlers?.[1];
  assert.ok(loginHandler);
  await loginHandler?.({ body: { provider: "direct" } } as Request, {} as Response, () => undefined);
  assert.equal(calls.includes("direct:login"), true);

  const ssoHandlers = routes.get("POST /auth/sso/start");
  const ssoHandler = ssoHandlers?.[0];
  assert.ok(ssoHandler);
  await ssoHandler?.({ body: { provider: "oidc" } } as Request, {} as Response, () => undefined);
  assert.equal(calls.includes("oidc:start"), true);

  const oidcHandlers = routes.get("GET /auth/oidc/callback");
  const oidcHandler = oidcHandlers?.[0];
  assert.ok(oidcHandler);
  await oidcHandler?.({} as Request, {} as Response, () => undefined);
  assert.equal(calls.includes("oidc:callback"), true);

  const samlHandlers = routes.get("POST /auth/saml/acs");
  const samlHandler = samlHandlers?.[0];
  assert.ok(samlHandler);
  await samlHandler?.({} as Request, {} as Response, () => undefined);
  assert.equal(calls.includes("saml:callback"), true);

  assert.equal(errors.length, 0);
});

test("registerAuthAdapterRoutes validates sso provider", async () => {
  const calls: string[] = [];
  const errors: Array<{ status: number; code: string }> = [];
  const { app, routes } = createFakeApp();

  registerAuthAdapterRoutes(app, {
    authAdapters: createRegistry(calls),
    resolveRuntimeConfig: createRuntimeConfig,
    sendError: (_res, status, code) => {
      errors.push({ status, code });
    },
    loginValidationMiddleware: ((_req, _res, next) => next()) as RequestHandler,
  });

  const ssoHandler = routes.get("POST /auth/sso/start")?.[0];
  assert.ok(ssoHandler);
  await ssoHandler?.({ body: { provider: "direct" } } as Request, {} as Response, () => undefined);

  assert.equal(calls.length, 0);
  assert.equal(errors.length, 1);
  assert.equal(errors[0]?.code, "auth_sso_provider_invalid");
});

test("registerAuthAdapterRoutes enforces enabled provider and start support", async () => {
  const errors: Array<{ status: number; code: string }> = [];
  const { app, routes } = createFakeApp();
  const registry = createRegistry([]);
  registry.saml.startSso = undefined;

  registerAuthAdapterRoutes(app, {
    authAdapters: registry,
    resolveRuntimeConfig: () =>
      ({
        ...createRuntimeConfig(),
        authProviders: {
          ...createRuntimeConfig().authProviders,
          oidc: { enabled: false },
        },
      }) as RuntimePublicConfig,
    sendError: (_res, status, code) => {
      errors.push({ status, code });
    },
    loginValidationMiddleware: ((_req, _res, next) => next()) as RequestHandler,
  });

  const ssoHandler = routes.get("POST /auth/sso/start")?.[0];
  assert.ok(ssoHandler);
  await ssoHandler?.({ body: { provider: "oidc" } } as Request, {} as Response, () => undefined);
  await ssoHandler?.({ body: { provider: "saml" } } as Request, {} as Response, () => undefined);

  assert.deepEqual(
    errors.map((entry) => entry.code),
    ["auth_sso_provider_disabled", "auth_sso_provider_start_unsupported"],
  );
});
