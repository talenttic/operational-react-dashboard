import { useEffect, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";

type CronJob = {
  id: string;
  name: string;
  targetPath: string;
  scheduleType: "cron" | "interval";
  cronExpression: string | null;
  intervalMinutes: number | null;
  timezone: string;
  enabled: boolean;
  concurrencyPolicy: "forbid_overlap" | "allow_overlap";
  retryLimit: number;
  timeoutSeconds: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
};

type CronRun = {
  id: string;
  jobId: string;
  status: "running" | "succeeded" | "failed" | "dead_letter";
  idempotencyKey: string;
  startedAt: string;
  finishedAt: string | null;
  attempts: number;
  maxAttempts: number;
  error: string | null;
};

type CronjobsPageProps = {
  initialTab?: "jobs" | "runs";
};

const CronjobsContent = ({ initialTab = "jobs" }: CronjobsPageProps) => {
  const [jobs, setJobs] = useState<CronJob[]>([]);
  const [runs, setRuns] = useState<CronRun[]>([]);
  const [jobsPage, setJobsPage] = useState(1);
  const [runsPage, setRunsPage] = useState(1);
  const [activeTab, setActiveTab] = useState<"jobs" | "runs">(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("Daily integration health");
  const [targetPath, setTargetPath] = useState("/plugin/integrations/connectors");
  const [scheduleType, setScheduleType] = useState<"cron" | "interval">("cron");
  const [cronExpression, setCronExpression] = useState("*/15 * * * *");
  const [intervalMinutes, setIntervalMinutes] = useState("30");
  const [timezone, setTimezone] = useState("UTC");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [jobsResponse, runsResponse] = await Promise.all([
        apiFetch(`${API_URL}/plugin/cronjobs/jobs`),
        apiFetch(`${API_URL}/plugin/cronjobs/runs`),
      ]);
      if (!jobsResponse.ok) {
        throw new Error(`Failed to load cron jobs (${jobsResponse.status})`);
      }
      if (!runsResponse.ok) {
        throw new Error(`Failed to load cron runs (${runsResponse.status})`);
      }
      const jobsJson = (await jobsResponse.json()) as { data?: CronJob[] };
      const runsJson = (await runsResponse.json()) as { data?: CronRun[] };
      setJobs(jobsJson.data ?? []);
      setRuns(runsJson.data ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load cronjobs data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const jobsPageSize = 10;
  const runsPageSize = 15;

  const jobsTotalPages = Math.max(1, Math.ceil(jobs.length / jobsPageSize));
  const safeJobsPage = Math.min(jobsPage, jobsTotalPages);
  const jobsStart = (safeJobsPage - 1) * jobsPageSize;
  const pagedJobs = jobs.slice(jobsStart, jobsStart + jobsPageSize);

  const runsTotalPages = Math.max(1, Math.ceil(runs.length / runsPageSize));
  const safeRunsPage = Math.min(runsPage, runsTotalPages);
  const runsStart = (safeRunsPage - 1) * runsPageSize;
  const pagedRuns = runs.slice(runsStart, runsStart + runsPageSize);

  useEffect(() => {
    if (jobsPage !== safeJobsPage) {
      setJobsPage(safeJobsPage);
    }
  }, [jobsPage, safeJobsPage]);

  useEffect(() => {
    if (runsPage !== safeRunsPage) {
      setRunsPage(safeRunsPage);
    }
  }, [runsPage, safeRunsPage]);

  const createJob = async () => {
    const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        targetPath,
        scheduleType,
        cronExpression: scheduleType === "cron" ? cronExpression : undefined,
        intervalMinutes: scheduleType === "interval" ? Number(intervalMinutes) : undefined,
        timezone,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to create cron job (${response.status})`);
    }
    await loadData();
  };

  const runJob = async (jobId: string) => {
    const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs/${encodeURIComponent(jobId)}/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fireWindow: new Date().toISOString().slice(0, 16) }),
    });
    if (!response.ok) {
      throw new Error(`Failed to run job (${response.status})`);
    }
    await loadData();
  };

  const toggleJob = async (job: CronJob) => {
    const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs/${encodeURIComponent(job.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        enabled: !job.enabled,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to update cron job (${response.status})`);
    }
    await loadData();
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Cronjob Orchestrator"
        subtitle="Recurring job scheduler with run history, retry/dead-letter tracking, and manual execution."
      />

      {error ? (
        <SurfaceCard>
          <p className="text-sm text-rose-500">{error}</p>
        </SurfaceCard>
      ) : null}

      <SurfaceCard>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-ink-600 dark:text-slate-300">
            <p>
              Routes: <code>/plugins/cronjobs</code> and <code>/plugins/cronjobs/runs</code>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("jobs")}
            className={`rounded-md border px-2 py-1 text-xs font-medium ${
              activeTab === "jobs"
                ? "border-ink-700 bg-ink-700 text-white"
                : "border-ink-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"
            }`}
          >
            Jobs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("runs")}
            className={`rounded-md border px-2 py-1 text-xs font-medium ${
              activeTab === "runs"
                ? "border-ink-700 bg-ink-700 text-white"
                : "border-ink-200 text-ink-700 dark:border-slate-700 dark:text-slate-200"
            }`}
          >
            Runs
          </button>
        </div>
      </SurfaceCard>

      {activeTab === "jobs" ? (
        <>
          <SurfaceCard>
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">Create Cron Job</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Name"
                className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                value={targetPath}
                onChange={(event) => setTargetPath(event.target.value)}
                placeholder="/plugin/..."
                className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={scheduleType}
                onChange={(event) => setScheduleType(event.target.value as "cron" | "interval")}
                className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="cron">cron</option>
                <option value="interval">interval</option>
              </select>
              <input
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                placeholder="UTC"
                className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              {scheduleType === "cron" ? (
                <input
                  value={cronExpression}
                  onChange={(event) => setCronExpression(event.target.value)}
                  placeholder="*/15 * * * *"
                  className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 md:col-span-2"
                />
              ) : (
                <input
                  value={intervalMinutes}
                  onChange={(event) => setIntervalMinutes(event.target.value)}
                  placeholder="Interval minutes"
                  className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 md:col-span-2"
                />
              )}
            </div>
            <div className="mt-3">
              <button
                type="button"
                onClick={() =>
                  void createJob().catch((createError) => {
                    setError(createError instanceof Error ? createError.message : "Failed to create job");
                  })
                }
                className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Create Job
              </button>
            </div>
          </SurfaceCard>

          <SurfaceCard>
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">Jobs</h3>
            <TablePagination
              className="mt-3 text-xs text-ink-500 dark:text-slate-400"
              totalItems={jobs.length}
              page={safeJobsPage}
              pageSize={jobsPageSize}
              onPageChange={setJobsPage}
            />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[1020px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                  <tr>
                    <th className="px-2 py-2">Name</th>
                    <th className="px-2 py-2">Schedule</th>
                    <th className="px-2 py-2">Enabled</th>
                    <th className="px-2 py-2">Next</th>
                    <th className="px-2 py-2">Last</th>
                    <th className="px-2 py-2">Retries</th>
                    <th className="px-2 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedJobs.map((job) => (
                    <tr key={job.id} className="border-t border-ink-100 dark:border-slate-800">
                      <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{job.name}</td>
                      <td className="px-2 py-2 text-ink-700 dark:text-slate-200">
                        {job.scheduleType === "cron" ? job.cronExpression : `every ${job.intervalMinutes}m`}
                      </td>
                      <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{job.enabled ? "yes" : "no"}</td>
                      <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{job.nextRunAt ?? "n/a"}</td>
                      <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{job.lastRunAt ?? "n/a"}</td>
                      <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{job.retryLimit}</td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void runJob(job.id).catch((runError) => {
                                setError(runError instanceof Error ? runError.message : "Failed to run job");
                              })
                            }
                            className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Run
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void toggleJob(job).catch((toggleError) => {
                                setError(toggleError instanceof Error ? toggleError.message : "Failed to update job");
                              })
                            }
                            className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {job.enabled ? "Disable" : "Enable"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        </>
      ) : (
        <SurfaceCard>
          <h3 className="text-base font-semibold text-ink-900 dark:text-white">Run History</h3>
          <TablePagination
            className="mt-3 text-xs text-ink-500 dark:text-slate-400"
            totalItems={runs.length}
            page={safeRunsPage}
            pageSize={runsPageSize}
            onPageChange={setRunsPage}
          />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-2 py-2">Run ID</th>
                  <th className="px-2 py-2">Job</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">Attempts</th>
                  <th className="px-2 py-2">Idempotency</th>
                  <th className="px-2 py-2">Error</th>
                </tr>
              </thead>
              <tbody>
                {pagedRuns.map((run) => (
                  <tr key={run.id} className="border-t border-ink-100 dark:border-slate-800">
                    <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{run.id}</td>
                    <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{run.jobId}</td>
                    <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{run.status}</td>
                    <td className="px-2 py-2 text-ink-700 dark:text-slate-200">
                      {run.attempts}/{run.maxAttempts}
                    </td>
                    <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{run.idempotencyKey}</td>
                    <td className="px-2 py-2 text-ink-700 dark:text-slate-200">{run.error ?? "n/a"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      )}
    </div>
  );
};

export const CronjobsPage = () => <CronjobsContent initialTab="jobs" />;
export const CronjobRunsPage = () => <CronjobsContent initialTab="runs" />;
