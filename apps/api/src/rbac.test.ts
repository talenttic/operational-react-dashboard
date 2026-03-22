import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { SqliteRbacStore } from "./rbac";

const tempDir = mkdtempSync(path.join(os.tmpdir(), "enterprise-rbac-test-"));
const sqlitePath = path.join(tempDir, "rbac.sqlite");

after(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

test("rbac store seeds baseline roles and permissions", () => {
  const store = new SqliteRbacStore(sqlitePath);
  const roles = store.getRoles();
  const roleNames = new Set(roles.map((role) => role.name));
  assert.ok(roleNames.has("admin"));
  assert.ok(roleNames.has("user"));
  assert.ok(roleNames.has("viewer"));

  const permissionKeys = new Set(store.getPermissions().map((permission) => permission.key));
  assert.ok(permissionKeys.has("logs:list"));
  assert.ok(permissionKeys.has("settings:list"));
  assert.ok(permissionKeys.has("rbac.roles:list"));
});

test("admin role contains all seeded permissions", () => {
  const store = new SqliteRbacStore(sqlitePath);
  const adminRole = store.getRoles().find((role) => role.name === "admin");
  assert.ok(adminRole);

  const allPermissions = store.getPermissions().map((permission) => permission.key);
  const adminPermissions = new Set(store.getRolePermissionKeys(adminRole!.id));

  for (const key of allPermissions) {
    assert.ok(adminPermissions.has(key), `admin should include permission '${key}'`);
  }
});
