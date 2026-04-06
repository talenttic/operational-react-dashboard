import type { RuntimeConfigPatch, RuntimePublicConfig } from "@shared";
import type { Request, Response } from "express";
import { buildConfigAdminUpdateResponse } from "./configAdminResponses";
import { mergeRuntimeConfigPatches, sanitizeRuntimeConfigPatch } from "./runtimeConfig";

export const resolveMergedConfigAdminPatch = (input: {
  body: unknown;
  currentPatch: RuntimeConfigPatch;
}): {
  patch: RuntimeConfigPatch;
  mergedPatch: RuntimeConfigPatch;
} => {
  const patch = sanitizeRuntimeConfigPatch(input.body);
  return {
    patch,
    mergedPatch: mergeRuntimeConfigPatches(input.currentPatch, patch),
  };
};

export const handleConfigAdminUpdate = (input: {
  req: Request;
  res: Pick<Response, "json">;
  profile: string;
  body: unknown;
  readProfilePatch: (profile: string) => RuntimeConfigPatch;
  savePatch: (profile: string, patch: RuntimeConfigPatch) => void;
  resolveRuntimeConfig: (profile: string) => RuntimePublicConfig;
  writeAdminSuccess: (args: { req: Request; action: string; payload?: unknown }) => void;
}): void => {
  const currentPatch = input.readProfilePatch(input.profile);
  const { patch, mergedPatch } = resolveMergedConfigAdminPatch({
    body: input.body,
    currentPatch,
  });

  input.savePatch(input.profile, mergedPatch);
  input.writeAdminSuccess({
    req: input.req,
    action: "admin.config.update",
    payload: { profile: input.profile, patch },
  });
  input.res.json(
    buildConfigAdminUpdateResponse({
      config: input.resolveRuntimeConfig(input.profile),
    }),
  );
};
