import { useCallback, useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";

interface AutomationJob {
  id: string;
  name: string;
  schedule: string;
  enabled: boolean;
  lastRunAt?: string;
  lastStatus: "idle" | "success" | "failed";
}

interface AutomationRunResponse {
  data: {
    runId: string;
  };
}

export const AutomationsPage = () => {
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunningId, setIsRunningId] = useState<string | null>(null);
  const [error, setError] = useState<string>("");
  const [lastRunId, setLastRunId] = useState<string>("");
  const [jobsPage, setJobsPage] = useState(1);
  const jobsPageSize = 12;
  const { data: canRun } = useCan({ resource: "workflows", action: "create" });

  const loadJobs = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await apiFetch(`${API_URL}/plugin/automations/jobs`);

      if (!response.ok) {
        throw new Error(`Failed to load automations (${response.status})`);
      }

      const json = (await response.json()) as { data?: AutomationJob[] };
      setJobs(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automations");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    setJobsPage(1);
  }, [jobs.length]);

  const jobsTotalPages = Math.max(1, Math.ceil(jobs.length / jobsPageSize));
  const safeJobsPage = Math.min(Math.max(jobsPage, 1), jobsTotalPages);
  const jobsStart = (safeJobsPage - 1) * jobsPageSize;
  const pagedJobs = jobs.slice(jobsStart, jobsStart + jobsPageSize);

  const runJob = async (jobId: string) => {
    setIsRunningId(jobId);
    setError("");

    try {
      const response = await apiFetch(`${API_URL}/plugin/automations/jobs/${jobId}/run`, {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(`Failed to run automation (${response.status})`);
      }

      const json = (await response.json()) as AutomationRunResponse;
      setLastRunId(json.data.runId);
      await loadJobs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run automation");
    } finally {
      setIsRunningId(null);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Automations"
        subtitle="Custom module example loaded from apps/web/src/custom and apps/api/src/custom."
      />

      <SurfaceCard className="p-6">
        {isLoading ? <p className="text-sm text-ink-500">Loading automations...</p> : null}
        {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}
        {lastRunId ? <p className="text-sm text-brand-700">Last run id: {lastRunId}</p> : null}

        {!isLoading ? (
          <div className="mt-4 overflow-x-auto">
            <TablePagination
              className="mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
              totalItems={jobs.length}
              page={safeJobsPage}
              pageSize={jobsPageSize}
              onPageChange={setJobsPage}
            />
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Job</th>
                  <th className="px-3 py-2">Schedule</th>
                  <th className="px-3 py-2">Enabled</th>
                  <th className="px-3 py-2">Last status</th>
                  <th className="px-3 py-2">Last run</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedJobs.map((job) => (
                  <tr key={job.id} className="border-t border-surface-200 dark:border-slate-800">
                    <td className="px-3 py-3 font-semibold">{job.name}</td>
                    <td className="px-3 py-3">{job.schedule}</td>
                    <td className="px-3 py-3">{job.enabled ? "yes" : "no"}</td>
                    <td className="px-3 py-3">{job.lastStatus}</td>
                    <td className="px-3 py-3">{job.lastRunAt ?? "-"}</td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        className="rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                        onClick={() => void runJob(job.id)}
                        disabled={!canRun?.can || isRunningId === job.id}
                      >
                        {isRunningId === job.id ? "Running..." : "Run"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </SurfaceCard>
    </div>
  );
};
