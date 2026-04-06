import type { AppUser } from "@shared";
import type { Request } from "express";
import type { ActivityAuditInput } from "./auth/activityAudit";

type ActivityAuditWriter = (req: Request, event: ActivityAuditInput) => void;

export const writeAdminSuccessActivityAudit = (input: {
  req: Request;
  writeActivityAudit: ActivityAuditWriter;
  action: string;
  payload?: unknown;
  actor?: AppUser | null;
  targetUserId?: string | null;
  targetEmail?: string | null;
}): void => {
  input.writeActivityAudit(input.req, {
    category: "admin",
    action: input.action,
    status: "success",
    payload: input.payload,
    actor: input.actor,
    targetUserId: input.targetUserId,
    targetEmail: input.targetEmail,
  });
};

export const writeAdminFailureActivityAudit = (input: {
  req: Request;
  writeActivityAudit: ActivityAuditWriter;
  action: string;
  payload?: unknown;
  actor?: AppUser | null;
  targetUserId?: string | null;
  targetEmail?: string | null;
}): void => {
  input.writeActivityAudit(input.req, {
    category: "admin",
    action: input.action,
    status: "failure",
    payload: input.payload,
    actor: input.actor,
    targetUserId: input.targetUserId,
    targetEmail: input.targetEmail,
  });
};
