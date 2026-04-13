import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
const coreSurfaces = [
    {
        name: "Core Dashboard",
        route: "/",
        whatItDoes: "Shows system summary and plugin/module overview.",
        whenToUse: "Start here to confirm system is healthy and modules are active.",
    },
    {
        name: "Workflows",
        route: "/workflows",
        whatItDoes: "Create campaign workflow instances, attach integrations, run executions, and inspect execution timeline.",
        whenToUse: "Use this to create and run workflow instances from UI.",
    },
    {
        name: "Campaign Pipelines",
        route: "/plugins/campaign-pipelines",
        whatItDoes: "Runs the full campaign pipeline stages (A-F) and operational controls.",
        whenToUse: "Use this for end-to-end campaign pipeline execution.",
    },
    {
        name: "AI Workflows",
        route: "/plugins/ai-workflows",
        whatItDoes: "AI brief analysis and AI run orchestration controls.",
        whenToUse: "Use this when AI analysis/dispatch is part of your flow.",
    },
    {
        name: "Enterprise Logs",
        route: "/logs",
        whatItDoes: "Central log and event visibility.",
        whenToUse: "Use this for troubleshooting and run verification.",
    },
    {
        name: "System Plugins",
        route: "/system/plugins",
        whatItDoes: "Activate/deactivate plugins and verify platform composition.",
        whenToUse: "Use this first when UI capabilities seem missing.",
    },
];
const onboardingChecklistItems = [
    { id: "bootstrap", label: "Run bootstrap and start app", route: "/developer-docs" },
    { id: "login", label: "Login with admin account", route: "/developer-docs" },
    { id: "plugins", label: "Verify required plugins in System Plugins", route: "/system/plugins" },
    { id: "permissions", label: "Confirm campaign and aiworkflow permissions", route: "/admin/rbac" },
    { id: "workflow_create", label: "Create first campaign workflow", route: "/workflows" },
    { id: "workflow_run", label: "Run first workflow execution", route: "/workflows" },
    { id: "pipeline_a_f", label: "Run campaign pipeline stages A-F", route: "/plugins/campaign-pipelines" },
    { id: "logs", label: "Verify events/logs for execution", route: "/logs" },
];
const CHECKLIST_STORAGE_KEY = "developer_docs_onboarding_checklist_v1";
const ActionButton = ({ label, onClick, primary = false, }) => (_jsx("button", { type: "button", onClick: onClick, className: [
        "rounded-lg px-3 py-1.5 text-xs font-medium",
        primary
            ? "border border-brand-500 bg-brand-500 text-white"
            : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
    ].join(" "), children: label }));
