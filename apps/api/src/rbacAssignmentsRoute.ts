import type { Request, Response } from "express";
import type { RbacPermission } from "./rbac";
import { readParam } from "./httpParams";

type RbacAuditWriter = (
  req: Request,
  event: {
    action: string;
    entityType: string;
    entityId: string;
    payload: unknown;
  },
) => void;

export const handleRbacPermissionsList = (input: {
  res: Pick<Response, "json">;
  getPermissions: () => RbacPermission[];
}): void => {
  input.res.json({ data: input.getPermissions() });
};

export const handleRbacRolePermissionsRead = (input: {
  res: Pick<Response, "json">;
  roleIdParam: string | string[] | undefined;
  getRolePermissionKeys: (roleId: string) => string[];
}): void => {
  const roleId = readParam(input.roleIdParam);
  input.res.json({ data: input.getRolePermissionKeys(roleId) });
};

export const handleRbacRolePermissionsUpdate = (input: {
  req: Request;
  res: Pick<Response, "json">;
  roleIdParam: string | string[] | undefined;
  body: unknown;
  getRolePermissionKeys: (roleId: string) => string[];
  setRolePermissionsByKeys: (roleId: string, permissions: string[]) => void;
  writeRbacAudit: RbacAuditWriter;
}): void => {
  const roleId = readParam(input.roleIdParam);
  const before = input.getRolePermissionKeys(roleId);
  const payload = (input.body ?? {}) as Record<string, unknown>;
  const permissions = Array.isArray(payload.permissions)
    ? payload.permissions.filter((value: unknown): value is string => typeof value === "string")
    : [];

  input.setRolePermissionsByKeys(roleId, permissions);
  input.writeRbacAudit(input.req, {
    action: "rbac.role_permissions.update",
    entityType: "role",
    entityId: roleId,
    payload: {
      before,
      after: permissions,
    },
  });
  input.res.json({ ok: true });
};

export const handleRbacUserRolesRead = (input: {
  res: Pick<Response, "json">;
  userIdParam: string | string[] | undefined;
  getUserRoleNames: (userId: string) => string[];
}): void => {
  const userId = readParam(input.userIdParam);
  input.res.json({ data: input.getUserRoleNames(userId) });
};

export const handleRbacUserRolesUpdate = (input: {
  req: Request;
  res: Pick<Response, "json">;
  userIdParam: string | string[] | undefined;
  body: unknown;
  getUserRoleNames: (userId: string) => string[];
  setUserRolesByName: (userId: string, roleNames: string[]) => void;
  writeRbacAudit: RbacAuditWriter;
}): void => {
  const userId = readParam(input.userIdParam);
  const before = input.getUserRoleNames(userId);
  const payload = (input.body ?? {}) as Record<string, unknown>;
  const roles = Array.isArray(payload.roles)
    ? payload.roles.filter((value: unknown): value is string => typeof value === "string")
    : [];

  input.setUserRolesByName(userId, roles);
  input.writeRbacAudit(input.req, {
    action: "rbac.user_roles.update",
    entityType: "user",
    entityId: userId,
    payload: {
      before,
      after: roles,
    },
  });
  input.res.json({ ok: true });
};
