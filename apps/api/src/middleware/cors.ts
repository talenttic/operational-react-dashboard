import type { Request, RequestHandler, Response } from "express";

const DEFAULT_ALLOW_HEADERS =
  "Content-Type, Authorization, x-correlation-id, x-csrf-token, x-csrf-bypass-token, x-discovery-autosave";
const DEFAULT_ALLOW_METHODS = "GET,POST,PUT,DELETE,OPTIONS";
const DEFAULT_EXPOSE_HEADERS = "x-correlation-id, x-trace-id";

export const createCorsMiddleware = (deps: {
  isAllowedRequestOrigin: (origin: string) => boolean;
}): RequestHandler => {
  return (req: Request, res: Response, next) => {
    const requestOrigin = req.header("origin");
    if (requestOrigin && deps.isAllowedRequestOrigin(requestOrigin)) {
      res.setHeader("Access-Control-Allow-Origin", requestOrigin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Expose-Headers", DEFAULT_EXPOSE_HEADERS);
    }

    res.setHeader("Access-Control-Allow-Headers", DEFAULT_ALLOW_HEADERS);
    res.setHeader("Access-Control-Allow-Methods", DEFAULT_ALLOW_METHODS);

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  };
};
