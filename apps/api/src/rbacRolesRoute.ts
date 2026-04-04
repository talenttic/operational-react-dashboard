import type { Request, Response } from "express";
import type { RbacRole } from "./rbac";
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

export const handleRbacRolesList = (input: {
  res: Pick<Response, "json">;
  getRoles: () => RbacRole[];
}): void => {
  input.res.json({ data: input.getRoles() });
};

export const handleRbacRoleCreate = (input: {
  req: Request;
  res: Pick<Response, "status" | "json">;
  body: unknown;
  createRole: (args: { name: string; description: string }) => RbacRole;
  writeRbacAudit: RbacAuditWriter;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  const payload = (input.body ?? {}) as Record<string, unknown>;
  const name = String(payload.name ?? "").trim();
  const description = String(payload.description ?? "").trim();

  if (!name) {
    input.sendError(400, "rbac_role_name_required", "Role name is required");
    return;
  }

  try {
    const role = input.createRole({ name, description });
    input.writeRbacAudit(input.req, {
      action: "rbac.role.create",
      entityType: "role",
      entityId: role.id,
      payload: { role },
    });
    input.res.status(201).json({ data: role });
  } catch {
    input.sendError(409, "rbac_role_conflict", "Role already exists");
  }
};

export const handleRbacRoleUpdate = (input: {
  req: Request;
  res: Pick<Response, "json">;
  idParam: string | string[] | undefined;
  body: unknown;
  getRoles: () => RbacRole[];
  updateRole: (
    roleId: string,
    patch: { name?: string; description?: string },
  ) => RbacRole | null;
  writeRbacAudit: RbacAuditWriter;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  const roleId = readParam(input.idParam);
  const payload = (input.body ?? {}) as Record<string, unknown>;
  const before = input.getRoles().find((role) => role.id === roleId) ?? null;
  const role = input.updateRole(roleId, {
    name: typeof payload.name === "string" ? payload.name : undefined,
    description: typeof payload.description === "string" ? payload.description : undefined,
  });

  if (!role) {
    input.sendError(404, "rbac_role_not_found", "Role not found");
    return;
  }

  input.writeRbacAudit(input.req, {
    action: "rbac.role.update",
    entityType: "role",
    entityId: roleId,
    payload: {
      before,
      after: role,
    },
  });
  input.res.json({ data: role });
};

export const handleRbacRoleDelete = (input: {
  req: Request;
  res: Pick<Response, "json">;
  idParam: string | string[] | undefined;
  getRoles: () => RbacRole[];
  deleteRole: (roleId: string) => boolean;
  writeRbacAudit: RbacAuditWriter;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  const roleId = readParam(input.idParam);
  const before = input.getRoles().find((role) => role.id === roleId) ?? null;
  const removed = input.deleteRole(roleId);
  if (!removed) {
    input.sendError(404, "rbac_role_not_found", "Role not found");
    return;
  }

  input.writeRbacAudit(input.req, {
    action: "rbac.role.delete",
    entityType: "role",
    entityId: roleId,
    payload: { before },
  });
  input.res.json({ ok: true });
};
