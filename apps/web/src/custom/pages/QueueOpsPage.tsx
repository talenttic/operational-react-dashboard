import { useCan } from "@refinedev/core";
import { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { WorkflowTimelinePanel, type WorkflowTimelineEventBase } from "../../components/WorkflowTimelinePanel";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
import { useWorkflowTimeline } from "../../workflows/useWorkflowTimeline";

type QueueState = "queued" | "running" | "failed" | "completed" | "cancelled";

type QueueHealth = {
  queueName: string;
  paused: boolean;
  totals: Record<QueueState, number>;
  oldestQueuedAt: string | null;
};

type QueueJob = {
  id: string;
  queueName: string;
  workflowId: string;
  stepName: string;
  state: QueueState;
  lifecycleState: "queued" | "running" | "retrying" | "failed" | "dead_letter" | "completed" | "cancelled";
  attempts: number;
  maxAttempts: number;
  error: string | null;
  payload: string | null;
  createdAt: string;
  updatedAt: string;
  nextRunAt: string | null;
};

type QueueJobEvent = WorkflowTimelineEventBase & {
  id: string;
  runId: string;
  correlationId: string;
  eventType: string;
  stepId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
};

type QueueMeta = {
  provider: string;
  redisConfigured: boolean;
  queueNames: string[];
};

const queueStateOptions: QueueState[] = ["queued", "running", "failed", "completed", "cancelled"];

export const QueueOpsPage = () => {
  const { data: canPauseQueues } = useCan({ resource: "queues", action: "pause" });
  const { data: canRetryQueues } = useCan({ resource: "queues", action: "retry" });
  const [meta, setMeta] = useState<QueueMeta | null>(null);
  const [health, setHealth] = useState<QueueHealth[]>([]);
  const [jobs, setJobs] = useState<QueueJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [jobFilterState, setJobFilterState] = useState<"" | QueueState>("");
  const [jobFilterQueue, setJobFilterQueue] = useState("");
  const [newJobQueue, setNewJobQueue] = useState("trello_ingest");
  const [newJobWorkflowId, setNewJobWorkflowId] = useState("wf-ui-demo");
  const [newJobStepName, setNewJobStepName] = useState("ingest_card");
  const [newJobState, setNewJobState] = useState<QueueState>("queued");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [error, setError] = useState("");
  const [jobsPage, setJobsPage] = useState(1);
  const jobsPageSize = 20;
  const selectedJobEventsEndpoint = selectedJobId
    ? `${API_URL}/plugin/queue-ops/jobs/${encodeURIComponent(selectedJobId)}/events?limit=100`
    : null;
  const {
    events: selectedJobEvents,
    loading: eventsLoading,
    refresh: refreshSelectedJobEvents,
  } = useWorkflowTimeline<QueueJobEvent>({
    endpoint: selectedJobEventsEndpoint,
    onError: (message) => setError(message),
  });

  const queueNames = useMemo(
    () => Array.from(new Set(health.map((item) => item.queueName))).sort(),
    [health],
  );

  const loadHealth = async () => {
    const response = await apiFetch(`${API_URL}/plugin/queue-ops/health`);
    if (!response.ok) {
      throw new Error(`Failed to load queue health (${response.status})`);
    }
    const json = (await response.json()) as { data?: QueueHealth[] };
    setHealth(json.data ?? []);
  };

  const loadMeta = async () => {
    const response = await apiFetch(`${API_URL}/plugin/queue-ops/meta`);
    if (!response.ok) {
      throw new Error(`Failed to load queue meta (${response.status})`);
    }
    const json = (await response.json()) as { data?: QueueMeta };
    setMeta(json.data ?? null);
  };

  const loadJobs = async () => {
    const params = new URLSearchParams();
    if (jobFilterQueue) {
      params.set("queueName", jobFilterQueue);
    }
    if (jobFilterState) {
      params.set("state", jobFilterState);
    }
    params.set("limit", "100");
    const response = await apiFetch(`${API_URL}/plugin/queue-ops/jobs?${params.toString()}`);
    if (!response.ok) {
      throw new Error(`Failed to load queue jobs (${response.status})`);
    }
    const json = (await response.json()) as { data?: QueueJob[] };
    setJobs(json.data ?? []);
  };

  const refreshAll = async () => {
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadMeta(), loadHealth(), loadJobs()]);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to load queue operations data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshAll();
  }, []);

  useEffect(() => {
    void loadJobs().catch((loadError) => {
      setError(loadError instanceof Error ? loadError.message : "Failed to load jobs");
    });
  }, [jobFilterQueue, jobFilterState]);

  useEffect(() => {
    setJobsPage(1);
  }, [jobFilterQueue, jobFilterState]);

  const jobsTotalPages = Math.max(1, Math.ceil(jobs.length / jobsPageSize));
  const safeJobsPage = Math.min(Math.max(jobsPage, 1), jobsTotalPages);
  const jobsStart = (safeJobsPage - 1) * jobsPageSize;
  const pagedJobs = jobs.slice(jobsStart, jobsStart + jobsPageSize);

  useEffect(() => {
    if (jobsPage !== safeJobsPage) {
      setJobsPage(safeJobsPage);
    }
  }, [jobsPage, safeJobsPage]);

  const toggleQueuePause = async (queueName: string, paused: boolean) => {
    const endpoint = paused ? "resume" : "pause";
    const response = await apiFetch(`${API_URL}/plugin/queue-ops/queues/${encodeURIComponent(queueName)}/${endpoint}`, {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error(`Failed to ${endpoint} queue (${response.status})`);
    }
    await refreshAll();
  };

  const retryJob = async (id: string) => {
    const response = await apiFetch(`${API_URL}/plugin/queue-ops/jobs/${encodeURIComponent(id)}/retry`, {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error(`Failed to retry job (${response.status})`);
    }
    if (selectedJobId === id) {
      await refreshSelectedJobEvents();
    }
    await refreshAll();
  };

  const createDemoJob = async () => {
    if (!newJobQueue || !newJobWorkflowId || !newJobStepName) {
      setError("Queue, workflow id, and step name are required.");
      return;
    }

    const response = await apiFetch(`${API_URL}/plugin/queue-ops/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        queueName: newJobQueue,
        workflowId: newJobWorkflowId,
        stepName: newJobStepName,
        state: newJobState,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to enqueue demo job (${response.status})`);
    }
    await refreshAll();
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Queue / Workflow Ops"
        subtitle="Queue health, backlog visibility, pause/resume controls, and failed-job retry actions."
      />

      {error ? (
        <SurfaceCard>
          <p className="text-sm text-rose-500">{error}</p>
        </SurfaceCard>
      ) : null}

      <SurfaceCard>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-600 dark:text-slate-300">
            Manage queue execution controls while orchestrator and worker services process workflow steps.
          </p>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loading}
            className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        <div className="mt-3 text-sm text-ink-600 dark:text-slate-300">
          <p>
            Provider: <strong>{meta?.provider ?? "unknown"}</strong>
            {meta ? ` · Redis configured: ${meta.redisConfigured ? "yes" : "no"}` : ""}
          </p>
          <p>Open this page at <code>/plugins/queue-ops</code>.</p>
        </div>
      </SurfaceCard>

      <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Enqueue Demo Job</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm text-ink-700 dark:text-slate-200">
            Queue
            <select
              value={newJobQueue}
              onChange={(event) => setNewJobQueue(event.target.value)}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {(meta?.queueNames ?? queueNames).map((queueName) => (
                <option key={queueName} value={queueName}>
                  {queueName}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-700 dark:text-slate-200">
            Workflow ID
            <input
              value={newJobWorkflowId}
              onChange={(event) => setNewJobWorkflowId(event.target.value)}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm text-ink-700 dark:text-slate-200">
            Step Name
            <input
              value={newJobStepName}
              onChange={(event) => setNewJobStepName(event.target.value)}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm text-ink-700 dark:text-slate-200">
            Initial State
            <select
              value={newJobState}
              onChange={(event) => setNewJobState(event.target.value as QueueState)}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {queueStateOptions.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() => void createDemoJob().catch((createError) => {
              setError(createError instanceof Error ? createError.message : "Failed to enqueue job");
            })}
            disabled={!canRetryQueues?.can}
            className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Enqueue
          </button>
          {!canRetryQueues?.can ? (
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              You need <code>queues:retry</code> permission to enqueue demo jobs.
            </p>
          ) : null}
        </div>
      </SurfaceCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {health.map((item) => (
          <SurfaceCard key={item.queueName}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-ink-900 dark:text-white">{item.queueName}</h3>
                <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                  {item.paused ? "Paused" : "Running"} · oldest queued: {item.oldestQueuedAt ?? "n/a"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void toggleQueuePause(item.queueName, item.paused)}
                disabled={!canPauseQueues?.can}
                className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {item.paused ? "Resume" : "Pause"}
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <p>Queued: {item.totals.queued}</p>
              <p>Running: {item.totals.running}</p>
              <p>Failed: {item.totals.failed}</p>
              <p>Completed: {item.totals.completed}</p>
            </div>
          </SurfaceCard>
        ))}
      </div>

      <SurfaceCard>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm text-ink-700 dark:text-slate-200">
            Queue
            <select
              value={jobFilterQueue}
              onChange={(event) => setJobFilterQueue(event.target.value)}
              className="ml-2 rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">All</option>
              {queueNames.map((queueName) => (
                <option key={queueName} value={queueName}>
                  {queueName}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm text-ink-700 dark:text-slate-200">
            State
            <select
              value={jobFilterState}
              onChange={(event) => setJobFilterState(event.target.value as "" | QueueState)}
              className="ml-2 rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">All</option>
              {queueStateOptions.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 overflow-x-auto">
          <TablePagination
            className="mb-3 gap-2 text-xs text-ink-500 dark:text-slate-400"
            totalItems={jobs.length}
            page={safeJobsPage}
            pageSize={jobsPageSize}
            onPageChange={setJobsPage}
          />
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ink-200 dark:border-slate-700">
                <th className="py-2">Queue</th>
                <th className="py-2">Workflow</th>
                <th className="py-2">Step</th>
                <th className="py-2">State</th>
                <th className="py-2">Lifecycle</th>
                <th className="py-2">Attempts</th>
                <th className="py-2">Updated</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedJobs.map((job) => (
                <tr key={job.id} className="border-b border-ink-100 dark:border-slate-800">
                  <td className="py-2">{job.queueName}</td>
                  <td className="py-2">{job.workflowId}</td>
                  <td className="py-2">{job.stepName}</td>
                  <td className="py-2">{job.state}</td>
                  <td className="py-2">
                    <span
                      className={
                        job.lifecycleState === "dead_letter"
                          ? "rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                          : job.lifecycleState === "retrying"
                            ? "rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                            : "rounded-full border border-ink-200 bg-ink-50 px-2 py-0.5 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      }
                      data-testid="queue-job-lifecycle"
                    >
                      {job.lifecycleState}
                    </span>
                  </td>
                  <td className="py-2">
                    {job.attempts}/{job.maxAttempts}
                    {job.lifecycleState === "dead_letter" ? (
                      <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-300">retry limit reached</p>
                    ) : null}
                  </td>
                  <td className="py-2">{job.updatedAt}</td>
                  <td className="py-2">
                    {job.state === "failed" ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void retryJob(job.id)}
                          disabled={!canRetryQueues?.can}
                          className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Retry
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedJobId(job.id)}
                          className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          data-testid="queue-job-events-open"
                        >
                          Events
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(job.id)}
                        className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        data-testid="queue-job-events-open"
                      >
                        Events
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {selectedJobId ? (
        <SurfaceCard data-testid="queue-job-events-panel">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">Queue Job Events</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedJobId("");
                }}
                className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-ink-600 dark:text-slate-300">job: {selectedJobId}</p>
          <WorkflowTimelinePanel
            title="Queue Job Events"
            events={selectedJobEvents}
            loading={eventsLoading}
            onRefresh={refreshSelectedJobEvents}
            testId="queue-job-events-timeline"
            refreshTestId="queue-job-events-refresh"
            emptyText="No queue job events recorded yet."
          />
        </SurfaceCard>
      ) : null}
    </div>
  );
};
