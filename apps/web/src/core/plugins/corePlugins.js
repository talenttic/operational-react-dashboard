import { jsx as _jsx } from "react/jsx-runtime";
import { DashboardPage } from "../../pages/DashboardPage";
import { LogsPage } from "../../pages/LogsPage";
import { WorkflowPage } from "../../pages/WorkflowPage";
import { pluginConfig } from "../../plugins/plugin-config";
export const corePlugins = [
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
