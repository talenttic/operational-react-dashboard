export const requiredPluginIds = ["core-dashboard"];
export const pluginDependencyMap = {
    "custom-notifications": ["custom-webhooks"],
    "incident-management-detail": ["incident-management"],
    "ai-workflow-orchestrator": ["integration-hub"],
    "ai-workflow-run-detail": ["ai-workflow-orchestrator"],
    "cronjobs-runs": ["cronjobs"],
    "rag-knowledge": ["integration-hub", "queue-ops"],
};
