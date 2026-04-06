import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import { createAuthHttpSessionHelpers } from "./httpSession";

const createRequest = (headers: Record<string, string | undefined>): Request =>
  ({
    header: (name: string) => headers[name.toLowerCase()],
  }) as unknown as Request;

const createResponse = () => {
  const captured = new Map<string, unknown>();
  const response = {
    setHeader: (name: string, value: unknown) => {
      captured.set(name, value);
      return response;
    },
  } as unknown as Response;

  return {
    response,
    getHeaderValue: (name: string) => captured.get(name),
  };
};

const helpers = createAuthHttpSessionHelpers(
  {
    sessionCookieName: "session_token",
    csrfCookieName: "csrf_token",
    ttlMinutes: 30,
    cookieSecure: false,
    cookieSameSite: "lax",
  },
  {
    createCsrfToken: () => "csrf-fixed",
  },
);

test("cookie serializers include expected attributes", () => {
  const sessionCookie = helpers.serializeSessionCookie("abc123");
  const csrfCookie = helpers.serializeCsrfCookie("csrf123");

  assert.equal(sessionCookie.includes("session_token=abc123"), true);
  assert.equal(sessionCookie.includes("HttpOnly"), true);
  assert.equal(sessionCookie.includes("SameSite=Lax"), true);
  assert.equal(sessionCookie.includes("Max-Age=1800"), true);
  assert.equal(csrfCookie.includes("csrf_token=csrf123"), true);
  assert.equal(csrfCookie.includes("HttpOnly"), false);
});

test("setAuthCookies and clearAuthCookies write both cookie headers", () => {
  const { response, getHeaderValue } = createResponse();

  helpers.setAuthCookies(response, "session-fixed");
  const setCookies = getHeaderValue("Set-Cookie") as string[];
  assert.equal(Array.isArray(setCookies), true);
  assert.equal(setCookies.length, 2);
  assert.equal(setCookies[0].includes("session_token=session-fixed"), true);
  assert.equal(setCookies[1].includes("csrf_token=csrf-fixed"), true);

  helpers.clearAuthCookies(response);
  const clearedCookies = getHeaderValue("Set-Cookie") as string[];
  assert.equal(clearedCookies.length, 2);
  assert.equal(clearedCookies[0].includes("Max-Age=0"), true);
  assert.equal(clearedCookies[1].includes("Max-Age=0"), true);
});

test("getSessionToken prefers bearer token over cookie and csrf validation is strict", () => {
  const reqWithBearerAndCookie = createRequest({
    authorization: "Bearer bearer-token",
    cookie: "session_token=cookie-token; csrf_token=csrf-token",
  });
  const resolvedBearer = helpers.getSessionToken(reqWithBearerAndCookie);
  assert.equal(resolvedBearer?.source, "bearer");
  assert.equal(resolvedBearer?.token, "bearer-token");

  const reqWithCookieOnly = createRequest({
    cookie: "session_token=cookie-token; csrf_token=csrf-token",
  });
  const resolvedCookie = helpers.getSessionToken(reqWithCookieOnly);
  assert.equal(resolvedCookie?.source, "cookie");
  assert.equal(resolvedCookie?.token, "cookie-token");

  assert.equal(helpers.validateCsrfToken("token_a", "token_a"), true);
  assert.equal(helpers.validateCsrfToken("token_a", "token_b"), false);
  assert.equal(helpers.validateCsrfToken("short", "longer"), false);
  assert.equal(helpers.validateCsrfToken(undefined, "token_a"), false);
});
