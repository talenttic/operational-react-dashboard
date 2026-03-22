import { useMemo, useState } from "react";
import { buildWorkflowProvider } from "../workflows/workflowProvider";
import { useLogStore } from "../logging/LogStore";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

interface WorkflowRun {
  runId: string;
  workflowId: string;
  startedAt: string;
}

export const WorkflowPage = () => {
  const { pushLog } = useLogStore();
  const workflowProvider = useMemo(() => buildWorkflowProvider(pushLog), [pushLog]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState("");

  const runWorkflow = async () => {
    setIsRunning(true);
    setError("");

    try {
      const result = await workflowProvider.execute({
        workflowId: "summarize-contract",
        input: { prompt: "Summarize this document" },
      });

      setRuns((prev) => [
        {
          runId: result.runId,
          workflowId: "summarize-contract",
          startedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch {
      setError("Failed to execute workflow.");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Workflow Runs"
        subtitle="Minimal operations view for manually executing and tracking workflow runs."
        right={
          <button
            type="button"
            onClick={runWorkflow}
            disabled={isRunning}
            className="rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-60"
          >
            {isRunning ? "Running..." : "Run Workflow"}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Default Workflow</h3>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">`summarize-contract`</p>
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Total Runs</h3>
          <p className="mt-2 text-3xl font-bold text-ink-900 dark:text-white">{runs.length}</p>
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h3 className="text-lg font-semibold text-ink-900 dark:text-white">Last Run</h3>
          <p className="mt-2 break-all text-sm text-ink-700 dark:text-slate-200">
            {runs[0]?.runId ?? "No runs yet"}
          </p>
        </SurfaceCard>
      </div>

      <SurfaceCard className="p-6">
        <h2 className="text-2xl font-bold text-ink-900 dark:text-white">Recent Runs</h2>
        {error ? <p className="mt-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p> : null}
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
            <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Workflow</th>
                <th className="px-3 py-2">Run ID</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 ? (
                <tr className="border-t border-surface-200 dark:border-slate-800">
                  <td className="px-3 py-4 text-ink-500 dark:text-slate-400" colSpan={3}>
                    No workflow runs yet. Use the "Run Workflow" button to start.
                  </td>
                </tr>
              ) : (
                runs.slice(0, 12).map((run) => (
                  <tr key={run.runId} className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-3 py-3">{new Date(run.startedAt).toLocaleString()}</td>
                    <td className="px-3 py-3">{run.workflowId}</td>
                    <td className="px-3 py-3 break-all">{run.runId}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
};
