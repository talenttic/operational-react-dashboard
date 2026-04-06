import type { RuntimePublicConfig } from "@shared";
import type { Request, Response } from "express";
import { resolveRequestedProfile } from "./configProfileAccess";

export const handleConfigPublicRead = (input: {
  req: Request;
  res: Pick<Response, "json">;
  rawProfile: unknown;
  getRequestedConfigProfile: (profile: unknown) => string;
  resolveRuntimeConfig: (profile: string) => RuntimePublicConfig;
}): void => {
  const profile = resolveRequestedProfile(input.rawProfile, input.getRequestedConfigProfile);
  input.res.json(input.resolveRuntimeConfig(profile));
};
