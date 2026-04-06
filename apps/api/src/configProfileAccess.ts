import type { RuntimeConfigPatch } from "@shared";
import type { ConfigStore } from "./configStore";

export const resolveRequestedProfile = (
  rawProfile: unknown,
  getRequestedConfigProfile: (profile: unknown) => string,
): string => {
  return getRequestedConfigProfile(rawProfile);
};

export const readProfilePatchOrDefault = (
  configStore: Pick<ConfigStore, "readPatch">,
  profile: string,
): RuntimeConfigPatch => {
  return configStore.readPatch(profile) ?? {};
};
