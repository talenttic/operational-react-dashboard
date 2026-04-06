import type { RuntimeConfigPatch, RuntimePublicConfig } from "@shared";
import { resolveImportRuntimeConfigPatch } from "./runtimeConfig";

export interface ConfigAdminExportPayload {
  version: 1;
  profile: string;
  exportedAt: string;
  patch: RuntimeConfigPatch;
  runtime: RuntimePublicConfig;
}

export const createConfigAdminExportPayload = (input: {
  profile: string;
  patch: RuntimeConfigPatch;
  runtime: RuntimePublicConfig;
  nowIso?: string;
}): ConfigAdminExportPayload => {
  return {
    version: 1,
    profile: input.profile,
    exportedAt: input.nowIso ?? new Date().toISOString(),
    patch: input.patch,
    runtime: input.runtime,
  };
};

export const readConfigAdminImportPatch = (input: unknown): RuntimeConfigPatch => {
  return resolveImportRuntimeConfigPatch(input);
};
