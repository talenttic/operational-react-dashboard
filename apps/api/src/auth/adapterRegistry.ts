import type { RuntimePublicConfig } from "@shared";
import type { Request, Response } from "express";
import type { AuthAdapterRegistry } from "./adapters";

type AuthHandler = (req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => void | Promise<void>;

export const createAuthAdapterRegistry = (deps: {
  handleDirectLogin: AuthHandler;
  handleOidcStart: AuthHandler;
  handleOidcCallback: AuthHandler;
  handleSamlStart: AuthHandler;
  handleSamlAcs: AuthHandler;
}): AuthAdapterRegistry => ({
  direct: {
    provider: "direct",
    login: ({ req, res, runtimeConfig }) => deps.handleDirectLogin(req, res, runtimeConfig),
  },
  oidc: {
    provider: "oidc",
    startSso: ({ req, res, runtimeConfig }) => deps.handleOidcStart(req, res, runtimeConfig),
    callback: ({ req, res, runtimeConfig }) => deps.handleOidcCallback(req, res, runtimeConfig),
  },
  saml: {
    provider: "saml",
    startSso: ({ req, res, runtimeConfig }) => deps.handleSamlStart(req, res, runtimeConfig),
    callback: ({ req, res, runtimeConfig }) => deps.handleSamlAcs(req, res, runtimeConfig),
  },
});
