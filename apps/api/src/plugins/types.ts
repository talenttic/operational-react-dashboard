import type { Express, RequestHandler } from "express";
import type {
  ApiGuardTemplate,
  BodyValidator,
  RequestValidationOptions,
} from "../middleware/template";

export interface ApiPluginContext {
  sqlitePath: string;
  guards: ApiGuardTemplate;
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  requirePermission: (permissionKey: string) => RequestHandler;
  validateBody: <T>(
    validator: BodyValidator<T>,
    options?: RequestValidationOptions,
  ) => RequestHandler;
}

export interface ApiPluginDefinition {
  id: string;
  mountPath: `/${string}`;
  register: (app: Express, context: ApiPluginContext) => void;
}
