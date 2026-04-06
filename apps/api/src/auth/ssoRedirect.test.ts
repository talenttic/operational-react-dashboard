import assert from "node:assert/strict";
import { test } from "node:test";
import { createSsoErrorRedirectUrl, createSsoRedirectUrl } from "./ssoRedirect";

test("createSsoRedirectUrl encodes user payload into ssoUser query param", () => {
  const redirectUrl = createSsoRedirectUrl(
    {
      user: {
        id: "user_1",
        email: "admin@example.com",
        name: "Admin User",
        role: "admin",
      },
    },
    "https://app.example.com/login",
  );

  const parsed = new URL(redirectUrl);
  const encodedUser = parsed.searchParams.get("ssoUser");
  assert.equal(parsed.origin + parsed.pathname, "https://app.example.com/login");
  assert.equal(Boolean(encodedUser), true);
  const decoded = JSON.parse(Buffer.from(encodedUser ?? "", "base64url").toString("utf8"));
  assert.equal(decoded.email, "admin@example.com");
});

test("createSsoErrorRedirectUrl sets ssoError query param", () => {
  const redirectUrl = createSsoErrorRedirectUrl("failed_login", "https://app.example.com/login");
  const parsed = new URL(redirectUrl);
  assert.equal(parsed.searchParams.get("ssoError"), "failed_login");
});
