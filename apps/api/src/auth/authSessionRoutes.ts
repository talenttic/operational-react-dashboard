import type { AppUser } from "@shared";
import type { Request, RequestHandler, Response } from "express";
import type { AppSessionView } from "../sessions";

type AppRouteRegistrar = {
  get: (path: string, ...handlers: RequestHandler[]) => unknown;
  post: (path: string, ...handlers: RequestHandler[]) => unknown;
};

type SessionAuthedRequest = Request & {
  authUser?: AppUser;
  authToken?: string;
};

type ActivityAuditInput = {
  category: "auth" | "admin";
  action: string;
  status: "success" | "failure";
  actor?: AppUser | null;
  targetUserId?: string | null;
  targetEmail?: string | null;
  payload?: unknown;
};

type SessionStoreLike = {
  getSessionIdForToken: (token: string) => string | null;
  listSessions: (options: { userId?: string; includeRevoked?: boolean; limit?: number }) => AppSessionView[];
  findSessionById: (id: string) => { id: string; user: AppUser } | null;
  revokeSessionById: (id: string, reason?: string) => number;
  revokeUserSessions: (userId: string, reason?: string) => number;
  revokeSession: (token: string, reason?: string) => number;
};

type SendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) => void;

const readParam = (value: string | string[] | undefined): string => {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
};

const readQueryParam = (value: unknown): string | undefined => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") {
    return undefined;
  }
  const normalized = raw.trim();
  return normalized ? normalized : undefined;
};

export const registerAuthSessionRoutes = (
  app: AppRouteRegistrar,
  deps: {
    requireAuth: RequestHandler;
    requirePermission: (permissionKey: string) => RequestHandler;
    sessionStore: SessionStoreLike;
    writeActivityAudit: (req: Request, event: ActivityAuditInput) => void;
    clearAuthCookies: (res: Response) => void;
    sendError: SendError;
  },
) => {
  app.get("/auth/sessions", deps.requirePermission("auth.sessions:list"), (req: SessionAuthedRequest, res) => {
    const userId = readQueryParam(req.query.userId);
    const includeRevoked = readQueryParam(req.query.includeRevoked) === "true";
    const limitParam = Number(readQueryParam(req.query.limit) ?? "100");
    const limit = Number.isFinite(limitParam) ? limitParam : 100;
    const currentSessionId = req.authToken ? deps.sessionStore.getSessionIdForToken(req.authToken) : null;

    const data = deps.sessionStore
      .listSessions({
        userId,
        includeRevoked,
        limit,
      })
      .map((session) => ({
        ...session,
        current: Boolean(currentSessionId && session.id === currentSessionId),
      }));

    res.json({ data });
  });

  app.post(
    "/auth/sessions/:id/revoke",
    deps.requirePermission("auth.sessions:update"),
    (req: SessionAuthedRequest, res) => {
      const id = readParam(req.params.id).trim();
      if (!id) {
        deps.writeActivityAudit(req, {
          category: "admin",
          action: "admin.session.revoke",
          status: "failure",
          payload: { reason: "missing_session_id" },
        });
        deps.sendError(res, 400, "auth_session_id_required", "Session id is required");
        return;
      }

      const session = deps.sessionStore.findSessionById(id);
      if (!session) {
        deps.writeActivityAudit(req, {
          category: "admin",
          action: "admin.session.revoke",
          status: "failure",
          payload: {
            sessionId: id,
            reason: "session_not_found",
          },
        });
        deps.sendError(res, 404, "auth_session_not_found", "Session not found");
        return;
      }

      const reason =
        typeof req.body?.reason === "string" && req.body.reason.trim()
          ? req.body.reason.trim()
          : "admin_revoke";
      const revoked = deps.sessionStore.revokeSessionById(id, reason) > 0;
      deps.writeActivityAudit(req, {
        category: "admin",
        action: "admin.session.revoke",
        status: revoked ? "success" : "failure",
        targetUserId: session.user.id,
        targetEmail: session.user.email,
        payload: {
          sessionId: id,
          reason,
          revoked,
        },
      });
      res.json({ ok: true, revoked });
    },
  );

  app.post("/auth/logout", deps.requireAuth, (req: SessionAuthedRequest, res) => {
    const allSessions = req.body?.allSessions === true;
    let invalidatedSessions = 0;
    if (allSessions && req.authUser) {
      invalidatedSessions = deps.sessionStore.revokeUserSessions(req.authUser.id, "logout_all");
    } else if (req.authToken) {
      invalidatedSessions = deps.sessionStore.revokeSession(req.authToken, "logout");
    }

    deps.writeActivityAudit(req, {
      category: "auth",
      action: "auth.logout",
      status: "success",
      payload: {
        allSessions,
        invalidatedSessions,
      },
    });
    deps.clearAuthCookies(res);
    res.json({ ok: true, invalidatedSessions });
  });
};
