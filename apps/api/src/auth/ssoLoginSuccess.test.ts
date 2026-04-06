import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppUser } from "@shared";
import { completeSsoLogin } from "./ssoLoginSuccess";

const user: AppUser = {
  id: "user_1",
  email: "user@example.com",
  name: "User One",
  role: "admin",
};

test("completeSsoLogin builds oidc success payload and audit metadata", () => {
  const result = completeSsoLogin({
    provider: "oidc",
    user,
    postLoginRedirectUrl: "https://app.example/login",
    finalizeLogin: (nextUser) => ({
      token: "token_1",
      user: nextUser,
    }),
    createSsoRedirectUrl: ({ user: nextUser }, redirectUrl) => `${redirectUrl}?user=${encodeURIComponent(nextUser.id)}`,
  });

  assert.equal(result.token, "token_1");
  assert.equal(result.redirectUrl, "https://app.example/login?user=user_1");
  assert.equal(result.audit.action, "auth.login.oidc");
  assert.equal(result.audit.payload.provider, "oidc");
});

test("completeSsoLogin builds saml success payload and audit metadata", () => {
  const result = completeSsoLogin({
    provider: "saml",
    user,
    postLoginRedirectUrl: "https://app.example/login",
    finalizeLogin: (nextUser) => ({
      token: "token_2",
      user: nextUser,
    }),
    createSsoRedirectUrl: ({ user: nextUser }, redirectUrl) => `${redirectUrl}?user=${encodeURIComponent(nextUser.id)}`,
  });

  assert.equal(result.token, "token_2");
  assert.equal(result.audit.action, "auth.login.saml");
  assert.equal(result.audit.payload.provider, "saml");
  assert.equal(result.audit.targetUserId, "user_1");
});
