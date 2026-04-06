import type { RuntimeConfigPatch, RuntimePublicConfig } from "@shared";
import type { Request, Response } from "express";
import { createConfigAdminExportPayload } from "./configAdminTransfer";
import { resolveRequestedProfile } from "./configProfileAccess";

export const handleConfigAdminExport = (input: {
  req: Request;
  res: Pick<Response, "json">;
  rawProfile: unknown;
  getRequestedConfigProfile: (profile: unknown) => string;
  resolveRuntimeConfig: (profile: string) => RuntimePublicConfig;
  readProfilePatch: (profile: string) => RuntimeConfigPatch;
  writeAdminSuccess: (args: { req: Request; action: string; payload?: unknown }) => void;
}): void => {
  const profile = resolveRequestedProfile(input.rawProfile, input.getRequestedConfigProfile);
  const runtime = input.resolveRuntimeConfig(profile);
  const patch = input.readProfilePatch(profile);

  input.writeAdminSuccess({
    req: input.req,
    action: "admin.config.export",
    payload: { profile },
  });

  input.res.json(
    createConfigAdminExportPayload({
      profile,
      patch,
      runtime,
    }),
  );
};
