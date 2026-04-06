import type { Request, RequestHandler, Response } from "express";

type AppLogRecord = {
  timestamp: string;
  level: "info" | "warn" | "error";
  direction: "in" | "out";
  source: "http";
  path: string;
  method: string;
  statusCode: number | null;
  correlationId: string;
  traceId: string;
  actorUserId: string | null;
  actorEmail: string | null;
  message: string;
  payload: unknown;
};

type AuthLikeRequest = Request & {
  authUser?: {
    id?: string;
    email?: string;
  };
};

export const createRequestResponseLoggingMiddleware = <TAppLogEntry>(deps: {
  traceHeaderEnabled: boolean;
  isRedactionEnabled: () => boolean;
  recordAppLog: (entry: AppLogRecord) => TAppLogEntry;
  emitAppLog: (entry: TAppLogEntry) => void | Promise<void>;
  redactSensitiveData: (value: unknown) => unknown;
  normalizeApiJsonBody: (value: unknown) => unknown;
  createCorrelationId?: () => string;
}): RequestHandler => {
  const createCorrelationId = deps.createCorrelationId ?? (() => crypto.randomUUID());

  return (req: Request, res: Response, next) => {
    const correlationId = req.header("x-correlation-id") ?? createCorrelationId();
    const traceId = deps.traceHeaderEnabled
      ? req.header("x-trace-id") ?? correlationId
      : correlationId;
    res.setHeader("x-correlation-id", correlationId);
    if (deps.traceHeaderEnabled) {
      res.setHeader("x-trace-id", traceId);
    }

    const inboundEntry = deps.recordAppLog({
      timestamp: new Date().toISOString(),
      level: "info",
      direction: "in",
      source: "http",
      path: req.path,
      method: req.method,
      statusCode: null,
      correlationId,
      traceId,
      actorUserId: null,
      actorEmail: null,
      message: `${req.method} ${req.path} request`,
      payload: deps.isRedactionEnabled() ? deps.redactSensitiveData(req.body) : req.body,
    });
    void deps.emitAppLog(inboundEntry);

    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      const normalizedBody = deps.normalizeApiJsonBody(body);
      const baseLogPayload =
        req.path === "/logs" && normalizedBody && typeof normalizedBody === "object"
          ? {
              note: "Logs payload omitted to avoid recursive/circular logging",
              count:
                Array.isArray((normalizedBody as { data?: unknown }).data)
                  ? (normalizedBody as { data: unknown[] }).data.length
                  : undefined,
            }
          : normalizedBody;
      const logPayload = deps.isRedactionEnabled()
        ? deps.redactSensitiveData(baseLogPayload)
        : baseLogPayload;

      const actor = (req as AuthLikeRequest).authUser;
      const level =
        res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
      const outboundEntry = deps.recordAppLog({
        timestamp: new Date().toISOString(),
        level,
        direction: "out",
        source: "http",
        path: req.path,
        method: req.method,
        statusCode: res.statusCode,
        correlationId,
        traceId,
        actorUserId: actor?.id ?? null,
        actorEmail: actor?.email ?? null,
        message: `${req.method} ${req.path} response`,
        payload: logPayload,
      });
      void deps.emitAppLog(outboundEntry);

      return originalJson(normalizedBody);
    };

    next();
  };
};
