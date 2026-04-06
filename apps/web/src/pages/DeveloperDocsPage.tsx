import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

type CoreSurface = {
  name: string;
  route: string;
  whatItDoes: string;
  whenToUse: string;
};

const coreSurfaces: CoreSurface[] = [
  {
    name: "Core Dashboard",
    route: "/",
    whatItDoes: "Shows system summary and plugin/module overview.",
    whenToUse: "Start here to confirm system is healthy and modules are active.",
  },
  {
    name: "Workflows",
    route: "/workflows",
    whatItDoes:
      "Create campaign workflow instances, attach integrations, run executions, and inspect execution timeline.",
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

type OnboardingChecklistItem = {
  id: string;
  label: string;
  route: string;
};

const onboardingChecklistItems: OnboardingChecklistItem[] = [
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

const ActionButton = ({
  label,
  onClick,
  primary = false,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={[
      "rounded-lg px-3 py-1.5 text-xs font-medium",
      primary
        ? "border border-brand-500 bg-brand-500 text-white"
        : "border border-surface-300 bg-white text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
    ].join(" ")}
  >
    {label}
  </button>
);

const InfoBlock = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40">
    <h3 className="text-base font-semibold text-ink-900 dark:text-white">{title}</h3>
    <div className="mt-3 text-sm text-ink-600 dark:text-slate-300">{children}</div>
  </div>
);

const BulletList = ({ items }: { items: string[] }) => (
  <ul className="space-y-2">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2">
        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-brand-500" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const StepList = ({ steps }: { steps: string[] }) => (
  <ol className="space-y-2">
    {steps.map((step, index) => (
      <li key={step} className="flex items-start gap-3">
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500 text-[11px] font-bold text-white">
          {index + 1}
        </span>
        <span className="text-sm text-ink-700 dark:text-slate-200">{step}</span>
      </li>
    ))}
  </ol>
);

const CodePanel = ({ title, code }: { title: string; code: string }) => (
  <div className="rounded-xl border border-surface-200 bg-slate-950 p-3 dark:border-slate-700">
    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">{title}</p>
    <pre className="overflow-x-auto text-xs text-slate-100">
      <code>{code}</code>
    </pre>
  </div>
);

export const DeveloperDocsPage = () => {
  const navigate = useNavigate();
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, boolean>;
      if (!parsed || typeof parsed !== "object") {
        return;
      }
      setChecklistState(parsed);
    } catch {
      // Ignore invalid local storage payloads.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checklistState));
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }, [checklistState]);

  const completion = useMemo(() => {
    const total = onboardingChecklistItems.length;
    const done = onboardingChecklistItems.filter((item) => checklistState[item.id]).length;
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);
    return { total, done, percent };
  }, [checklistState]);

  const nextPending = useMemo(
    () => onboardingChecklistItems.find((item) => !checklistState[item.id]) ?? null,
    [checklistState],
  );

  const toggleChecklistItem = (id: string) => {
    setChecklistState((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const markAllChecklistItems = () => {
    const next: Record<string, boolean> = {};
    for (const item of onboardingChecklistItems) {
      next[item.id] = true;
    }
    setChecklistState(next);
  };

  const resetChecklistItems = () => {
    setChecklistState({});
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Developer Docs"
        subtitle="No-code first setup and execution guide: understand core app parts, create workflows, run pipelines."
        badges={["Developer", "No-Code Path", "E2E"]}
      />

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Quick Navigation</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton label="System Plugins" onClick={() => navigate("/system/plugins")} />
          <ActionButton label="Workflows" onClick={() => navigate("/workflows")} primary />
          <ActionButton label="Campaign Pipelines" onClick={() => navigate("/plugins/campaign-pipelines")} primary />
          <ActionButton label="AI Workflows" onClick={() => navigate("/plugins/ai-workflows")} />
          <ActionButton label="Developer Examples" onClick={() => navigate("/developer-docs/examples")} />
          <ActionButton label="Logs" onClick={() => navigate("/logs")} />
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Interactive Onboarding Checklist</h2>
        <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
          Track your setup progress. This checklist is saved in your browser for this environment.
        </p>
        <div className="mt-3 rounded-lg border border-surface-200 bg-white/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink-900 dark:text-white">
              Progress: {completion.done}/{completion.total} ({completion.percent}%)
            </p>
            <div className="flex flex-wrap gap-2">
              <ActionButton label="Mark All Complete" onClick={markAllChecklistItems} />
              <ActionButton label="Reset" onClick={resetChecklistItems} />
              {nextPending ? (
                <ActionButton
                  label={`Open Next: ${nextPending.label}`}
                  onClick={() => navigate(nextPending.route)}
                  primary
                />
              ) : null}
            </div>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-200 dark:bg-slate-800">
            <div
              className="h-full bg-brand-500 transition-all"
              style={{ width: `${completion.percent}%` }}
            />
          </div>
          <div className="mt-3 space-y-2">
            {onboardingChecklistItems.map((item) => (
              <label
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-md border border-surface-200 bg-white/80 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900/60"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(checklistState[item.id])}
                    onChange={() => toggleChecklistItem(item.id)}
                  />
                  <span className="text-ink-700 dark:text-slate-200">{item.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="rounded-md border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Open
                </button>
              </label>
            ))}
          </div>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Core App Map (What Each Part Does)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {coreSurfaces.map((surface) => (
            <InfoBlock key={surface.name} title={`${surface.name} (${surface.route})`}>
              <p>{surface.whatItDoes}</p>
              <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">When to use: {surface.whenToUse}</p>
            </InfoBlock>
          ))}
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">How Workflow, Pipeline, and Plugins Relate</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Simple Relationship Model">
            <StepList
              steps={[
                "Plugin provides capability (campaign-pipelines, notifications, approvals, policy, etc.).",
                "Profile stores settings/rules for runtime behavior.",
                "Workflow is a runnable campaign workflow instance bound to a profile.",
                "Execution run is one run record generated when a workflow is triggered.",
                "Pipeline page executes domain stages (A-F) using those profile + integration settings.",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Decision Rule">
            <BulletList
              items={[
                "Need to run existing campaign flow? Use UI only.",
                "Need to create workflow instance? Use /workflows UI.",
                "Need to change stage/business engine fundamentally? Build/update plugin code.",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">No-Code Setup (Step-by-Step)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="A. One-time setup">
            <StepList
              steps={[
                "Run npm run bootstrap.",
                "Run npm run dev:all.",
                "Open http://localhost:4173 and login as admin.",
                "Go to /system/plugins.",
                "Ensure campaign-pipelines, integration-hub, and ai-workflow-orchestrator are active.",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="B. Access check (if buttons are disabled)">
            <BulletList
              items={[
                "Confirm campaign:list, campaign:create, campaign:update.",
                "Confirm aiworkflows:list and aiworkflows:create.",
                "If missing, use admin RBAC pages to grant required permissions.",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Create Your First Workflow (UI Click Path)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Exact clicks in /workflows">
            <StepList
              steps={[
                "Open /workflows.",
                "Click header button: Create Campaign Workflow.",
                "In Campaign Workflow Builder, select profile (ARC Default).",
                "Enter workflow name.",
                "Click Create Workflow.",
                "In Selected Workflow dropdown, confirm your new campaign workflow is selected.",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Then configure and run">
            <StepList
              steps={[
                "Open Workflow Integrations section.",
                "Set at least notification or webhook integration.",
                "Click Save Integrations.",
                "Open Workflow Execution section.",
                "Choose trigger type and payload.",
                "Click Run Workflow and verify timeline/events.",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Run Full Campaign Pipeline A-F (UI Click Path)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Pipeline stage sequence">
            <StepList
              steps={[
                "Open /plugins/campaign-pipelines.",
                "Run Validate Brief (Stage A).",
                "Run Evaluate Signals and Generate Concept (Stage B).",
                "Run Dispatch Production and Execute Production (Stage C).",
                "Run Create QA Review and submit QA decision (Stage D).",
                "Run Publish Distribution (Stage E).",
                "Check Dashboard Summary and Health (Stage F).",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Recommended plugin stack">
            <BulletList
              items={[
                "campaign-pipelines: stage orchestration",
                "integration-hub: connector checks",
                "notifications + webhooks: operational updates",
                "approval-workflows + policy-engine: governed approvals and policy checks",
                "queue-ops + cronjobs: retries and scheduling",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">API E2E Option (Optional)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CodePanel
            title="Sample pipeline run"
            code={`curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af/bootstrap" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json"

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af/run" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"triggerType":"manual"}'`}
          />
          <CodePanel
            title="Workflow create + execute"
            code={`curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"profileId":"arc_default","name":"My First Workflow","status":"active"}'

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows/<workflowId>/executions" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"triggerType":"manual","payload":{"source":"developer-docs"}}'`}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Most Common Confusions</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Why do I only see Run Workflow?">
            <BulletList
              items={[
                "You are likely looking at a core workflow context.",
                "Use Create Campaign Workflow button to move into campaign builder context.",
                "Ensure campaign:create permission exists.",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Do I need coding to run workflows/pipelines?">
            <BulletList
              items={[
                "No, for existing workflow/pipeline capabilities in UI.",
                "Yes, only when creating a brand new pipeline type/plugin.",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <p className="text-sm text-ink-600 dark:text-slate-300">
          Full CLI/bootstrap details are in <code>docs/quick-start.md</code>. Plugin contracts and route catalog are in{" "}
          <code>docs/plugins.md</code>.
        </p>
      </SurfaceCard>
    </div>
  );
};