const InfoBlock = ({ title, children }) => (_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: title }), _jsx("div", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: children })] }));
const BulletList = ({ items }) => (_jsx("ul", { className: "space-y-2", children: items.map((item) => (_jsxs("li", { className: "flex items-start gap-2", children: [_jsx("span", { className: "mt-1.5 h-1.5 w-1.5 rounded-full bg-brand-500" }), _jsx("span", { children: item })] }, item))) }));
const StepList = ({ steps }) => (_jsx("ol", { className: "space-y-2", children: steps.map((step, index) => (_jsxs("li", { className: "flex items-start gap-3", children: [_jsx("span", { className: "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500 text-[11px] font-bold text-white", children: index + 1 }), _jsx("span", { className: "text-sm text-ink-700 dark:text-slate-200", children: step })] }, step))) }));
const CodePanel = ({ title, code }) => (_jsxs("div", { className: "rounded-xl border border-surface-200 bg-slate-950 p-3 dark:border-slate-700", children: [_jsx("p", { className: "mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300", children: title }), _jsx("pre", { className: "overflow-x-auto text-xs text-slate-100", children: _jsx("code", { children: code }) })] }));
export const DeveloperDocsPage = () => {
    const navigate = useNavigate();
    const [checklistState, setChecklistState] = useState({});
    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
            if (!raw) {
                return;
            }
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object") {
                return;
            }
            setChecklistState(parsed);
        }
        catch {
            // Ignore invalid local storage payloads.
        }
    }, []);
    useEffect(() => {
        try {
            window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checklistState));
        }
        catch {
            // Ignore storage write errors in restricted environments.
        }
    }, [checklistState]);
    const completion = useMemo(() => {
        const total = onboardingChecklistItems.length;
        const done = onboardingChecklistItems.filter((item) => checklistState[item.id]).length;
        const percent = total === 0 ? 0 : Math.round((done / total) * 100);
        return { total, done, percent };
    }, [checklistState]);
    const nextPending = useMemo(() => onboardingChecklistItems.find((item) => !checklistState[item.id]) ?? null, [checklistState]);
    const toggleChecklistItem = (id) => {
        setChecklistState((prev) => ({ ...prev, [id]: !prev[id] }));
    };
    const markAllChecklistItems = () => {
        const next = {};
        for (const item of onboardingChecklistItems) {
            next[item.id] = true;
        }
        setChecklistState(next);
    };
    const resetChecklistItems = () => {
        setChecklistState({});
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Developer Docs", subtitle: "No-code first setup and execution guide: understand core app parts, create workflows, run pipelines.", badges: ["Developer", "No-Code Path", "E2E"] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Quick Navigation" }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx(ActionButton, { label: "System Plugins", onClick: () => navigate("/system/plugins") }), _jsx(ActionButton, { label: "Workflows", onClick: () => navigate("/workflows"), primary: true }), _jsx(ActionButton, { label: "Campaign Pipelines", onClick: () => navigate("/plugins/campaign-pipelines"), primary: true }), _jsx(ActionButton, { label: "AI Workflows", onClick: () => navigate("/plugins/ai-workflows") }), _jsx(ActionButton, { label: "Developer Examples", onClick: () => navigate("/developer-docs/examples") }), _jsx(ActionButton, { label: "Logs", onClick: () => navigate("/logs") })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Interactive Onboarding Checklist" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Track your setup progress. This checklist is saved in your browser for this environment." }), _jsxs("div", { className: "mt-3 rounded-lg border border-surface-200 bg-white/70 p-3 dark:border-slate-700 dark:bg-slate-900/50", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsxs("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: ["Progress: ", completion.done, "/", completion.total, " (", completion.percent, "%)"] }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx(ActionButton, { label: "Mark All Complete", onClick: markAllChecklistItems }), _jsx(ActionButton, { label: "Reset", onClick: resetChecklistItems }), nextPending ? (_jsx(ActionButton, { label: `Open Next: ${nextPending.label}`, onClick: () => navigate(nextPending.route), primary: true })) : null] })] }), _jsx("div", { className: "mt-2 h-2 overflow-hidden rounded-full bg-surface-200 dark:bg-slate-800", children: _jsx("div", { className: "h-full bg-brand-500 transition-all", style: { width: `${completion.percent}%` } }) }), _jsx("div", { className: "mt-3 space-y-2", children: onboardingChecklistItems.map((item) => (_jsxs("label", { className: "flex items-center justify-between gap-3 rounded-md border border-surface-200 bg-white/80 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900/60", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("input", { type: "checkbox", checked: Boolean(checklistState[item.id]), onChange: () => toggleChecklistItem(item.id) }), _jsx("span", { className: "text-ink-700 dark:text-slate-200", children: item.label })] }), _jsx("button", { type: "button", onClick: () => navigate(item.route), className: "rounded-md border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Open" })] }, item.id))) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Core App Map (What Each Part Does)" }), _jsx("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: coreSurfaces.map((surface) => (_jsxs(InfoBlock, { title: `${surface.name} (${surface.route})`, children: [_jsx("p", { children: surface.whatItDoes }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["When to use: ", surface.whenToUse] })] }, surface.name))) })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "How Workflow, Pipeline, and Plugins Relate" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Simple Relationship Model", children: _jsx(StepList, { steps: [
                                        "Plugin provides capability (campaign-pipelines, notifications, approvals, policy, etc.).",
                                        "Profile stores settings/rules for runtime behavior.",
                                        "Workflow is a runnable campaign workflow instance bound to a profile.",
                                        "Execution run is one run record generated when a workflow is triggered.",
                                        "Pipeline page executes domain stages (A-F) using those profile + integration settings.",
                                    ] }) }), _jsx(InfoBlock, { title: "Decision Rule", children: _jsx(BulletList, { items: [
                                        "Need to run existing campaign flow? Use UI only.",
                                        "Need to create workflow instance? Use /workflows UI.",
                                        "Need to change stage/business engine fundamentally? Build/update plugin code.",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "No-Code Setup (Step-by-Step)" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "A. One-time setup", children: _jsx(StepList, { steps: [
                                        "Run npm run bootstrap.",
                                        "Run npm run dev:all.",
                                        "Open http://localhost:4173 and login as admin.",
                                        "Go to /system/plugins.",
                                        "Ensure campaign-pipelines, integration-hub, and ai-workflow-orchestrator are active.",
                                    ] }) }), _jsx(InfoBlock, { title: "B. Access check (if buttons are disabled)", children: _jsx(BulletList, { items: [
                                        "Confirm campaign:list, campaign:create, campaign:update.",
                                        "Confirm aiworkflows:list and aiworkflows:create.",
                                        "If missing, use admin RBAC pages to grant required permissions.",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Create Your First Workflow (UI Click Path)" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Exact clicks in /workflows", children: _jsx(StepList, { steps: [
                                        "Open /workflows.",
                                        "Click header button: Create Campaign Workflow.",
                                        "In Campaign Workflow Builder, select profile (ARC Default).",
                                        "Enter workflow name.",
                                        "Click Create Workflow.",
                                        "In Selected Workflow dropdown, confirm your new campaign workflow is selected.",
                                    ] }) }), _jsx(InfoBlock, { title: "Then configure and run", children: _jsx(StepList, { steps: [
                                        "Open Workflow Integrations section.",
                                        "Set at least notification or webhook integration.",
                                        "Click Save Integrations.",
                                        "Open Workflow Execution section.",
                                        "Choose trigger type and payload.",
                                        "Click Run Workflow and verify timeline/events.",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Run Full Campaign Pipeline A-F (UI Click Path)" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Pipeline stage sequence", children: _jsx(StepList, { steps: [
                                        "Open /plugins/campaign-pipelines.",
                                        "Run Validate Brief (Stage A).",
                                        "Run Evaluate Signals and Generate Concept (Stage B).",
                                        "Run Dispatch Production and Execute Production (Stage C).",
                                        "Run Create QA Review and submit QA decision (Stage D).",
                                        "Run Publish Distribution (Stage E).",
                                        "Check Dashboard Summary and Health (Stage F).",
                                    ] }) }), _jsx(InfoBlock, { title: "Recommended plugin stack", children: _jsx(BulletList, { items: [
                                        "campaign-pipelines: stage orchestration",
                                        "integration-hub: connector checks",
                                        "notifications + webhooks: operational updates",
                                        "approval-workflows + policy-engine: governed approvals and policy checks",
                                        "queue-ops + cronjobs: retries and scheduling",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "API E2E Option (Optional)" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(CodePanel, { title: "Sample pipeline run", code: `curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af/bootstrap" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json"

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af/run" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"triggerType":"manual"}'` }), _jsx(CodePanel, { title: "Workflow create + execute", code: `curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"profileId":"arc_default","name":"My First Workflow","status":"active"}'

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows/<workflowId>/executions" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"triggerType":"manual","payload":{"source":"developer-docs"}}'` })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "Most Common Confusions" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Why do I only see Run Workflow?", children: _jsx(BulletList, { items: [
                                        "You are likely looking at a core workflow context.",
                                        "Use Create Campaign Workflow button to move into campaign builder context.",
                                        "Ensure campaign:create permission exists.",
                                    ] }) }), _jsx(InfoBlock, { title: "Do I need coding to run workflows/pipelines?", children: _jsx(BulletList, { items: [
                                        "No, for existing workflow/pipeline capabilities in UI.",
                                        "Yes, only when creating a brand new pipeline type/plugin.",
                                    ] }) })] })] }), _jsx(SurfaceCard, { className: "p-6", children: _jsxs("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: ["Full CLI/bootstrap details are in ", _jsx("code", { children: "docs/quick-start.md" }), ". Plugin contracts and route catalog are in", " ", _jsx("code", { children: "docs/plugins.md" }), "."] }) })] }));
};
