import assert from "node:assert/strict";
import { test } from "node:test";
import {
  extractSamlProxyIdentity,
  extractSamlSignedIdentity,
  resolveOidcIdentityFromClaims,
} from "./ssoIdentity";

test("resolveOidcIdentityFromClaims maps email and name with fallback order", () => {
  const identity = resolveOidcIdentityFromClaims({
    preferred_username: "user@example.com",
    name: "Jane User",
  });
  assert.equal(identity?.email, "user@example.com");
  assert.equal(identity?.name, "Jane User");

  const fallback = resolveOidcIdentityFromClaims({ sub: "subject-id" });
  assert.equal(fallback?.email, "subject-id");
  assert.equal(fallback?.name, "subject-id");

  assert.equal(resolveOidcIdentityFromClaims({}), null);
});

test("extractSamlProxyIdentity normalizes header values", () => {
  const identity = extractSamlProxyIdentity({
    email: " USER@EXAMPLE.COM ",
    name: "  Jane Proxy  ",
    role: "admin, ops editor",
  });

  assert.equal(identity.email, "user@example.com");
  assert.equal(identity.name, "Jane Proxy");
  assert.deepEqual(identity.roleHints, ["admin", "ops", "editor"]);
});

test("extractSamlSignedIdentity maps profile values and role hints", () => {
  const identity = extractSamlSignedIdentity({
    profileRecord: {
      email: "signed@example.com",
      name: "Signed User",
      roles: ["admin", "ops"],
    },
    nameId: "fallback@example.com",
    roleAttributeNames: ["roles"],
  });

  assert.equal(identity.email, "signed@example.com");
  assert.equal(identity.name, "Signed");
  assert.deepEqual(identity.roleHints, ["admin", "ops"]);

  const fallback = extractSamlSignedIdentity({
    profileRecord: {},
    nameId: "fallback@example.com",
    roleAttributeNames: ["roles"],
  });
  assert.equal(fallback.email, "fallback@example.com");
  assert.equal(fallback.name, "fallback@example.com");
});
