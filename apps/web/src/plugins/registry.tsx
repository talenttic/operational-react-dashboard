import { corePlugins } from "../core/plugins/corePlugins";
import { customPlugins } from "../custom/plugins/customPlugins";
import type { AppPluginDefinition } from "./types";
import { pluginManifest, type PluginStatus } from "@shared";

const asBoolean = (value: string | boolean | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const ensureUniquePlugins = (plugins: AppPluginDefinition[]): AppPluginDefinition[] => {
  const seenIds = new Set<string>();
  const seenRoutes = new Set<string>();

  for (const plugin of plugins) {
    if (seenIds.has(plugin.id)) {
      throw new Error(`Duplicate plugin id detected: ${plugin.id}`);
    }

    if (seenRoutes.has(plugin.route.path)) {
      throw new Error(`Duplicate plugin route detected: ${plugin.route.path}`);
    }

    seenIds.add(plugin.id);
    seenRoutes.add(plugin.route.path);
  }

  return plugins;
};

const selectPluginsForRuntime = (plugins: AppPluginDefinition[]): AppPluginDefinition[] => {
  const templateModeEnabled = asBoolean(
    (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env
      ?.VITE_TEMPLATE_MODE,
    false,
  );
  const manifestEntries = pluginManifest.filter((entry) => entry.surfaces.includes("web"));
  if (manifestEntries.length === 0) {
    return plugins;
  }

  const pluginById = new Map<string, AppPluginDefinition>(plugins.map((plugin) => [plugin.id, plugin]));
  const ordered: AppPluginDefinition[] = [];

  for (const entry of manifestEntries) {
    if (templateModeEnabled && !entry.enabledInTemplate) {
      continue;
    }
    const candidate = pluginById.get(entry.id);
    if (!candidate) {
      continue;
    }
    if (templateModeEnabled && entry.forceActiveInTemplate) {
      ordered.push({ ...candidate, status: "active" });
      continue;
    }
    ordered.push(candidate);
  }

  return ordered.length > 0 ? ordered : plugins;
};

const allPlugins = ensureUniquePlugins(selectPluginsForRuntime([...corePlugins, ...customPlugins]));

const withStatusOverrides = (
  plugins: AppPluginDefinition[],
  statusOverrides?: Record<string, PluginStatus>,
): AppPluginDefinition[] => {
  if (!statusOverrides) {
    return plugins;
  }
  return plugins.map((plugin) => {
    const override = statusOverrides[plugin.id];
    if (!override || override === plugin.status) {
      return plugin;
    }
    return { ...plugin, status: override };
  });
};

export const getActivePlugins = (statusOverrides?: Record<string, PluginStatus>): AppPluginDefinition[] => {
  return withStatusOverrides(allPlugins, statusOverrides).filter((plugin) => plugin.status === "active");
};

export const getAllPlugins = (statusOverrides?: Record<string, PluginStatus>): AppPluginDefinition[] => {
  return withStatusOverrides(allPlugins, statusOverrides);
};
