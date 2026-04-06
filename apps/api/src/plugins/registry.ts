import type { ApiPluginContext, ApiPluginDefinition } from "./types";
import { coreApiPlugins } from "../core/plugins/corePlugins";
import { customApiPlugins } from "../custom/plugins/customPlugins";
import { pluginManifest } from "@shared";

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const ensureUniquePlugins = (plugins: ApiPluginDefinition[]): ApiPluginDefinition[] => {
  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();

  for (const plugin of plugins) {
    if (seenIds.has(plugin.id)) {
      throw new Error(`Duplicate API plugin id detected: ${plugin.id}`);
    }

    if (seenPaths.has(plugin.mountPath)) {
      throw new Error(`Duplicate API plugin mountPath detected: ${plugin.mountPath}`);
    }

    seenIds.add(plugin.id);
    seenPaths.add(plugin.mountPath);
  }

  return plugins;
};

const selectPluginsForRuntime = (plugins: ApiPluginDefinition[]): ApiPluginDefinition[] => {
  const templateModeEnabled = asBoolean(process.env.TEMPLATE_MODE, false);
  const manifestEntries = pluginManifest.filter((entry) => entry.surfaces.includes("api"));
  if (manifestEntries.length === 0) {
    return plugins;
  }

  const pluginById = new Map<string, ApiPluginDefinition>(plugins.map((plugin) => [plugin.id, plugin]));
  const ordered: ApiPluginDefinition[] = [];

  for (const entry of manifestEntries) {
    if (templateModeEnabled && !entry.enabledInTemplate) {
      continue;
    }
    const candidate = pluginById.get(entry.id);
    if (candidate) {
      ordered.push(candidate);
    }
  }

  return ordered.length > 0 ? ordered : plugins;
};

const allApiPlugins = ensureUniquePlugins(selectPluginsForRuntime([...coreApiPlugins, ...customApiPlugins]));

export const registerApiPlugins = (context: {
  app: Parameters<ApiPluginDefinition["register"]>[0];
  pluginContext: ApiPluginContext;
}) => {
  for (const plugin of allApiPlugins) {
    plugin.register(context.app, context.pluginContext);
  }
};
