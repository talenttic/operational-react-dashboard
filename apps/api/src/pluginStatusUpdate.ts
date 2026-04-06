import type { PluginStatus } from "@shared";

type ParseSuccess = {
  ok: true;
  pluginId: string;
  status: PluginStatus;
};

type ParseError = {
  ok: false;
  status: 400;
  code: "plugin_id_invalid" | "plugin_status_invalid";
  message: string;
};

type ValidationFailureReason = "plugin_required" | "dependencies_inactive" | "active_dependents";

type ValidationSuccess = {
  ok: true;
  updatedStatuses: Record<string, PluginStatus>;
};

type ValidationError = {
  ok: false;
  status: 409;
  code: "plugin_status_required" | "plugin_dependency_inactive" | "plugin_dependency_required_by_active";
  message: string;
  reason: ValidationFailureReason;
  inactiveDependencies?: string[];
  activeDependents?: string[];
};

export type PluginStatusTransitionValidationError = ValidationError;

export const parsePluginStatusUpdateInput = (
  pluginIdParam: unknown,
  statusValue: unknown,
): ParseSuccess | ParseError => {
  const pluginId = String(pluginIdParam ?? "").trim();
  if (!pluginId) {
    return {
      ok: false,
      status: 400,
      code: "plugin_id_invalid",
      message: "Plugin id is required",
    };
  }
  if (statusValue !== "active" && statusValue !== "inactive") {
    return {
      ok: false,
      status: 400,
      code: "plugin_status_invalid",
      message: "Plugin status must be active or inactive",
    };
  }
  return {
    ok: true,
    pluginId,
    status: statusValue,
  };
};

export const validatePluginStatusTransition = (input: {
  pluginId: string;
  status: PluginStatus;
  existingStatuses: Record<string, PluginStatus>;
  requiredPluginIds: readonly string[];
  pluginDependencyMap: Record<string, string[]>;
}): ValidationSuccess | ValidationError => {
  const getEffectiveStatus = (candidatePluginId: string): PluginStatus =>
    input.existingStatuses[candidatePluginId] ?? "active";

  if (
    input.status === "inactive" &&
    input.requiredPluginIds.includes(input.pluginId)
  ) {
    return {
      ok: false,
      status: 409,
      code: "plugin_status_required",
      message: `Plugin "${input.pluginId}" is required and cannot be deactivated`,
      reason: "plugin_required",
    };
  }

  if (input.status === "active") {
    const dependencies = input.pluginDependencyMap[input.pluginId] ?? [];
    const inactiveDependencies = dependencies.filter(
      (dependencyId) => getEffectiveStatus(dependencyId) !== "active",
    );
    if (inactiveDependencies.length > 0) {
      return {
        ok: false,
        status: 409,
        code: "plugin_dependency_inactive",
        message: `Cannot activate "${input.pluginId}" while dependencies are inactive: ${inactiveDependencies.join(", ")}`,
        reason: "dependencies_inactive",
        inactiveDependencies,
      };
    }
  }

  if (input.status === "inactive") {
    const activeDependents = Object.entries(input.pluginDependencyMap)
      .filter(
        ([dependentPluginId, dependencies]) =>
          dependentPluginId !== input.pluginId && dependencies.includes(input.pluginId),
      )
      .filter(([dependentPluginId]) => getEffectiveStatus(dependentPluginId) === "active")
      .map(([dependentPluginId]) => dependentPluginId);

    if (activeDependents.length > 0) {
      return {
        ok: false,
        status: 409,
        code: "plugin_dependency_required_by_active",
        message: `Cannot deactivate "${input.pluginId}" while active plugins depend on it: ${activeDependents.join(", ")}`,
        reason: "active_dependents",
        activeDependents,
      };
    }
  }

  return {
    ok: true,
    updatedStatuses: { ...input.existingStatuses, [input.pluginId]: input.status },
  };
};
