import { corePlugins } from "../core/plugins/corePlugins";
import { customPlugins } from "../custom/plugins/customPlugins";
import type { AppPluginDefinition } from "./types";
import type { PluginStatus } from "@shared";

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

const allPlugins = ensureUniquePlugins([...corePlugins, ...customPlugins]);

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
