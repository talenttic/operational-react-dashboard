import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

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

const CodePanel = ({ title, code }: { title: string; code: string }) => (
  <div className="rounded-xl border border-surface-200 bg-slate-950 p-3 dark:border-slate-700">
    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">{title}</p>
    <pre className="overflow-x-auto text-xs text-slate-100">
      <code>{code}</code>
    </pre>
  </div>
);

export const DeveloperExamplesPage = () => {
  const navigate = useNavigate();

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Developer Examples"
        subtitle="Detailed, copy-ready workflow and campaign pipeline examples with plugin and integration composition."
        badges={["Developer", "Examples", "Integration Map"]}
      />

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Quick Navigation</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton label="Developer Docs" onClick={() => navigate("/developer-docs")} />
          <ActionButton label="Workflows UI" onClick={() => navigate("/workflows")} primary />
          <ActionButton label="Campaign Pipelines UI" onClick={() => navigate("/plugins/campaign-pipelines")} primary />
          <ActionButton label="System Plugins" onClick={() => navigate("/system/plugins")} />
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Example 1: Campaign Launch Pipeline (A-F)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Business goal">
            <BulletList
              items={[
                "Ingest campaign brief from Trello",
                "Generate/approve concept",
                "Produce multi-format assets",
                "QA and publish to Canto",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Plugins used">
            <BulletList
              items={[
                "campaign-pipelines (stage orchestration)",
                "integration-hub (connector checks)",
                "approval-workflows (human approvals)",
                "policy-engine (allow/deny/require approval)",
                "notifications + webhooks (status updates)",
                "queue-ops + cronjobs (retries/scheduling)",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Workflow integration config (template)">
            <CodePanel
              title="Integrations JSON"
              code={`{
  "webhook": { "provider": "trello", "path": "/hooks/trello", "enabled": true },
  "notifications": { "channel": "trello_comment", "enabled": true },
  "cron": { "expression": "*/10 * * * *", "enabled": true },
  "approval": { "required": true, "workflowId": "approval_workflow_marketing_v1" },
  "rules": { "policyId": "policy_campaign_dispatch_v1", "enabled": true }
}`}
            />
          </InfoBlock>
          <InfoBlock title="Stage flow with outputs">
            <BulletList
              items={[
                "A Brief Validation -> validated/incomplete",
                "B Concept Creation -> draft/approved/escalated",
                "C Production -> queued/running/succeeded/failed",
                "D QA/Approval -> approved/rework/escalated",
                "E Distribution -> published asset bundle",
                "F Monitoring -> health metrics and run summaries",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">Example 2: Incident-to-Change Workflow</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Business goal">
            <BulletList
              items={[
                "Detect and triage incident",
                "Run approval and risk policy checks",
                "Execute controlled production change",
                "Notify stakeholders and keep evidence trail",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Plugins used">
            <BulletList
              items={[
                "incident-management",
                "approval-workflows",
                "policy-engine",
                "change-management",
                "notifications",
                "compliance-center",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Suggested workflow dependencies">
            <CodePanel
              title="Dependencies array"
              code={`[
  "incident-management",
  "approval-workflows",
  "policy-engine",
  "change-management",
  "notifications",
  "compliance"
]`}
            />
          </InfoBlock>
          <InfoBlock title="Execution checkpoints">
            <BulletList
              items={[
                "policy.evaluated before dispatch",
                "approval.required for high-risk change",
                "workflow.action.dispatched for execution",
                "workflow.run.completed/failed for terminal status",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">UI Runbook (No Coding)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Create + run campaign workflow">
            <BulletList
              items={[
                "Go to /workflows -> Create Campaign Workflow",
                "Create workflow instance under target profile",
                "Set integration JSON/cards and save",
                "Run execution and check timeline",
              ]}
            />
          </InfoBlock>
          <InfoBlock title="Run full campaign pipeline">
            <BulletList
              items={[
                "Go to /plugins/campaign-pipelines",
                "Run Stage A through F actions in order",
                "Inspect run history, health, and dashboard summary",
                "Use /logs for troubleshooting and verification",
              ]}
            />
          </InfoBlock>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h2 className="text-xl font-bold text-ink-900 dark:text-white">API Runbook (Optional)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CodePanel
            title="Create workflow + save integrations"
            code={`curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"profileId":"arc_default","name":"Example Campaign Launch","status":"active"}'

curl -X PUT "http://localhost:3001/plugin/campaign-pipelines/workflows/<workflowId>/integrations" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"notifications":{"channel":"trello_comment","enabled":true}}'`}
          />
          <CodePanel
            title="Execute workflow"
            code={`curl -X POST "http://localhost:3001/plugin/campaign-pipelines/workflows/<workflowId>/executions" \\
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \\
  -d '{"triggerType":"manual","payload":{"campaignId":"cmp_demo_001"}}'`}
          />
        </div>
      </SurfaceCard>
    </div>
  );
};

