import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveRoleFromOidcClaims, resolveRoleFromSamlIdentity } from "./authRoleMapping";

test("resolveRoleFromOidcClaims maps configured admin email to admin role", () => {
  const role = resolveRoleFromOidcClaims(
    { role: "viewer" },
    "admin@acme.local",
    {
      adminEmails: ["admin@acme.local"],
      roleClaimKeys: ["role", "roles"],
      adminRoleValues: ["admin"],
    },
  );
  assert.equal(role, "admin");
});

test("resolveRoleFromOidcClaims maps admin role claim from nested path", () => {
  const role = resolveRoleFromOidcClaims(
    {
      realm_access: {
        roles: ["member", "admin"],
      },
    },
    "user@acme.local",
    {
      adminEmails: [],
      roleClaimKeys: ["realm_access.roles"],
      adminRoleValues: ["admin"],
    },
  );
  assert.equal(role, "admin");
});

test("resolveRoleFromOidcClaims normalizes comma or whitespace-separated role values", () => {
  const role = resolveRoleFromOidcClaims(
    {
      groups: "member, ops-admin support",
    },
    "user@acme.local",
    {
      adminEmails: [],
      roleClaimKeys: ["groups"],
      adminRoleValues: ["ops-admin"],
    },
  );
  assert.equal(role, "admin");
});

test("resolveRoleFromOidcClaims returns user when no admin hint is present", () => {
  const role = resolveRoleFromOidcClaims(
    {
      roles: ["viewer"],
    },
    "user@acme.local",
    {
      adminEmails: ["admin@acme.local"],
      roleClaimKeys: ["roles"],
      adminRoleValues: ["admin"],
    },
  );
  assert.equal(role, "user");
});

test("resolveRoleFromSamlIdentity maps admin email and admin role hint", () => {
  const roleByEmail = resolveRoleFromSamlIdentity("admin@acme.local", ["viewer"], {
    adminEmails: ["admin@acme.local"],
    adminRoleValues: ["admin"],
  });
  assert.equal(roleByEmail, "admin");

  const roleByHint = resolveRoleFromSamlIdentity("user@acme.local", ["Member", "ADMIN"], {
    adminEmails: [],
    adminRoleValues: ["admin"],
  });
  assert.equal(roleByHint, "admin");
});

test("resolveRoleFromSamlIdentity defaults to user when no admin mapping matches", () => {
  const role = resolveRoleFromSamlIdentity("user@acme.local", ["member"], {
    adminEmails: ["admin@acme.local"],
    adminRoleValues: ["admin"],
  });
  assert.equal(role, "user");
});
