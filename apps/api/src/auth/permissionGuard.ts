import type { AppUser } from "@shared";
import type { NextFunction, Request, RequestHandler, Response } from "express";

type PermissionAuthedRequest = Request & {
  authUser?: AppUser;
  authToken?: string;
  authSource?: "bearer" | "cookie";
};

type SendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) => void;

export const createEffectivePermissionKeysResolver = (deps: {
  getUserEffectivePermissionKeys: (userId: string) => string[];
}) => {
  return (user: AppUser): string[] => deps.getUserEffectivePermissionKeys(user.id);
};

export const hasPermission = (permissions: string[], key: string): boolean => {
  if (permissions.includes("*")) {
    return true;
  }
  return permissions.includes(key);
};

export const createRequirePermission = (deps: {
  requireAuth: RequestHandler;
  getEffectivePermissionKeys: (user: AppUser) => string[];
  sendError: SendError;
}) => {
  return (permissionKey: string): RequestHandler => {
    return (req: PermissionAuthedRequest, res: Response, next: NextFunction) => {
      deps.requireAuth(req, res, () => {
        const user = req.authUser;
        if (!user) {
          deps.sendError(res, 401, "auth_unauthorized", "Unauthorized");
          return;
        }

        const permissions = deps.getEffectivePermissionKeys(user);
        if (!hasPermission(permissions, permissionKey)) {
          deps.sendError(res, 403, "auth_missing_permission", `Missing permission: ${permissionKey}`, {
            permissionKey,
          });
          return;
        }

        next();
      });
    };
  };
};

export const createRequireAuth = (deps: {
  getSessionToken: (req: Request) => { token: string; source: "bearer" | "cookie" } | null;
  getActiveSession: (token: string) => { user: AppUser } | null;
  isUnsafeMethod: (method: string) => boolean;
  canBypassCsrf: (req: Request, csrfBypassTokens: string[]) => boolean;
  csrfBypassTokens: string[];
  csrfCookieName: string;
  readCookieValue: (req: Request, name: string) => string | null;
  validateCsrfToken: (provided: string | undefined, expected: string | undefined) => boolean;
  recordCsrfBypassAudit: (event: { req: Request; user: AppUser; method: string; path: string }) => void;
  sendError: SendError;
}) => {
  return (req: PermissionAuthedRequest, res: Response, next: NextFunction) => {
    const resolvedToken = deps.getSessionToken(req);
    if (!resolvedToken) {
      deps.sendError(res, 401, "auth_unauthorized", "Unauthorized");
      return;
    }

    const session = deps.getActiveSession(resolvedToken.token);
    if (!session) {
      deps.sendError(res, 401, "auth_session_expired", "Session expired");
      return;
    }

    if (resolvedToken.source === "cookie" && deps.isUnsafeMethod(req.method)) {
      if (deps.canBypassCsrf(req, deps.csrfBypassTokens)) {
        deps.recordCsrfBypassAudit({
          req,
          user: session.user,
          method: req.method,
          path: req.path,
        });
      } else {
        const csrfCookie = deps.readCookieValue(req, deps.csrfCookieName);
        const csrfHeader = req.header("x-csrf-token");
        if (!deps.validateCsrfToken(csrfHeader, csrfCookie ?? undefined)) {
          deps.sendError(res, 403, "auth_csrf_mismatch", "CSRF token mismatch");
          return;
        }
      }
    }

    req.authUser = session.user;
    req.authToken = resolvedToken.token;
    req.authSource = resolvedToken.source;
    next();
  };
};

export const createRequireAdmin = (deps: {
  requireAuth: RequestHandler;
  sendError: SendError;
}) => {
  return (req: PermissionAuthedRequest, res: Response, next: NextFunction) => {
    deps.requireAuth(req, res, () => {
      if (req.authUser?.role !== "admin") {
        deps.sendError(res, 403, "auth_admin_required", "Admin access required");
        return;
      }
      next();
    });
  };
};
