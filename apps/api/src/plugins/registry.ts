import type { ApiPluginContext, ApiPluginDefinition } from "./types";
import { coreApiPlugins } from "../core/plugins/corePlugins";
import { customApiPlugins } from "../custom/plugins/customPlugins";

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

const allApiPlugins = ensureUniquePlugins([...coreApiPlugins, ...customApiPlugins]);

export const registerApiPlugins = (context: {
  app: Parameters<ApiPluginDefinition["register"]>[0];
  pluginContext: ApiPluginContext;
}) => {
  for (const plugin of allApiPlugins) {
    plugin.register(context.app, context.pluginContext);
  }
};
