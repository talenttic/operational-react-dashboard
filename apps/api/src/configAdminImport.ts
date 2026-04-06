import type { RuntimeConfigPatch, RuntimePublicConfig } from "@shared";
import type { Request, Response } from "express";
import { buildConfigAdminImportResponse } from "./configAdminResponses";
import { readConfigAdminImportPatch } from "./configAdminTransfer";

export const handleConfigAdminImport = (input: {
  req: Request;
  res: Pick<Response, "json">;
  profile: string;
  body: unknown;
  savePatch: (profile: string, patch: RuntimeConfigPatch) => void;
  resolveRuntimeConfig: (profile: string) => RuntimePublicConfig;
  writeAdminSuccess: (args: { req: Request; action: string; payload?: unknown }) => void;
}): void => {
  const patch = readConfigAdminImportPatch(input.body);
  input.savePatch(input.profile, patch);

  input.writeAdminSuccess({
    req: input.req,
    action: "admin.config.import",
    payload: { profile: input.profile, patch },
  });

  input.res.json(
    buildConfigAdminImportResponse({
      profile: input.profile,
      config: input.resolveRuntimeConfig(input.profile),
    }),
  );
};
