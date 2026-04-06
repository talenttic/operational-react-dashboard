import type { PluginStatus } from "@shared";
import type { Request, Response } from "express";
import { buildPluginStatusListResponse } from "./pluginStatusResponses";
import { resolveRequestedProfile } from "./configProfileAccess";

export const handlePluginStatusList = (input: {
  req: Request;
  res: Pick<Response, "json">;
  rawProfile: unknown;
  getRequestedConfigProfile: (profile: unknown) => string;
  readPluginStatuses: (profile: string) => Record<string, PluginStatus>;
}): void => {
  const profile = resolveRequestedProfile(input.rawProfile, input.getRequestedConfigProfile);
  const statuses = input.readPluginStatuses(profile);
  input.res.json(
    buildPluginStatusListResponse({
      profile,
      statuses,
    }),
  );
};
