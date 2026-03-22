import { useCallback, useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

interface RetentionPolicy {
  id: string;
  dataset: "app_logs" | "log_export_events";
  retentionDays: number;
  updatedAt: string;
}

interface RetentionJob {
  id: string;
  mode: "dry-run" | "run";
  appLogsRemoved: number;
  exportEventsRemoved: number;
  status: string;
  createdAt: string;
}

export const RetentionPage = () => {
  const { data: canList } = useCan({ resource: "retention", action: "list" });
  const { data: canUpdate } = useCan({ resource: "retention", action: "update" });
  const { data: canRun } = useCan({ resource: "retention", action: "run" });
  const [policies, setPolicies] = useState<RetentionPolicy[]>([]);
  const [jobs, setJobs] = useState<RetentionJob[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  const load = useCallback(async () => {
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/retention/policies`);
    if (!response.ok) {
      setError(`Failed to load policies (${response.status})`);
      return;
    }
    const payload = (await response.json()) as { data?: RetentionPolicy[] };
    setPolicies(Array.isArray(payload.data) ? payload.data : []);

    const jobsResponse = await apiFetch(`${API_URL}/plugin/retention/jobs?limit=10`);
    if (jobsResponse.ok) {
      const jobsPayload = (await jobsResponse.json()) as { data?: RetentionJob[] };
      setJobs(Array.isArray(jobsPayload.data) ? jobsPayload.data : []);
    } else {
      setJobs([]);
    }
  }, []);

  useEffect(() => {
    if (canList?.can) {
      void load();
    }
  }, [canList?.can, load]);

  const updatePolicy = async (dataset: RetentionPolicy["dataset"], retentionDays: number) => {
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/retention/policies/${encodeURIComponent(dataset)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ retentionDays }),
    });
    if (!response.ok) {
      setError(`Failed to update policy (${response.status})`);
      return;
    }
    await load();
  };

  const run = async (mode: "dry-run" | "run") => {
    setError("");
    setResult("");
    const response = await apiFetch(
      `${API_URL}/plugin/retention/purge/${mode === "dry-run" ? "dry-run" : "run"}`,
      { method: "POST" },
    );
    if (!response.ok) {
      setError(`Failed to execute ${mode} (${response.status})`);
      return;
    }
    const payload = (await response.json()) as {
      data?: { appLogsRemoved: number; exportEventsRemoved: number };
    };
    const data = payload.data;
    if (data) {
      setResult(
        `${mode === "dry-run" ? "Dry-run" : "Run"}: app_logs=${data.appLogsRemoved}, export_events=${data.exportEventsRemoved}`,
      );
    }
    await load();
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Retention Lifecycle"
        subtitle="Manage retention policies and execute dry-run/manual purge."
      />

      {!canList?.can ? (
        <SurfaceCard className="p-6">
          <p className="text-sm text-red-600">Missing permission: retention:list</p>
        </SurfaceCard>
      ) : null}

      {canList?.can ? (
        <SurfaceCard className="p-6">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-2 py-2">Dataset</th>
                  <th className="px-2 py-2">Retention Days</th>
                  <th className="px-2 py-2">Updated</th>
                </tr>
              </thead>
              <tbody>
                {policies.map((policy) => (
                  <tr key={policy.id} className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-2 py-2">{policy.dataset}</td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={1}
                        value={policy.retentionDays}
                        disabled={!canUpdate?.can}
                        onChange={(event) =>
                          void updatePolicy(policy.dataset, Number(event.target.value) || policy.retentionDays)
                        }
                        className="w-28 rounded-xl border border-surface-200 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </td>
                    <td className="px-2 py-2">{policy.updatedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => void run("dry-run")}
              disabled={!canRun?.can}
              className="rounded-xl border border-surface-300 px-4 py-2 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60"
            >
              Dry Run
            </button>
            <button
              type="button"
              onClick={() => void run("run")}
              disabled={!canRun?.can}
              className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              Run Purge
            </button>
            {result ? <p className="text-sm text-brand-700">{result}</p> : null}
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
          </div>
        </SurfaceCard>
      ) : null}

      {canList?.can ? (
        <SurfaceCard className="p-6">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Recent Purge Jobs
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-2 py-2">Mode</th>
                  <th className="px-2 py-2">app_logs removed</th>
                  <th className="px-2 py-2">export_events removed</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">Created</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-2 py-2">{job.mode}</td>
                    <td className="px-2 py-2">{job.appLogsRemoved}</td>
                    <td className="px-2 py-2">{job.exportEventsRemoved}</td>
                    <td className="px-2 py-2">{job.status}</td>
                    <td className="px-2 py-2">{job.createdAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      ) : null}
    </div>
  );
};
