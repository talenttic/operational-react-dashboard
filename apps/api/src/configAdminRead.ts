import type { RuntimeAdminConfig, RuntimePublicConfig } from "@shared";
import type { Request, Response } from "express";
import { resolveRequestedProfile } from "./configProfileAccess";

export const buildRuntimeAdminConfig = (
  runtimeConfig: RuntimePublicConfig,
  allowConfigWrites: boolean,
): RuntimeAdminConfig => {
  return {
    ...runtimeConfig,
    allowConfigWrites,
  };
};

export const handleConfigAdminRead = (input: {
  req: Request;
  res: Pick<Response, "json">;
  rawProfile: unknown;
  allowConfigWrites: boolean;
  getRequestedConfigProfile: (profile: unknown) => string;
  resolveRuntimeConfig: (profile: string) => RuntimePublicConfig;
  writeAdminSuccess: (args: { req: Request; action: string; payload?: unknown }) => void;
}): void => {
  const profile = resolveRequestedProfile(input.rawProfile, input.getRequestedConfigProfile);
  const runtimeConfig = input.resolveRuntimeConfig(profile);
  input.writeAdminSuccess({
    req: input.req,
    action: "admin.config.read",
    payload: { profile },
  });
  input.res.json(buildRuntimeAdminConfig(runtimeConfig, input.allowConfigWrites));
};
