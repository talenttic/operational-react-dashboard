import type { NextFunction, Request, RequestHandler, Response } from "express";

export type BodyValidator<T> = (body: unknown) => body is T;

export interface RequestValidationOptions {
  code?: string;
  message?: string;
  details?: unknown;
  allowUndefinedBody?: boolean;
}

export interface ApiGuardTemplate {
  auth: RequestHandler;
  admin: RequestHandler;
  permission: (permissionKey: string) => RequestHandler;
}

export interface StructuredRequestLoggingOptions {
  enabled: boolean;
  getSourceIp: (request: Request) => string;
  logger?: (line: string) => void;
}

export const createApiGuardTemplate = (input: {
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  requirePermission: (permissionKey: string) => RequestHandler;
}): ApiGuardTemplate => ({
  auth: input.requireAuth,
  admin: input.requireAdmin,
  permission: input.requirePermission,
});

export const createBodyValidationMiddleware = <T>(
  validator: BodyValidator<T>,
  options: RequestValidationOptions = {},
): RequestHandler => {
  const allowUndefinedBody = options.allowUndefinedBody ?? true;
  const code = options.code ?? "request_validation_failed";
  const message = options.message ?? "Request body is invalid";

  return (req: Request, res: Response, next: NextFunction) => {
    if (req.body === undefined || req.body === null) {
      if (allowUndefinedBody) {
        next();
        return;
      }
      res.status(400).json({
        ok: false,
        error: message,
        errorInfo: {
          code,
          message,
          details: options.details,
        },
      });
      return;
    }

    if (!validator(req.body)) {
      res.status(400).json({
        ok: false,
        error: message,
        errorInfo: {
          code,
          message,
          details: options.details,
        },
      });
      return;
    }

    next();
  };
};

export const createStructuredRequestLoggingMiddleware = (
  options: StructuredRequestLoggingOptions,
): RequestHandler => {
  const emit = options.logger ?? ((line: string) => process.stdout.write(`${line}\n`));
  if (!options.enabled) {
    return (_req, _res, next) => next();
  }

  return (req: Request, res: Response, next: NextFunction) => {
    const startedAt = Date.now();
    res.on("finish", () => {
      const durationMs = Date.now() - startedAt;
      const correlationId =
        String(res.getHeader("x-correlation-id") ?? req.header("x-correlation-id") ?? "");
      emit(
        JSON.stringify({
          kind: "http_request",
          ts: new Date().toISOString(),
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs,
          correlationId,
          sourceIp: options.getSourceIp(req),
        }),
      );
    });
    next();
  };
};
