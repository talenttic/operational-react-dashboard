import { jsx as _jsx } from "react/jsx-runtime";
import { pluginConfig } from "./plugin-config";
import { DashboardPage } from "../pages/DashboardPage";
import { WorkflowPage } from "../pages/WorkflowPage";
import { LogsPage } from "../pages/LogsPage";
const allPlugins = [
    {
        id: "core-dashboard",
        name: "Core Dashboard",
        status: pluginConfig.coreDashboard ? "active" : "inactive",
        description: "Overview page that summarizes enabled product modules.",
        resource: { name: "dashboard", list: "/" },
        route: {
            path: "/",
            render: (activePlugins) => _jsx(DashboardPage, { activePlugins: activePlugins }),
        },
    },
    {
        id: "ai-workflows",
        name: "AI Workflows",
        status: pluginConfig.aiWorkflows ? "active" : "inactive",
        description: "Run and monitor workflow executions from the UI.",
        resource: { name: "workflows", list: "/workflows" },
        route: {
            path: "/workflows",
            render: () => _jsx(WorkflowPage, {}),
        },
    },
    {
        id: "enterprise-logs",
        name: "Enterprise Logs",
        status: pluginConfig.enterpriseLogs ? "active" : "inactive",
        description: "Inspect frontend/backend request and event traffic in one stream.",
        resource: { name: "logs", list: "/logs" },
        route: {
            path: "/logs",
            render: () => _jsx(LogsPage, {}),
        },
    },
];
export const getActivePlugins = () => {
    return allPlugins.filter((plugin) => plugin.status === "active");
};
