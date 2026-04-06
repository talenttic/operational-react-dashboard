import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import { createApiRateLimitMiddleware } from "./rateLimit";

const createResponseStub = () => {
  const headers = new Map<string, string>();
  return {
    res: {
      setHeader: (name: string, value: string) => {
        headers.set(name, value);
      },
    } as unknown as Response,
    getHeader: (name: string) => headers.get(name),
  };
};

test("createApiRateLimitMiddleware no-ops when disabled", () => {
  let nextCalled = false;
  let consumed = false;
  const middleware = createApiRateLimitMiddleware({
    enabled: false,
    getSourceIp: () => "10.0.0.1",
    isAuthRateLimitedRoute: () => true,
    isAdminRateLimitedRoute: () => true,
    authRateLimiter: {
      consume: () => {
        consumed = true;
        return { allowed: true, retryAfterSeconds: 0 };
      },
    },
    adminRateLimiter: {
      consume: () => {
        consumed = true;
        return { allowed: true, retryAfterSeconds: 0 };
      },
    },
    sendError: () => undefined,
  });

  middleware({ method: "GET", path: "/" } as Request, {} as Response, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(consumed, false);
});

test("createApiRateLimitMiddleware sends auth 429 with Retry-After when denied", () => {
  const response = createResponseStub();
  let nextCalled = false;
  const sendErrors: Array<{ status: number; code: string }> = [];
  const middleware = createApiRateLimitMiddleware({
    enabled: true,
    getSourceIp: () => "10.0.0.2",
    isAuthRateLimitedRoute: () => true,
    isAdminRateLimitedRoute: () => false,
    authRateLimiter: {
      consume: () => ({ allowed: false, retryAfterSeconds: 9 }),
    },
    adminRateLimiter: {
      consume: () => ({ allowed: true, retryAfterSeconds: 0 }),
    },
    sendError: (_res, status, code) => sendErrors.push({ status, code }),
  });

  middleware({ method: "POST", path: "/auth/login" } as Request, response.res, () => {
    nextCalled = true;
  });
  assert.equal(response.getHeader("Retry-After"), "9");
  assert.deepEqual(sendErrors, [{ status: 429, code: "rate_limit_auth" }]);
  assert.equal(nextCalled, false);
});

test("createApiRateLimitMiddleware sends admin 429 with Retry-After when denied", () => {
  const response = createResponseStub();
  let nextCalled = false;
  const sendErrors: Array<{ status: number; code: string }> = [];
  const middleware = createApiRateLimitMiddleware({
    enabled: true,
    getSourceIp: () => "10.0.0.3",
    isAuthRateLimitedRoute: () => false,
    isAdminRateLimitedRoute: () => true,
    authRateLimiter: {
      consume: () => ({ allowed: true, retryAfterSeconds: 0 }),
    },
    adminRateLimiter: {
      consume: () => ({ allowed: false, retryAfterSeconds: 4 }),
    },
    sendError: (_res, status, code) => sendErrors.push({ status, code }),
  });

  middleware({ method: "GET", path: "/rbac/roles" } as Request, response.res, () => {
    nextCalled = true;
  });
  assert.equal(response.getHeader("Retry-After"), "4");
  assert.deepEqual(sendErrors, [{ status: 429, code: "rate_limit_admin" }]);
  assert.equal(nextCalled, false);
});

test("createApiRateLimitMiddleware advances to next when limits allow", () => {
  let nextCalled = false;
  const middleware = createApiRateLimitMiddleware({
    enabled: true,
    getSourceIp: () => "10.0.0.4",
    isAuthRateLimitedRoute: () => true,
    isAdminRateLimitedRoute: () => true,
    authRateLimiter: {
      consume: () => ({ allowed: true, retryAfterSeconds: 0 }),
    },
    adminRateLimiter: {
      consume: () => ({ allowed: true, retryAfterSeconds: 0 }),
    },
    sendError: () => undefined,
  });

  middleware({ method: "POST", path: "/auth/login" } as Request, {} as Response, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});
