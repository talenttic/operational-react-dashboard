import assert from "node:assert/strict";
import { test } from "node:test";
import {
  handleRbacPermissionsList,
  handleRbacRolePermissionsRead,
  handleRbacRolePermissionsUpdate,
  handleRbacUserRolesRead,
  handleRbacUserRolesUpdate,
} from "./rbacAssignmentsRoute";

test("handleRbacPermissionsList returns permissions payload", () => {
  let responseBody: unknown;

  handleRbacPermissionsList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    getPermissions: () => [
      {
        id: "perm_logs_list",
        key: "logs:list",
        resource: "logs",
        action: "list",
        description: "List logs",
      },
    ],
  });

  assert.deepEqual(responseBody, {
    data: [
      {
        id: "perm_logs_list",
        key: "logs:list",
        resource: "logs",
        action: "list",
        description: "List logs",
      },
    ],
  });
});

test("handleRbacRolePermissionsRead resolves role id and returns keys", () => {
  let responseBody: unknown;
  let observedRoleId = "";

  handleRbacRolePermissionsRead({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    roleIdParam: " role_admin ",
    getRolePermissionKeys: (roleId) => {
      observedRoleId = roleId;
      return ["logs:list"];
    },
  });

  assert.equal(observedRoleId, "role_admin");
  assert.deepEqual(responseBody, { data: ["logs:list"] });
});

test("handleRbacRolePermissionsUpdate filters non-string values and audits", () => {
  let setPayload: unknown;
  let auditPayload: unknown;
  let responseBody: unknown;

  handleRbacRolePermissionsUpdate({
    req: {} as never,
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    roleIdParam: "role_user",
    body: { permissions: ["logs:list", 1, "settings:list"] },
    getRolePermissionKeys: () => ["logs:list"],
    setRolePermissionsByKeys: (roleId, permissions) => {
      setPayload = { roleId, permissions };
    },
    writeRbacAudit: (_req, event) => {
      auditPayload = event;
    },
  });

  assert.deepEqual(setPayload, {
    roleId: "role_user",
    permissions: ["logs:list", "settings:list"],
  });
  assert.deepEqual(auditPayload, {
    action: "rbac.role_permissions.update",
    entityType: "role",
    entityId: "role_user",
    payload: {
      before: ["logs:list"],
      after: ["logs:list", "settings:list"],
    },
  });
  assert.deepEqual(responseBody, { ok: true });
});

test("handleRbacUserRolesRead resolves user id and returns role names", () => {
  let observedUserId = "";
  let responseBody: unknown;

  handleRbacUserRolesRead({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    userIdParam: " user-1 ",
    getUserRoleNames: (userId) => {
      observedUserId = userId;
      return ["admin"];
    },
  });

  assert.equal(observedUserId, "user-1");
  assert.deepEqual(responseBody, { data: ["admin"] });
});

test("handleRbacUserRolesUpdate filters roles and emits audit payload", () => {
  let setPayload: unknown;
  let auditPayload: unknown;
  let responseBody: unknown;

  handleRbacUserRolesUpdate({
    req: {} as never,
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    userIdParam: "user-1",
    body: { roles: ["admin", false, "viewer"] },
    getUserRoleNames: () => ["viewer"],
    setUserRolesByName: (userId, roleNames) => {
      setPayload = { userId, roleNames };
    },
    writeRbacAudit: (_req, event) => {
      auditPayload = event;
    },
  });

  assert.deepEqual(setPayload, {
    userId: "user-1",
    roleNames: ["admin", "viewer"],
  });
  assert.deepEqual(auditPayload, {
    action: "rbac.user_roles.update",
    entityType: "user",
    entityId: "user-1",
    payload: {
      before: ["viewer"],
      after: ["admin", "viewer"],
    },
  });
  assert.deepEqual(responseBody, { ok: true });
});
