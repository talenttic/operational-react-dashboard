import { normalizeConfigProfile } from "./runtimeConfig";
import { readQueryParam } from "./httpParams";

export const createRequestedConfigProfileReader = (defaultProfile: string) => {
  return (value: unknown): string => {
    const requested = readQueryParam(value);
    return normalizeConfigProfile(requested, defaultProfile);
  };
};
