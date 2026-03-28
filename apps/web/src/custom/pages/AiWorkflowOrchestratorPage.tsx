import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

type WorkflowRunStatus = "queued" | "running" | "completed" | "failed" | "requires_review";

type WorkflowRun = {
  id: string;
  triggerType: string;
  workflowKey: string;
  status: WorkflowRunStatus;
  correlationId: string;
  decisionJson: string | null;
  createdAt: string;
  updatedAt: string;
};

type WorkflowStep = {
  id: string;
  stepName: string;
  status: string;
  sequenceNo: number;
  detailJson: string | null;
  error: string | null;
};

type WorkflowDecision = {
  id: string;
  decisionType: string;
  result: string;
  confidence: number | null;
  outputJson: string;
};

type WorkflowDispatch = {
  id: string;
  targetSystem: string;
  endpoint: string | null;
  status: string;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  createdAt: string;
  error: string | null;
};

type WorkflowSource = {
  id: string;
  sourceType: string;
  sourceRef: string;
  createdAt: string;
};

type WorkflowDetail = {
  run: WorkflowRun;
  steps: WorkflowStep[];
  decisions: WorkflowDecision[];
  dispatches: WorkflowDispatch[];
  sources: WorkflowSource[];
};

export const AiWorkflowOrchestratorPage = () => {
  const navigate = useNavigate();
  const { id: routeRunId } = useParams<{ id?: string }>();
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [detail, setDetail] = useState<WorkflowDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [workflowKey, setWorkflowKey] = useState("trello_to_design_pipeline");
  const [inputJson, setInputJson] = useState('{"ticketId":"TRELLO-1","task":"generate_layout"}');
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const [trelloBoardId, setTrelloBoardId] = useState("board-demo");
  const [trelloCardId, setTrelloCardId] = useState("card-demo");
  const [trelloInstruction, setTrelloInstruction] = useState("Create ad draft and send to InDesign + Canto");

  const selectedRun = useMemo(() => runs.find((run) => run.id === selectedRunId) ?? null, [runs, selectedRunId]);

  const selectRun = (runId: string, pushRoute: boolean = true) => {
    setSelectedRunId(runId);
    if (pushRoute) {
      navigate(`/plugins/ai-workflows/${encodeURIComponent(runId)}`);
    }
  };

  const loadRuns = async () => {
    const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs?limit=50`);
    if (!response.ok) {
      throw new Error(`Failed to load workflow runs (${response.status})`);
    }
    const json = (await response.json()) as { data?: WorkflowRun[] };
    const nextRuns = json.data ?? [];
    setRuns(nextRuns);
    if (!selectedRunId && !routeRunId && nextRuns.length > 0) {
      setSelectedRunId(nextRuns[0].id);
    }
  };

  const loadDetail = async (runId: string) => {
    if (!runId) {
      setDetail(null);
      return;
    }
    const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(runId)}`);
    if (!response.ok) {
      throw new Error(`Failed to load run detail (${response.status})`);
    }
    const json = (await response.json()) as { data?: WorkflowDetail };
    setDetail(json.data ?? null);
  };

  const refreshAll = async (nextSelectedRunId?: string) => {
    setLoading(true);
    setError("");
    try {
      await loadRuns();
      const targetRunId = nextSelectedRunId ?? selectedRunId;
      if (targetRunId) {
        await loadDetail(targetRunId);
      }
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to load AI workflow data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshAll();
  }, []);

  useEffect(() => {
    if (!routeRunId) {
      return;
    }
    const decoded = decodeURIComponent(routeRunId);
    setSelectedRunId(decoded);
  }, [routeRunId]);

  useEffect(() => {
    if (!selectedRunId) {
      setDetail(null);
      return;
    }

    void loadDetail(selectedRunId).catch((loadError) => {
      setError(loadError instanceof Error ? loadError.message : "Failed to load workflow detail");
    });
  }, [selectedRunId]);

  const createRun = async () => {
    let parsedInput: unknown = {};
    try {
      parsedInput = JSON.parse(inputJson);
    } catch {
      throw new Error("Input JSON must be valid JSON");
    }

    const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workflowKey,
        triggerType: "api",
        input: parsedInput,
        idempotencyKey: idempotencyKey.trim() || undefined,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to create run (${response.status})`);
    }

    const json = (await response.json()) as { data?: WorkflowRun };
    const createdId = json.data?.id ?? "";
    if (createdId) {
      selectRun(createdId);
    }
    await refreshAll(createdId);
  };

  const triggerTrello = async () => {
    const response = await apiFetch(`${API_URL}/plugin/ai-workflows/triggers/trello`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        boardId: trelloBoardId,
        cardId: trelloCardId,
        instruction: trelloInstruction,
        idempotencyKey: idempotencyKey.trim() || undefined,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to trigger Trello workflow (${response.status})`);
    }

    const json = (await response.json()) as { data?: WorkflowRun };
    const createdId = json.data?.id ?? "";
    if (createdId) {
      selectRun(createdId);
    }
    await refreshAll(createdId);
  };

  const replayRun = async () => {
    if (!selectedRunId) {
      return;
    }

    const response = await apiFetch(`${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(selectedRunId)}/replay`, {
      method: "POST",
    });

    if (!response.ok) {
      throw new Error(`Failed to replay run (${response.status})`);
    }

    const json = (await response.json()) as { data?: WorkflowRun };
    const replayedId = json.data?.id ?? "";
    if (replayedId) {
      selectRun(replayedId);
    }
    await refreshAll(replayedId);
  };

  const dispatchRun = async () => {
    if (!selectedRunId) {
      return;
    }

    const response = await apiFetch(
      `${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(selectedRunId)}/dispatch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetSystem: "indesign",
          endpoint: "/jobs/create-design",
          payload: {
            runId: selectedRunId,
            decision: detail?.decisions[0] ?? null,
          },
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Failed to dispatch run (${response.status})`);
    }

    await refreshAll(selectedRunId);
  };

  const retryDispatch = async (dispatchId: string) => {
    const response = await apiFetch(`${API_URL}/plugin/ai-workflows/dispatches/${encodeURIComponent(dispatchId)}/retry`, {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error(`Failed to retry dispatch (${response.status})`);
    }
    await refreshAll(selectedRunId || undefined);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="AI Workflow Orchestrator"
        subtitle="Trigger pipeline runs, inspect deterministic decision flow, replay, and dispatch downstream actions."
      />

      {error ? (
        <SurfaceCard>
          <p className="text-sm text-rose-500">{error}</p>
        </SurfaceCard>
      ) : null}

      <SurfaceCard>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-600 dark:text-slate-300">
            Open this page at <code>/plugins/ai-workflows</code> or <code>/plugins/ai-workflows/:id</code>.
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
      </SurfaceCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SurfaceCard>
          <h3 className="text-base font-semibold text-ink-900 dark:text-white">Create API Run</h3>
          <div className="mt-3 grid grid-cols-1 gap-3">
            <input
              value={workflowKey}
              onChange={(event) => setWorkflowKey(event.target.value)}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              placeholder="Workflow key"
            />
            <textarea
              value={inputJson}
              onChange={(event) => setInputJson(event.target.value)}
              rows={4}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              value={idempotencyKey}
              onChange={(event) => setIdempotencyKey(event.target.value)}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              placeholder="Idempotency key (optional)"
            />
            <button
              type="button"
              onClick={() =>
                void createRun().catch((createError) => {
                  setError(createError instanceof Error ? createError.message : "Failed to create run");
                })
              }
              className="w-fit rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Create Run
            </button>
          </div>
        </SurfaceCard>

        <SurfaceCard>
          <h3 className="text-base font-semibold text-ink-900 dark:text-white">Trigger from Trello</h3>
          <div className="mt-3 grid grid-cols-1 gap-3">
            <input
              value={trelloBoardId}
              onChange={(event) => setTrelloBoardId(event.target.value)}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              placeholder="Board ID"
            />
            <input
              value={trelloCardId}
              onChange={(event) => setTrelloCardId(event.target.value)}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              placeholder="Card ID"
            />
            <input
              value={trelloInstruction}
              onChange={(event) => setTrelloInstruction(event.target.value)}
              className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              placeholder="Instruction"
            />
            <button
              type="button"
              onClick={() =>
                void triggerTrello().catch((triggerError) => {
                  setError(
                    triggerError instanceof Error ? triggerError.message : "Failed to trigger Trello workflow",
                  );
                })
              }
              className="w-fit rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Trigger Trello
            </button>
          </div>
        </SurfaceCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <SurfaceCard>
          <h3 className="text-base font-semibold text-ink-900 dark:text-white">Recent Runs</h3>
          <div className="mt-3 space-y-2">
            {runs.map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => selectRun(run.id)}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                  run.id === selectedRunId
                    ? "border-brand-400 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-900/20 dark:text-brand-100"
                    : "border-ink-200 text-ink-700 hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                <p className="font-semibold">{run.workflowKey}</p>
                <p className="text-xs">{run.id}</p>
                <p className="text-xs">{run.status}</p>
              </button>
            ))}
            {runs.length === 0 ? <p className="text-sm text-ink-600 dark:text-slate-300">No runs yet.</p> : null}
          </div>
        </SurfaceCard>

        <SurfaceCard className="xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">Run Detail</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  void replayRun().catch((replayError) => {
                    setError(replayError instanceof Error ? replayError.message : "Failed to replay run");
                  })
                }
                disabled={!selectedRun}
                className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Replay
              </button>
              <button
                type="button"
                onClick={() =>
                  void dispatchRun().catch((dispatchError) => {
                    setError(dispatchError instanceof Error ? dispatchError.message : "Failed to dispatch run");
                  })
                }
                disabled={!selectedRun}
                className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Dispatch
              </button>
            </div>
          </div>

          {detail ? (
            <div className="mt-3 space-y-4 text-sm">
              <div>
                <p>
                  <strong>Run:</strong> {detail.run.id}
                </p>
                <p>
                  <strong>Status:</strong> {detail.run.status}
                </p>
                <p>
                  <strong>Correlation:</strong> {detail.run.correlationId}
                </p>
              </div>

              <div>
                <h4 className="font-semibold">Steps</h4>
                <ul className="mt-1 space-y-1">
                  {detail.steps.map((step) => (
                    <li key={step.id} className="rounded border border-ink-200 px-2 py-1 dark:border-slate-700">
                      {step.sequenceNo}. {step.stepName} - {step.status}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-semibold">Decisions</h4>
                <ul className="mt-1 space-y-1">
                  {detail.decisions.map((decision) => (
                    <li key={decision.id} className="rounded border border-ink-200 px-2 py-1 dark:border-slate-700">
                      {decision.decisionType} - {decision.result} - confidence: {decision.confidence ?? "n/a"}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-semibold">Dispatches</h4>
                <ul className="mt-1 space-y-1">
                  {detail.dispatches.map((dispatch) => (
                    <li key={dispatch.id} className="rounded border border-ink-200 px-2 py-1 dark:border-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          {dispatch.targetSystem} - {dispatch.status} - attempts {dispatch.attempts}/{dispatch.maxAttempts}
                          {dispatch.nextRetryAt ? ` - next retry ${dispatch.nextRetryAt}` : ""}
                        </span>
                        {dispatch.status === "failed" ? (
                          <button
                            type="button"
                            onClick={() =>
                              void retryDispatch(dispatch.id).catch((retryError) => {
                                setError(
                                  retryError instanceof Error ? retryError.message : "Failed to retry dispatch",
                                );
                              })
                            }
                            className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Retry
                          </button>
                        ) : null}
                      </div>
                      {dispatch.error ? <p className="mt-1 text-xs text-rose-500">{dispatch.error}</p> : null}
                    </li>
                  ))}
                  {detail.dispatches.length === 0 ? <li>No dispatches yet.</li> : null}
                </ul>
              </div>

              <div>
                <h4 className="font-semibold">Sources</h4>
                <ul className="mt-1 space-y-1">
                  {detail.sources.map((source) => (
                    <li key={source.id} className="rounded border border-ink-200 px-2 py-1 dark:border-slate-700">
                      {source.sourceType}: {source.sourceRef}
                    </li>
                  ))}
                  {detail.sources.length === 0 ? <li>No sources.</li> : null}
                </ul>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-600 dark:text-slate-300">Select a run to view details.</p>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
};
