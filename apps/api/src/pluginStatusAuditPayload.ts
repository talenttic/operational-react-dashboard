import type { PluginStatus } from "@shared";
import type { PluginStatusTransitionValidationError } from "./pluginStatusUpdate";

export const buildPluginStatusTransitionFailureAuditPayload = (input: {
  profile: string;
  pluginId: string;
  pluginStatus: PluginStatus;
  transition: PluginStatusTransitionValidationError;
}): {
  profile: string;
  pluginId: string;
  pluginStatus: PluginStatus;
  reason: PluginStatusTransitionValidationError["reason"];
  inactiveDependencies?: string[];
  activeDependents?: string[];
} => {
  return {
    profile: input.profile,
    pluginId: input.pluginId,
    pluginStatus: input.pluginStatus,
    reason: input.transition.reason,
    ...(input.transition.inactiveDependencies
      ? { inactiveDependencies: input.transition.inactiveDependencies }
      : {}),
    ...(input.transition.activeDependents
      ? { activeDependents: input.transition.activeDependents }
      : {}),
  };
};
