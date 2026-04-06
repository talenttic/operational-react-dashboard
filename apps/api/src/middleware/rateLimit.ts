import type { Request, RequestHandler, Response } from "express";

type SendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) => void;

type WindowLimiter = {
  consume: (key: string) => { allowed: boolean; retryAfterSeconds: number };
};

export const createApiRateLimitMiddleware = (deps: {
  enabled: boolean;
  getSourceIp: (request: Request) => string;
  isAuthRateLimitedRoute: (request: Pick<Request, "method" | "path">) => boolean;
  isAdminRateLimitedRoute: (request: Pick<Request, "path">) => boolean;
  authRateLimiter: WindowLimiter;
  adminRateLimiter: WindowLimiter;
  sendError: SendError;
}): RequestHandler => {
  return (req, res, next) => {
    if (!deps.enabled) {
      next();
      return;
    }

    const sourceIp = deps.getSourceIp(req);
    if (deps.isAuthRateLimitedRoute(req)) {
      const result = deps.authRateLimiter.consume(`auth:${sourceIp}`);
      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        deps.sendError(res, 429, "rate_limit_auth", "Too many auth requests");
        return;
      }
    }

    if (deps.isAdminRateLimitedRoute(req)) {
      const result = deps.adminRateLimiter.consume(`admin:${sourceIp}`);
      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        deps.sendError(res, 429, "rate_limit_admin", "Too many admin requests");
        return;
      }
    }

    next();
  };
};
