import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppUser } from "@shared";
import type { Request, RequestHandler, Response } from "express";
import { registerAuthSessionRoutes } from "./authSessionRoutes";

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
      post: (path: string, ...handlers: RequestHandler[]) => {
        routes.set(`POST ${path}`, handlers);
      },
    },
  };
};

test("registerAuthSessionRoutes lists sessions with current marker", () => {
  const { app, routes } = createFakeApp();
  const audits: unknown[] = [];
  const sendErrors: Array<{ code: string }> = [];

  registerAuthSessionRoutes(app, {
    requireAuth: ((_req, _res, next) => next()) as RequestHandler,
    requirePermission: () => ((_req, _res, next) => next()) as RequestHandler,
    sessionStore: {
      getSessionIdForToken: () => "sess_1",
      listSessions: () => [
        {
          id: "sess_1",
          userId: user.id,
          user,
          createdAt: "2026-01-01T00:00:00.000Z",
          expiresAt: "2026-01-01T01:00:00.000Z",
          revokedAt: null,
          revokedReason: null,
        },
        {
          id: "sess_2",
          userId: user.id,
          user,
          createdAt: "2026-01-01T00:00:00.000Z",
          expiresAt: "2026-01-01T01:00:00.000Z",
          revokedAt: null,
          revokedReason: null,
        },
      ],
      findSessionById: () => null,
      revokeSessionById: () => 0,
      revokeUserSessions: () => 0,
      revokeSession: () => 0,
    },
    writeActivityAudit: (_req, event) => audits.push(event),
    clearAuthCookies: () => undefined,
    sendError: (_res, _status, code) => sendErrors.push({ code }),
  });

  const handler = routes.get("GET /auth/sessions")?.[1];
  assert.ok(handler);
  const payload: { value?: unknown } = {};
  const req = {
    query: {},
    authToken: "token_1",
  } as unknown as Request;
  const res = {
    json: (value: unknown) => {
      payload.value = value;
      return res;
    },
  } as unknown as Response;
  handler?.(req, res, () => undefined);

  const rows = (payload.value as { data: Array<{ id: string; current?: boolean }> }).data;
  assert.equal(rows.length, 2);
  assert.equal(rows[0]?.current, true);
  assert.equal(rows[1]?.current, false);
  assert.equal(audits.length, 0);
  assert.equal(sendErrors.length, 0);
});

test("registerAuthSessionRoutes validates revoke session id and missing session", () => {
  const { app, routes } = createFakeApp();
  const audits: Array<{ status: string; payload?: unknown }> = [];
  const sendErrors: Array<{ code: string }> = [];

  registerAuthSessionRoutes(app, {
    requireAuth: ((_req, _res, next) => next()) as RequestHandler,
    requirePermission: () => ((_req, _res, next) => next()) as RequestHandler,
    sessionStore: {
      getSessionIdForToken: () => null,
      listSessions: () => [],
      findSessionById: () => null,
      revokeSessionById: () => 0,
      revokeUserSessions: () => 0,
      revokeSession: () => 0,
    },
    writeActivityAudit: (_req, event) => audits.push({ status: event.status, payload: event.payload }),
    clearAuthCookies: () => undefined,
    sendError: (_res, _status, code) => sendErrors.push({ code }),
  });

  const handler = routes.get("POST /auth/sessions/:id/revoke")?.[1];
  assert.ok(handler);
  handler?.({ params: { id: " " }, body: {} } as unknown as Request, {} as Response, () => undefined);
  handler?.({ params: { id: "sess_missing" }, body: {} } as unknown as Request, {} as Response, () => undefined);

  assert.deepEqual(sendErrors.map((entry) => entry.code), [
    "auth_session_id_required",
    "auth_session_not_found",
  ]);
  assert.equal(audits.length, 2);
  assert.equal(audits[0]?.status, "failure");
});

test("registerAuthSessionRoutes handles revoke success and logout all", () => {
  const { app, routes } = createFakeApp();
  const audits: Array<{ action: string; payload?: unknown }> = [];
  const sendErrors: Array<{ code: string }> = [];
  const cleared: { value: boolean } = { value: false };
  let revokedById = 0;
  let revokedAll = 0;

  registerAuthSessionRoutes(app, {
    requireAuth: ((_req, _res, next) => next()) as RequestHandler,
    requirePermission: () => ((_req, _res, next) => next()) as RequestHandler,
    sessionStore: {
      getSessionIdForToken: () => null,
      listSessions: () => [],
      findSessionById: () => ({ id: "sess_1", user }),
      revokeSessionById: () => {
        revokedById += 1;
        return 1;
      },
      revokeUserSessions: () => {
        revokedAll += 2;
        return 2;
      },
      revokeSession: () => 0,
    },
    writeActivityAudit: (_req, event) => audits.push({ action: event.action, payload: event.payload }),
    clearAuthCookies: () => {
      cleared.value = true;
    },
    sendError: (_res, _status, code) => sendErrors.push({ code }),
  });

  const revokeHandler = routes.get("POST /auth/sessions/:id/revoke")?.[1];
  assert.ok(revokeHandler);
  const revokePayload: { value?: unknown } = {};
  revokeHandler?.(
    { params: { id: "sess_1" }, body: { reason: "manual_revoke" } } as unknown as Request,
    {
      json: (value: unknown) => {
        revokePayload.value = value;
      },
    } as unknown as Response,
    () => undefined,
  );

  const logoutHandler = routes.get("POST /auth/logout")?.[1];
  assert.ok(logoutHandler);
  const logoutPayload: { value?: unknown } = {};
  logoutHandler?.(
    { authUser: user, body: { allSessions: true } } as unknown as Request,
    {
      json: (value: unknown) => {
        logoutPayload.value = value;
      },
    } as unknown as Response,
    () => undefined,
  );

  assert.equal(revokedById, 1);
  assert.equal(revokedAll, 2);
  assert.equal(cleared.value, true);
  assert.equal((revokePayload.value as { revoked: boolean }).revoked, true);
  assert.equal((logoutPayload.value as { invalidatedSessions: number }).invalidatedSessions, 2);
  assert.equal(sendErrors.length, 0);
  assert.equal(audits.some((entry) => entry.action === "admin.session.revoke"), true);
  assert.equal(audits.some((entry) => entry.action === "auth.logout"), true);
});
