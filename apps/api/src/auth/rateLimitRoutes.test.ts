import assert from "node:assert/strict";
import { test } from "node:test";
import { isAdminRateLimitedRoute, isAuthRateLimitedRoute } from "./rateLimitRoutes";

test("isAuthRateLimitedRoute matches configured auth endpoints", () => {
  assert.equal(isAuthRateLimitedRoute({ method: "POST", path: "/auth/login" }), true);
  assert.equal(isAuthRateLimitedRoute({ method: "POST", path: "/auth/sso/start" }), true);
  assert.equal(isAuthRateLimitedRoute({ method: "GET", path: "/auth/oidc/callback" }), true);
  assert.equal(isAuthRateLimitedRoute({ method: "POST", path: "/auth/saml/acs" }), true);
  assert.equal(isAuthRateLimitedRoute({ method: "POST", path: "/auth/password-reset" }), true);
});

test("isAuthRateLimitedRoute excludes non-auth or wrong-method paths", () => {
  assert.equal(isAuthRateLimitedRoute({ method: "GET", path: "/auth/login" }), false);
  assert.equal(isAuthRateLimitedRoute({ method: "POST", path: "/auth/logout" }), false);
  assert.equal(isAuthRateLimitedRoute({ method: "POST", path: "/config/admin" }), false);
  assert.equal(isAuthRateLimitedRoute({ method: "GET", path: "/auth/saml/acs" }), false);
});

test("isAdminRateLimitedRoute matches admin-sensitive paths", () => {
  assert.equal(isAdminRateLimitedRoute({ path: "/config/admin" }), true);
  assert.equal(isAdminRateLimitedRoute({ path: "/config/admin/export" }), true);
  assert.equal(isAdminRateLimitedRoute({ path: "/rbac/roles" }), true);
  assert.equal(isAdminRateLimitedRoute({ path: "/rbac/users/user_1/roles" }), true);
});

test("isAdminRateLimitedRoute excludes non-admin paths", () => {
  assert.equal(isAdminRateLimitedRoute({ path: "/auth/login" }), false);
  assert.equal(isAdminRateLimitedRoute({ path: "/health" }), false);
  assert.equal(isAdminRateLimitedRoute({ path: "/plugins/status" }), false);
});
