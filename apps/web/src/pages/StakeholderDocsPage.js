import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo } from "react";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
const Pill = ({ children }) => (_jsx("span", { className: "inline-flex rounded-full border border-surface-200 bg-white px-3 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: children }));
export const StakeholderDocsPage = ({ activePlugins }) => {
    const presentSummary = useMemo(() => {
        const pluginCount = activePlugins.filter((plugin) => plugin.route.path.startsWith("/plugins")).length;
        const coreCount = activePlugins.length - pluginCount;
        const operationsCount = activePlugins.filter((plugin) => [
            "incident",
            "approval",
            "policy",
            "queue",
            "change",
            "cron",
            "notification",
            "webhook",
        ].some((keyword) => plugin.id.includes(keyword))).length;
        const automationCount = activePlugins.filter((plugin) => ["ai-workflow", "automations", "integration", "queue"].some((keyword) => plugin.id.includes(keyword))).length;
        return { pluginCount, coreCount, operationsCount, automationCount };
    }, [activePlugins]);
    const capabilityBlocks = [
        {
            title: "Governed Operations Console",
            points: [
                "RBAC, session controls, and plugin-level access checks.",
                "System health, plugin status controls, and configuration diagnostics.",
                "Unified operational logging, exports, and retention controls.",
            ],
        },
        {
            title: "Workflow + Queue Execution",
            points: [
                "Approval workflows, policy evaluation, and change lifecycle controls.",
                "Queue operations for retry/pause/resume and visibility into job states.",
                "Cron orchestration for recurring operations and run history tracking.",
            ],
        },
        {
            title: "Integrations + Delivery",
            points: [
                "Connector and sync management for upstream systems.",
                "Webhook and notification pipelines with delivery telemetry.",
                "AI workflow orchestration entry points for multi-step processing.",
            ],
        },
    ];
    const useCases = [
        {
            title: "Marketing Asset Pipeline",
            summary: "Work-intake from any PM/content source -> AI enrichment -> policy/approval gate -> queue dispatch -> publishing/DAM delivery tracking.",
        },
        {
            title: "Production Change Governance",
            summary: "Draft change requests, route approvals, enforce windows, deploy with audit visibility and rollback evidence.",
        },
        {
            title: "Security and Compliance Oversight",
            summary: "Monitor auth/admin activity, credential posture, and compliance controls with export-ready records.",
        },
        {
            title: "Incident and Reliability Operations",
            summary: "Track incidents with assignment and SLA metadata, route notifications, and trigger remediation workflows.",
        },
    ];
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Stakeholder Documentation", subtitle: "Internal briefing view for leadership and delivery stakeholders.", badges: ["Internal", "Stakeholder", "Execution-Ready"] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "1. What Is Currently Present" }), _jsxs("div", { className: "mt-4 flex flex-wrap justify-center gap-2", children: [_jsxs(Pill, { children: [presentSummary.coreCount, " core modules"] }), _jsxs(Pill, { children: [presentSummary.pluginCount, " active plugin modules"] }), _jsxs(Pill, { children: [presentSummary.operationsCount, " operations-focused modules"] }), _jsxs(Pill, { children: [presentSummary.automationCount, " automation/integration modules"] })] }), _jsx("p", { className: "mt-4 text-sm text-ink-600 dark:text-slate-300", children: "The platform already includes enterprise controls across auth, RBAC, audit logging, plugin lifecycle management, workflow orchestration, queue operations, and integrations." })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "2. What We Can Do Today" }), _jsx("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3", children: capabilityBlocks.map((block) => (_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-700 dark:text-slate-200", children: block.title }), _jsx("ul", { className: "mt-3 space-y-2 text-sm text-ink-600 dark:text-slate-300", children: block.points.map((point) => (_jsxs("li", { children: ["\u2022 ", point] }, point))) })] }, block.title))) })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "3. Priority Use Cases" }), _jsx("div", { className: "mt-4 grid grid-cols-1 gap-4 md:grid-cols-2", children: useCases.map((useCase) => (_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: useCase.title }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: useCase.summary })] }, useCase.title))) })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: "4. Documentation and QA Coverage" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Stakeholder Docs (This UI)" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "This page is intended for internal stakeholder alignment and implementation planning snapshots." }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Source: ", _jsx("code", { children: "apps/web/src/pages/StakeholderDocsPage.tsx" })] })] }), _jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "UI QA Manual Testing" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "End-to-end manual test steps for navigation, RBAC, plugins, and operational workflows are maintained in the plugin checklist." }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Reference: ", _jsx("code", { children: "docs/plugin-checklist.md" }), " \u2192 ", _jsx("code", { children: "UI Manual Testing Checklist (Step-by-Step)" })] })] })] })] })] }));
};
