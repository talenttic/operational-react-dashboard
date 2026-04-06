import type { RuntimeConfigPatch, RuntimePublicConfig } from "@shared";
import type { MutableEnvConfig } from "./envConfig";
import { applyRuntimeConfigPatch, normalizeConfigProfile } from "./runtimeConfig";

export const createRuntimeConfigResolver = (deps: {
  envConfig: MutableEnvConfig;
  readPatch: (profile: string) => RuntimeConfigPatch | null;
}) => {
  return (profile?: string): RuntimePublicConfig => {
    const selectedProfile = normalizeConfigProfile(profile, deps.envConfig.configProfiles.active);
    const base = {
      ...deps.envConfig.runtime,
      source: "env" as const,
      dbConfigEnabled: false,
      activeConfigProfile: selectedProfile,
      availableConfigProfiles: deps.envConfig.configProfiles.available,
    };

    const patch = deps.readPatch(selectedProfile);

    if (!deps.envConfig.enableDbConfig) {
      return base;
    }

    const toggleEnabled = patch?.dbConfigEnabled ?? true;
    if (!toggleEnabled) {
      return {
        ...base,
        dbConfigEnabled: false,
        source: "env",
      };
    }

    const merged = patch ? applyRuntimeConfigPatch(base, patch) : base;
    return {
      ...merged,
      activeConfigProfile: selectedProfile,
      availableConfigProfiles: deps.envConfig.configProfiles.available,
      dbConfigEnabled: true,
      source: "db",
    };
  };
};
