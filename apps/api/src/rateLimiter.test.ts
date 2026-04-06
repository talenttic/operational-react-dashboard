import assert from "node:assert/strict";
import { test } from "node:test";
import { FixedWindowRateLimiter } from "./rateLimiter";

test("FixedWindowRateLimiter allows up to max requests in a window", () => {
  const limiter = new FixedWindowRateLimiter(2, 10_000);
  assert.deepEqual(limiter.consume("admin:1"), { allowed: true, retryAfterSeconds: 0 });
  assert.deepEqual(limiter.consume("admin:1"), { allowed: true, retryAfterSeconds: 0 });
  const denied = limiter.consume("admin:1");
  assert.equal(denied.allowed, false);
  assert.equal(denied.retryAfterSeconds >= 1, true);
});

test("FixedWindowRateLimiter tracks request keys independently", () => {
  const limiter = new FixedWindowRateLimiter(1, 10_000);
  assert.deepEqual(limiter.consume("auth:1"), { allowed: true, retryAfterSeconds: 0 });
  assert.deepEqual(limiter.consume("auth:2"), { allowed: true, retryAfterSeconds: 0 });
  const denied = limiter.consume("auth:1");
  assert.equal(denied.allowed, false);
});
