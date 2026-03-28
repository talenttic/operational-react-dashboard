import { type ReactNode, useMemo } from "react";
import type { AppPluginDefinition } from "../plugins/types";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

type StakeholderDocsPageProps = {
  activePlugins: AppPluginDefinition[];
};

const Pill = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex rounded-full border border-surface-200 bg-white px-3 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
    {children}
  </span>
);

export const StakeholderDocsPage = ({ activePlugins }: StakeholderDocsPageProps) => {
  const presentSummary = useMemo(() => {
    const pluginCount = activePlugins.filter((plugin) => plugin.route.path.startsWith("/plugins")).length;
    const coreCount = activePlugins.length - pluginCount;
    const operationsCount = activePlugins.filter((plugin) =>
      [
        "incident",
        "approval",
        "policy",
        "queue",
        "change",
        "cron",
        "notification",
        "webhook",
      ].some((keyword) => plugin.id.includes(keyword)),
    ).length;
    const automationCount = activePlugins.filter((plugin) =>
      ["ai-workflow", "automations", "integration", "queue"].some((keyword) => plugin.id.includes(keyword)),
    ).length;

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
      summary:
        "Work-intake from any PM/content source -> AI enrichment -> policy/approval gate -> queue dispatch -> publishing/DAM delivery tracking.",
    },
    {
      title: "Production Change Governance",
      summary:
        "Draft change requests, route approvals, enforce windows, deploy with audit visibility and rollback evidence.",
    },
    {
      title: "Security and Compliance Oversight",
      summary:
        "Monitor auth/admin activity, credential posture, and compliance controls with export-ready records.",
    },
    {
      title: "Incident and Reliability Operations",
      summary:
        "Track incidents with assignment and SLA metadata, route notifications, and trigger remediation workflows.",
    },
  ];

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Stakeholder Documentation"
        subtitle="Internal briefing view for leadership and delivery stakeholders."
        badges={["Internal", "Stakeholder", "Execution-Ready"]}
      />

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">1. What Is Currently Present</h2>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Pill>{presentSummary.coreCount} core modules</Pill>
          <Pill>{presentSummary.pluginCount} active plugin modules</Pill>
          <Pill>{presentSummary.operationsCount} operations-focused modules</Pill>
          <Pill>{presentSummary.automationCount} automation/integration modules</Pill>
        </div>
        <p className="mt-4 text-sm text-ink-600 dark:text-slate-300">
          The platform already includes enterprise controls across auth, RBAC, audit logging, plugin lifecycle
          management, workflow orchestration, queue operations, and integrations.
        </p>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">2. What We Can Do Today</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {capabilityBlocks.map((block) => (
            <div
              key={block.title}
              className="rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40"
            >
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-700 dark:text-slate-200">
                {block.title}
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-ink-600 dark:text-slate-300">
                {block.points.map((point) => (
                  <li key={point}>• {point}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">3. Priority Use Cases</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {useCases.map((useCase) => (
            <div
              key={useCase.title}
              className="rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40"
            >
              <h3 className="text-base font-semibold text-ink-900 dark:text-white">{useCase.title}</h3>
              <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">{useCase.summary}</p>
            </div>
          ))}
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">4. Documentation and QA Coverage</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40">
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">Stakeholder Docs (This UI)</h3>
            <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
              This page is intended for internal stakeholder alignment and implementation planning snapshots.
            </p>
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Source: <code>apps/web/src/pages/StakeholderDocsPage.tsx</code>
            </p>
          </div>
          <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40">
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">UI QA Manual Testing</h3>
            <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
              End-to-end manual test steps for navigation, RBAC, plugins, and operational workflows are maintained in
              the plugin checklist.
            </p>
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Reference: <code>docs/plugin-checklist.md</code> → <code>UI Manual Testing Checklist (Step-by-Step)</code>
            </p>
          </div>
        </div>
      </SurfaceCard>
    </div>
  );
};
