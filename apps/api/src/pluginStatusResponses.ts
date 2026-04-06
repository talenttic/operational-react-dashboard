import type { PluginStatus } from "@shared";

export const buildPluginStatusUpdateSuccessAuditPayload = (input: {
  profile: string;
  pluginId: string;
  pluginStatus: PluginStatus;
}): {
  profile: string;
  pluginId: string;
  pluginStatus: PluginStatus;
} => {
  return {
    profile: input.profile,
    pluginId: input.pluginId,
    pluginStatus: input.pluginStatus,
  };
};

export const buildPluginStatusUpdateResponse = (input: {
  profile: string;
  statuses: Record<string, PluginStatus>;
}): {
  ok: true;
  profile: string;
  statuses: Record<string, PluginStatus>;
} => {
  return {
    ok: true,
    profile: input.profile,
    statuses: input.statuses,
  };
};

export const buildPluginStatusListResponse = (input: {
  profile: string;
  statuses: Record<string, PluginStatus>;
}): {
  profile: string;
  statuses: Record<string, PluginStatus>;
} => {
  return {
    profile: input.profile,
    statuses: input.statuses,
  };
};
