import type { RuntimePublicConfig } from "@shared";
import type { Request, RequestHandler, Response } from "express";
import type { AuthAdapterRegistry } from "./adapters";

type AppRouteRegistrar = {
  post: (path: string, ...handlers: RequestHandler[]) => unknown;
  get: (path: string, ...handlers: RequestHandler[]) => unknown;
};

type SendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) => void;

type SsoProvider = "oidc" | "saml";

const isSsoProvider = (value: unknown): value is SsoProvider => value === "oidc" || value === "saml";

export const registerAuthAdapterRoutes = (
  app: AppRouteRegistrar,
  deps: {
    authAdapters: AuthAdapterRegistry;
    resolveRuntimeConfig: () => RuntimePublicConfig;
    sendError: SendError;
    loginValidationMiddleware: RequestHandler;
  },
) => {
  app.post("/auth/login", deps.loginValidationMiddleware, (req, res) => {
    const runtimeConfig = deps.resolveRuntimeConfig();
    return deps.authAdapters.direct.login?.({ req, res, runtimeConfig });
  });

  app.post("/auth/sso/start", async (req: Request, res: Response) => {
    const runtimeConfig = deps.resolveRuntimeConfig();
    const provider = req.body?.provider;

    if (!isSsoProvider(provider)) {
      deps.sendError(res, 400, "auth_sso_provider_invalid", "Provider must be oidc or saml");
      return;
    }

    if (!runtimeConfig.authProviders[provider].enabled) {
      deps.sendError(res, 403, "auth_sso_provider_disabled", `${provider.toUpperCase()} is disabled`, {
        provider,
      });
      return;
    }

    const adapter = deps.authAdapters[provider];
    if (!adapter.startSso) {
      deps.sendError(
        res,
        400,
        "auth_sso_provider_start_unsupported",
        `Provider ${provider} does not support SSO start`,
        { provider },
      );
      return;
    }

    await adapter.startSso({ req, res, runtimeConfig });
  });

  app.get("/auth/oidc/callback", async (req, res) => {
    const runtimeConfig = deps.resolveRuntimeConfig();
    await deps.authAdapters.oidc.callback?.({ req, res, runtimeConfig });
  });

  app.post("/auth/saml/acs", async (req, res) => {
    const runtimeConfig = deps.resolveRuntimeConfig();
    await deps.authAdapters.saml.callback?.({ req, res, runtimeConfig });
  });
};
