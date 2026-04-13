import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useNavigate } from "react-router-dom";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
const ActionButton = ({ label, onClick, primary = false, }) => (_jsx("button", { type: "button", onClick: onClick, className: [
        "rounded-lg px-3 py-1.5 text-xs font-medium",
        primary
            ? "border border-brand-500 bg-brand-500 text-white"
            : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
    ].join(" "), children: label }));
const InfoBlock = ({ title, children }) => (_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: title }), _jsx("div", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: children })] }));
const BulletList = ({ items }) => (_jsx("ul", { className: "space-y-2", children: items.map((item) => (_jsxs("li", { className: "flex items-start gap-2", children: [_jsx("span", { className: "mt-1.5 h-1.5 w-1.5 rounded-full bg-brand-500" }), _jsx("span", { children: item })] }, item))) }));
const CodePanel = ({ title, code }) => (_jsxs("div", { className: "rounded-xl border border-surface-200 bg-slate-950 p-3 dark:border-slate-700", children: [_jsx("p", { className: "mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300", children: title }), _jsx("pre", { className: "overflow-x-auto text-xs text-slate-100", children: _jsx("code", { children: code }) })] }));
export const DeveloperExamplesPage = () => {
    const navigate = useNavigate();
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Developer Examples", subtitle: "Detailed, copy-ready workflow and campaign pipeline examples with plugin and integration composition.", badges: ["Developer", "Examples", "Integration Map"] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Quick Navigation" }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx(ActionButton, { label: "Developer Docs", onClick: () => navigate("/developer-docs") }), _jsx(ActionButton, { label: "Workflows UI", onClick: () => navigate("/workflows"), primary: true }), _jsx(ActionButton, { label: "Campaign Pipelines UI", onClick: () => navigate("/plugins/campaign-pipelines"), primary: true }), _jsx(ActionButton, { label: "System Plugins", onClick: () => navigate("/system/plugins") })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Example 1: Campaign Launch Pipeline (A-F)" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Business goal", children: _jsx(BulletList, { items: [
                                        "Ingest campaign brief from Trello",
                                        "Generate/approve concept",
                                        "Produce multi-format assets",
                                        "QA and publish to Canto",
                                    ] }) }), _jsx(InfoBlock, { title: "Plugins used", children: _jsx(BulletList, { items: [
                                        "campaign-pipelines (stage orchestration)",
                                        "integration-hub (connector checks)",
                                        "approval-workflows (human approvals)",
                                        "policy-engine (allow/deny/require approval)",
                                        "notifications + webhooks (status updates)",
                                        "queue-ops + cronjobs (retries/scheduling)",
                                    ] }) }), _jsx(InfoBlock, { title: "Workflow integration config (template)", children: _jsx(CodePanel, { title: "Integrations JSON", code: `{
  "webhook": { "provider": "trello", "path": "/hooks/trello", "enabled": true },
  "notifications": { "channel": "trello_comment", "enabled": true },
  "cron": { "expression": "*/10 * * * *", "enabled": true },
  "approval": { "required": true, "workflowId": "approval_workflow_marketing_v1" },
  "rules": { "policyId": "policy_campaign_dispatch_v1", "enabled": true }
}` }) }), _jsx(InfoBlock, { title: "Stage flow with outputs", children: _jsx(BulletList, { items: [
                                        "A Brief Validation -> validated/incomplete",
                                        "B Concept Creation -> draft/approved/escalated",
                                        "C Production -> queued/running/succeeded/failed",
                                        "D QA/Approval -> approved/rework/escalated",
                                        "E Distribution -> published asset bundle",
                                        "F Monitoring -> health metrics and run summaries",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Example 2: Incident-to-Change Workflow" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Business goal", children: _jsx(BulletList, { items: [
                                        "Detect and triage incident",
                                        "Run approval and risk policy checks",
                                        "Execute controlled production change",
                                        "Notify stakeholders and keep evidence trail",
                                    ] }) }), _jsx(InfoBlock, { title: "Plugins used", children: _jsx(BulletList, { items: [
                                        "incident-management",
                                        "approval-workflows",
                                        "policy-engine",
                                        "change-management",
                                        "notifications",
                                        "compliance-center",
                                    ] }) }), _jsx(InfoBlock, { title: "Suggested workflow dependencies", children: _jsx(CodePanel, { title: "Dependencies array", code: `[
  "incident-management",
  "approval-workflows",
  "policy-engine",
  "change-management",
  "notifications",
  "compliance"
]` }) }), _jsx(InfoBlock, { title: "Execution checkpoints", children: _jsx(BulletList, { items: [
                                        "policy.evaluated before dispatch",
                                        "approval.required for high-risk change",
                                        "workflow.action.dispatched for execution",
                                        "workflow.run.completed/failed for terminal status",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "UI Runbook (No Coding)" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Create + run campaign workflow", children: _jsx(BulletList, { items: [
                                        "Go to /workflows -> Create Campaign Workflow",
                                        "Create workflow instance under target profile",
                                        "Set integration JSON/cards and save",
                                        "Run execution and check timeline",
                                    ] }) }), _jsx(InfoBlock, { title: "Run full campaign pipeline", children: _jsx(BulletList, { items: [
                                        "Go to /plugins/campaign-pipelines",
                                        "Run Stage A through F actions in order",
                                        "Inspect run history, health, and dashboard summary",
                                        "Use /logs for troubleshooting and verification",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "API Runbook (Optional)" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(CodePanel, { title: "Create workflow + save integrations", code: `curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"profileId":"arc_default","name":"Example Campaign Launch","status":"active"}'

curl -X PUT "http://localhost:3001/plugin/campaign-pipelines/workflows/<workflowId>/integrations" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"notifications":{"channel":"trello_comment","enabled":true}}'` }), _jsx(CodePanel, { title: "Execute workflow", code: `curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows/<workflowId>/executions" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"triggerType":"manual","payload":{"campaignId":"cmp_demo_001"}}'` })] })] })] }));
};
