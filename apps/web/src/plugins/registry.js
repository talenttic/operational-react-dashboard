import { corePlugins } from "../core/plugins/corePlugins";
import { customPlugins } from "../custom/plugins/customPlugins";
const ensureUniquePlugins = (plugins) => {
    const seenIds = new Set();
    const seenRoutes = new Set();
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
const withStatusOverrides = (plugins, statusOverrides) => {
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
export const getActivePlugins = (statusOverrides) => {
    return withStatusOverrides(allPlugins, statusOverrides).filter((plugin) => plugin.status === "active");
};
export const getAllPlugins = (statusOverrides) => {
    return withStatusOverrides(allPlugins, statusOverrides);
};
