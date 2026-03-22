import type { Request, Response } from "express";
import type { AuthProviderKey, RuntimePublicConfig } from "@shared";

export interface AuthAdapterContext {
  req: Request;
  res: Response;
  runtimeConfig: RuntimePublicConfig;
}

export interface AuthAdapter {
  provider: AuthProviderKey;
  login?: (context: AuthAdapterContext) => Promise<void> | void;
  startSso?: (context: AuthAdapterContext) => Promise<void> | void;
  callback?: (context: AuthAdapterContext) => Promise<void> | void;
}

export type AuthAdapterRegistry = Record<AuthProviderKey, AuthAdapter>;

