import assert from "node:assert/strict";
import { test } from "node:test";
import {
  handleRbacRoleCreate,
  handleRbacRoleDelete,
  handleRbacRolesList,
  handleRbacRoleUpdate,
} from "./rbacRolesRoute";

test("handleRbacRolesList returns role list payload", () => {
  let responseBody: unknown;
  handleRbacRolesList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    getRoles: () => [{ id: "r1", name: "admin", description: "Admin role" }],
  });

  assert.deepEqual(responseBody, {
    data: [{ id: "r1", name: "admin", description: "Admin role" }],
  });
});

test("handleRbacRoleCreate validates required name", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;
  handleRbacRoleCreate({
    req: {} as never,
    res: {
      status: () => ({ json: () => ({}) as never }) as never,
      json: () => ({}) as never,
    },
    body: { name: "   " },
    createRole: () => {
      throw new Error("should not create");
    },
    writeRbacAudit: () => {},
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 400,
    code: "rbac_role_name_required",
    message: "Role name is required",
  });
});

test("handleRbacRoleCreate creates role, audits, and returns 201 payload", () => {
  let auditEvent: unknown;
  let statusCode = 0;
  let responseBody: unknown;
  handleRbacRoleCreate({
    req: {} as never,
    res: {
      status: (status) => {
        statusCode = status;
        return {
          json: (payload: unknown) => {
            responseBody = payload;
            return {} as never;
          },
        } as never;
      },
      json: () => ({}) as never,
    },
    body: { name: " operators ", description: "ops" },
    createRole: ({ name, description }) => ({ id: "role_ops", name, description }),
    writeRbacAudit: (_req, event) => {
      auditEvent = event;
    },
    sendError: () => {
      throw new Error("should not send error");
    },
  });

  assert.equal(statusCode, 201);
  assert.deepEqual(responseBody, {
    data: { id: "role_ops", name: "operators", description: "ops" },
  });
  assert.deepEqual(auditEvent, {
    action: "rbac.role.create",
    entityType: "role",
    entityId: "role_ops",
    payload: {
      role: { id: "role_ops", name: "operators", description: "ops" },
    },
  });
});

test("handleRbacRoleUpdate returns not-found when role missing", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;
  handleRbacRoleUpdate({
    req: {} as never,
    res: {
      json: () => ({}) as never,
    },
    idParam: "missing",
    body: { name: "new" },
    getRoles: () => [],
    updateRole: () => null,
    writeRbacAudit: () => {},
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 404,
    code: "rbac_role_not_found",
    message: "Role not found",
  });
});

test("handleRbacRoleDelete removes role and audits payload", () => {
  let auditEvent: unknown;
  let responseBody: unknown;
  handleRbacRoleDelete({
    req: {} as never,
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    idParam: "role_ops",
    getRoles: () => [{ id: "role_ops", name: "operators", description: "ops" }],
    deleteRole: () => true,
    writeRbacAudit: (_req, event) => {
      auditEvent = event;
    },
    sendError: () => {
      throw new Error("should not send error");
    },
  });

  assert.deepEqual(auditEvent, {
    action: "rbac.role.delete",
    entityType: "role",
    entityId: "role_ops",
    payload: {
      before: { id: "role_ops", name: "operators", description: "ops" },
    },
  });
  assert.deepEqual(responseBody, { ok: true });
});
