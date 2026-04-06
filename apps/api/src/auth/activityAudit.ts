import type { AppUser } from "@shared";
import type { Request } from "express";
import type { ActivityAuditLog } from "../activityAudit";

export type ActivityAuditInput = {
  category: "auth" | "admin";
  action: string;
  status: "success" | "failure";
  actor?: AppUser | null;
  targetUserId?: string | null;
  targetEmail?: string | null;
  payload?: unknown;
};

type ActivityAuditStoreLike = {
  record: (input: {
    category: "auth" | "admin";
    action: string;
    status: "success" | "failure";
    actor?: AppUser | null;
    targetUserId?: string | null;
    targetEmail?: string | null;
    sourceIp?: string;
    payload?: unknown;
  }) => ActivityAuditLog;
};

type ActivityAuditAuthedRequest = Request & {
  authUser?: AppUser;
};

export const createActivityAuditWriter = (deps: {
  activityAuditStore: ActivityAuditStoreLike;
  getSourceIp: (request: Request) => string;
  emitWebhookEvent: (event: {
    event: string;
    actor: {
      id: string | null;
      email: string | null;
      role: AppUser["role"] | null;
    };
    target: {
      userId: string | null;
      email: string | null;
    };
    source: {
      ip: string;
      correlationId: string;
      traceId: string;
    };
    data: {
      category: "auth" | "admin";
      status: "success" | "failure";
      payload: unknown;
      timestamp: string;
    };
  }) => void;
}) => {
  return (req: Request, event: ActivityAuditInput) => {
    const authReq = req as ActivityAuditAuthedRequest;
    const recorded = deps.activityAuditStore.record({
      category: event.category,
      action: event.action,
      status: event.status,
      actor: event.actor ?? authReq.authUser ?? null,
      targetUserId: event.targetUserId,
      targetEmail: event.targetEmail,
      sourceIp: deps.getSourceIp(req),
      payload: event.payload,
    });

    deps.emitWebhookEvent({
      event: recorded.action,
      actor: {
        id: recorded.actorUserId,
        email: recorded.actorEmail,
        role: recorded.actorRole,
      },
      target: {
        userId: recorded.targetUserId,
        email: recorded.targetEmail,
      },
      source: {
        ip: recorded.sourceIp,
        correlationId: req.header("x-correlation-id") ?? "",
        traceId: req.header("x-trace-id") ?? "",
      },
      data: {
        category: recorded.category,
        status: recorded.status,
        payload: recorded.payload,
        timestamp: recorded.timestamp,
      },
    });
  };
};
