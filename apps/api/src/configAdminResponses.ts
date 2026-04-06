import type { RuntimePublicConfig } from "@shared";

export const buildConfigAdminUpdateResponse = (input: {
  config: RuntimePublicConfig;
}): {
  ok: true;
  config: RuntimePublicConfig;
} => {
  return {
    ok: true,
    config: input.config,
  };
};

export const buildConfigAdminImportResponse = (input: {
  profile: string;
  config: RuntimePublicConfig;
}): {
  ok: true;
  profile: string;
  config: RuntimePublicConfig;
} => {
  return {
    ok: true,
    profile: input.profile,
    config: input.config,
  };
};
