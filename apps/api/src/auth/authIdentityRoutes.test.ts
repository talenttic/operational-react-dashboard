import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppUser } from "@shared";
import type { Request, RequestHandler, Response } from "express";
import { registerAuthIdentityRoutes } from "./authIdentityRoutes";

const user: AppUser = {
  id: "user_1",
  email: "user@example.com",
  name: "User One",
  role: "admin",
};

const createFakeApp = () => {
  const routes = new Map<string, RequestHandler[]>();
  return {
    routes,
    app: {
      get: (path: string, ...handlers: RequestHandler[]) => {
        routes.set(`GET ${path}`, handlers);
      },
    },
  };
};

test("registerAuthIdentityRoutes wires /auth/permissions with role+permission resolvers", () => {
  const { app, routes } = createFakeApp();

  registerAuthIdentityRoutes(app, {
    requireAuth: ((_req, _res, next) => next()) as RequestHandler,
    getUserRoleNames: (userId) => [`role_for_${userId}`],
    getEffectivePermissionKeys: () => ["rbac.roles:list", "logs:list"],
  });

  const handler = routes.get("GET /auth/permissions")?.[1];
  assert.ok(handler);
  const payload: { value?: unknown } = {};
  handler?.(
    { authUser: user } as unknown as Request,
    {
      json: (value: unknown) => {
        payload.value = value;
      },
    } as unknown as Response,
    () => undefined,
  );

  const value = payload.value as { roles: string[]; permissions: string[] };
  assert.deepEqual(value.roles, ["role_for_user_1"]);
  assert.deepEqual(value.permissions, ["rbac.roles:list", "logs:list"]);
});

test("registerAuthIdentityRoutes wires /auth/me from authed request user", () => {
  const { app, routes } = createFakeApp();

  registerAuthIdentityRoutes(app, {
    requireAuth: ((_req, _res, next) => next()) as RequestHandler,
    getUserRoleNames: () => [],
    getEffectivePermissionKeys: () => [],
  });

  const handler = routes.get("GET /auth/me")?.[1];
  assert.ok(handler);
  const payload: { value?: unknown } = {};
  handler?.(
    { authUser: user } as unknown as Request,
    {
      json: (value: unknown) => {
        payload.value = value;
      },
    } as unknown as Response,
    () => undefined,
  );

  assert.deepEqual(payload.value, { user });
});
