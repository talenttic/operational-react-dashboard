import type { AppUser } from "@shared";
import type { Request } from "express";

type RbacAuthedRequest = Request & {
  authUser?: AppUser;
};

type RbacAuditEvent = {
  action: string;
  entityType: string;
  entityId: string;
  payload: unknown;
};

export const createRbacAuditWriter = (deps: {
  recordAudit: (event: {
    actor: AppUser;
    action: string;
    entityType: string;
    entityId: string;
    payload: unknown;
    sourceIp: string;
  }) => void;
  getSourceIp: (req: Request) => string;
}) => {
  return (req: RbacAuthedRequest, event: RbacAuditEvent) => {
    if (!req.authUser) {
      return;
    }

    deps.recordAudit({
      actor: req.authUser,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      payload: event.payload,
      sourceIp: deps.getSourceIp(req),
    });
  };
};
