import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppUser } from "@shared";
import type { Request, Response } from "express";
import {
  createEffectivePermissionKeysResolver,
  createRequireAdmin,
  createRequireAuth,
  createRequirePermission,
  hasPermission,
} from "./permissionGuard";

const user: AppUser = {
  id: "user_1",
  email: "user@example.com",
  name: "User One",
  role: "admin",
};

test("createEffectivePermissionKeysResolver maps user id into store lookup", () => {
  const calls: string[] = [];
  const resolve = createEffectivePermissionKeysResolver({
    getUserEffectivePermissionKeys: (userId) => {
      calls.push(userId);
      return ["logs:list"];
    },
  });

  const permissions = resolve(user);
  assert.deepEqual(permissions, ["logs:list"]);
  assert.deepEqual(calls, ["user_1"]);
});

test("hasPermission supports wildcard and direct key checks", () => {
  assert.equal(hasPermission(["*"], "rbac.roles:list"), true);
  assert.equal(hasPermission(["logs:list"], "logs:list"), true);
  assert.equal(hasPermission(["logs:list"], "rbac.roles:list"), false);
});

test("createRequirePermission denies when auth middleware leaves no user", () => {
  const sendErrors: Array<{ status: number; code: string }> = [];
  const requirePermission = createRequirePermission({
    requireAuth: (_req, _res, next) => next(),
    getEffectivePermissionKeys: () => [],
    sendError: (_res, status, code) => sendErrors.push({ status, code }),
  });

  const middleware = requirePermission("logs:list");
  middleware({} as Request, {} as Response, () => undefined);
  assert.deepEqual(sendErrors, [{ status: 401, code: "auth_unauthorized" }]);
});

test("createRequirePermission denies missing permission and allows matching permission", () => {
  const sendErrors: Array<{ status: number; code: string }> = [];
  const requirePermission = createRequirePermission({
    requireAuth: (_req, _res, next) => next(),
    getEffectivePermissionKeys: (inputUser) => (inputUser.id === "user_1" ? ["logs:list"] : []),
    sendError: (_res, status, code) => sendErrors.push({ status, code }),
  });

  const denied = requirePermission("rbac.roles:list");
  denied({ authUser: user } as unknown as Request, {} as Response, () => undefined);
  assert.deepEqual(sendErrors, [{ status: 403, code: "auth_missing_permission" }]);

  let calledNext = false;
  const allowed = requirePermission("logs:list");
  allowed({ authUser: user } as unknown as Request, {} as Response, () => {
    calledNext = true;
  });
  assert.equal(calledNext, true);
});

test("createRequireAdmin rejects non-admins and allows admins", () => {
  const sendErrors: Array<{ status: number; code: string }> = [];
  const requireAdmin = createRequireAdmin({
    requireAuth: (_req, _res, next) => next(),
    sendError: (_res, status, code) => sendErrors.push({ status, code }),
  });

  let calledNext = false;
  requireAdmin(
    { authUser: { ...user, role: "user" } } as unknown as Request,
    {} as Response,
    () => {
      calledNext = true;
    },
  );
  assert.equal(calledNext, false);
  assert.deepEqual(sendErrors, [{ status: 403, code: "auth_admin_required" }]);

  requireAdmin({ authUser: user } as unknown as Request, {} as Response, () => {
    calledNext = true;
  });
  assert.equal(calledNext, true);
});

test("createRequireAuth denies missing session token and expired sessions", () => {
  const sendErrors: Array<{ status: number; code: string }> = [];
  const requireAuth = createRequireAuth({
    getSessionToken: () => null,
    getActiveSession: () => ({ user }),
    isUnsafeMethod: () => false,
    canBypassCsrf: () => false,
    csrfBypassTokens: [],
    csrfCookieName: "csrf",
    readCookieValue: () => null,
    validateCsrfToken: () => false,
    recordCsrfBypassAudit: () => undefined,
    sendError: (_res, status, code) => sendErrors.push({ status, code }),
  });
  requireAuth({} as Request, {} as Response, () => undefined);
  assert.deepEqual(sendErrors, [{ status: 401, code: "auth_unauthorized" }]);

  const expiredErrors: Array<{ status: number; code: string }> = [];
  const requireAuthExpired = createRequireAuth({
    getSessionToken: () => ({ token: "token_1", source: "bearer" }),
    getActiveSession: () => null,
    isUnsafeMethod: () => false,
    canBypassCsrf: () => false,
    csrfBypassTokens: [],
    csrfCookieName: "csrf",
    readCookieValue: () => null,
    validateCsrfToken: () => false,
    recordCsrfBypassAudit: () => undefined,
    sendError: (_res, status, code) => expiredErrors.push({ status, code }),
  });
  requireAuthExpired({} as Request, {} as Response, () => undefined);
  assert.deepEqual(expiredErrors, [{ status: 401, code: "auth_session_expired" }]);
});

test("createRequireAuth enforces csrf for unsafe cookie sessions and sets auth fields", () => {
  const csrfErrors: Array<{ status: number; code: string }> = [];
  const denied = createRequireAuth({
    getSessionToken: () => ({ token: "token_1", source: "cookie" }),
    getActiveSession: () => ({ user }),
    isUnsafeMethod: () => true,
    canBypassCsrf: () => false,
    csrfBypassTokens: [],
    csrfCookieName: "csrf",
    readCookieValue: () => "cookie-token",
    validateCsrfToken: () => false,
    recordCsrfBypassAudit: () => undefined,
    sendError: (_res, status, code) => csrfErrors.push({ status, code }),
  });
  denied(
    {
      method: "POST",
      path: "/items",
      header: (name: string) => (name === "x-csrf-token" ? "header-token" : undefined),
    } as unknown as Request,
    {} as Response,
    () => undefined,
  );
  assert.deepEqual(csrfErrors, [{ status: 403, code: "auth_csrf_mismatch" }]);

  const audits: Array<{ method: string; path: string }> = [];
  const allowed = createRequireAuth({
    getSessionToken: () => ({ token: "token_2", source: "cookie" }),
    getActiveSession: () => ({ user }),
    isUnsafeMethod: () => true,
    canBypassCsrf: () => true,
    csrfBypassTokens: ["bypass"],
    csrfCookieName: "csrf",
    readCookieValue: () => null,
    validateCsrfToken: () => false,
    recordCsrfBypassAudit: ({ method, path }) => audits.push({ method, path }),
    sendError: () => undefined,
  });
  let calledNext = false;
  const req = {
    method: "POST",
    path: "/mutate",
    header: () => undefined,
  } as unknown as Request;
  allowed(req, {} as Response, () => {
    calledNext = true;
  });
  assert.equal(calledNext, true);
  assert.deepEqual(audits, [{ method: "POST", path: "/mutate" }]);
  const authed = req as unknown as { authUser?: AppUser; authToken?: string; authSource?: string };
  assert.equal(authed.authUser?.id, user.id);
  assert.equal(authed.authToken, "token_2");
  assert.equal(authed.authSource, "cookie");
});
