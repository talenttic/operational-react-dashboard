import type { Request, Response } from "express";
import type { FileGrant } from "./rbac";

type RbacAuditWriter = (
  req: Request,
  event: {
    action: string;
    entityType: string;
    entityId: string;
    payload: unknown;
  },
) => void;

export const handleRbacFileAccessList = (input: {
  res: Pick<Response, "json">;
  query: Record<string, unknown>;
  listFilePermissions: (filePath?: string) => FileGrant[];
}): void => {
  const filePath = typeof input.query.filePath === "string" ? input.query.filePath : undefined;
  input.res.json({ data: input.listFilePermissions(filePath) });
};

export const handleRbacFileAccessUpsert = (input: {
  req: Request;
  res: Pick<Response, "json">;
  body: unknown;
  upsertFilePermission: (payload: {
    filePath: string;
    subjectType: "role" | "user";
    subjectId: string;
    permission: string;
  }) => FileGrant;
  writeRbacAudit: RbacAuditWriter;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  const body = (input.body ?? {}) as Record<string, unknown>;
  const filePath = String(body.filePath ?? "").trim();
  const subjectType = body.subjectType === "role" || body.subjectType === "user" ? body.subjectType : null;
  const subjectId = String(body.subjectId ?? "").trim();
  const permission = String(body.permission ?? "").trim();

  if (!filePath || !subjectType || !subjectId || !permission) {
    input.sendError(
      400,
      "rbac_file_grant_required_fields",
      "filePath, subjectType, subjectId, permission are required",
    );
    return;
  }

  const grant = input.upsertFilePermission({
    filePath,
    subjectType,
    subjectId,
    permission,
  });

  input.writeRbacAudit(input.req, {
    action: "rbac.file_grant.upsert",
    entityType: "file_permission",
    entityId: grant.id,
    payload: {
      grant,
    },
  });

  input.res.json({ data: grant });
};
