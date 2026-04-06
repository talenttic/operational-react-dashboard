import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import type { PluginCapabilityDescriptor } from "@shared";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { WorkflowTimelinePanel, type WorkflowTimelineEventBase } from "../../components/WorkflowTimelinePanel";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { useWorkflowTimeline } from "../../workflows/useWorkflowTimeline";

type AiAnalysisMode = "deterministic" | "llm_assisted";
type AiLlmProvider = "none" | "openai" | "azure_openai" | "anthropic" | "custom";

type AiWorkflowSettings = {
  enabled: boolean;
  analysisMode: AiAnalysisMode;
  llmProvider: AiLlmProvider;
  llmModel: string;
  llmBaseUrl: string | null;
  llmApiKeyRef: string | null;
  temperature: number;
  topP: number;
  maxTokens: number;
  briefValidationPrompt: string;
  updatedAt: string;
};

type BriefAnalysisResult = {
  summary: string;
  completenessScore: number;
  missingFields: string[];
  warnings: string[];
  recommendedMode: "automated" | "manual";
  nextStage: "stage_a_rework" | "stage_b_ready";
  parsed: Record<string, unknown>;
  llm: {
    mode: AiAnalysisMode;
    enabled: boolean;
    provider: AiLlmProvider;
    model: string;
    fallbackReason: string | null;
  };
};

type WorkflowRun = {
  id: string;
  triggerType: string;
  workflowKey: string;
  status: string;
  correlationId: string;
  createdAt: string;
  decisionJson: string | null;
};

type WorkflowRunDetail = {
  run: {
    id: string;
    status: string;
    inputJson: string;
    decisionJson: string | null;
    correlationId: string;
    updatedAt: string;
  };
  steps: Array<{ id: string; stepName: string; status: string; sequenceNo: number; detailJson: string | null }>;
  decisions: Array<{ id: string; decisionType: string; result: string; outputJson: string }>;
  dispatches: Array<{ id: string; targetSystem: string; status: string; createdAt: string }>;
  sources: Array<{ id: string; sourceType: string; sourceRef: string; createdAt: string }>;
};

type WorkflowRunEvent = WorkflowTimelineEventBase & {
  id: string;
  runId: string;
  correlationId: string;
  eventType: string;
  stepId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
};

type AiWorkflowSection = "overview" | "settings" | "info";

const defaultSettings: AiWorkflowSettings = {
  enabled: false,
  analysisMode: "deterministic",
  llmProvider: "none",
  llmModel: "gpt-4.1-mini",
  llmBaseUrl: null,
  llmApiKeyRef: null,
  temperature: 0.1,
  topP: 1,
  maxTokens: 1200,
  briefValidationPrompt:
    "Validate campaign brief completeness and identify missing mandatory fields before concept generation.",
  updatedAt: "",
};

const defaultBriefJson = JSON.stringify(
  {
    campaignName: "Summer Launch",
    campaignObjective: "Drive registrations",
    dates: "2026-06-10",
    targetAudience: "Families",
    locations: ["London", "Leeds"],
    keyMessaging: "Book early and save",
    ctas: ["Book now"],
    assetTier: "silver",
    requiredFormats: ["a4_poster", "facebook_1200x628"],
    deadlines: "2026-06-02",
  },
  null,
  2,
);

const resolveSection = (pathname: string): AiWorkflowSection => {
  if (pathname.includes("/plugins/ai-workflows/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/ai-workflows/info")) {
    return "info";
  }
  return "overview";
};

const sectionClass = (active: boolean): string =>
  [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
  ].join(" ");

export const AiWorkflowOrchestratorPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();
  const activeSection = useMemo(() => resolveSection(location.pathname), [location.pathname]);

  const [settings, setSettings] = useState<AiWorkflowSettings>(defaultSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [briefJson, setBriefJson] = useState(defaultBriefJson);
  const [analysis, setAnalysis] = useState<BriefAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [boardId, setBoardId] = useState("arc-board");
  const [cardId, setCardId] = useState(`card-${Date.now()}`);
  const [instruction, setInstruction] = useState("Validate and prepare campaign brief for concept stage.");
  const [createRunLoading, setCreateRunLoading] = useState(false);

  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string>("");
  const [runDetail, setRunDetail] = useState<WorkflowRunDetail | null>(null);
  const [capability, setCapability] = useState<PluginCapabilityDescriptor | null>(null);

  const runEventsEndpoint = selectedRunId
    ? `${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(selectedRunId)}/events?limit=100`
    : null;
  const {
    events: runEvents,
    loading: eventsLoading,
    refresh: refreshRunEvents,
  } = useWorkflowTimeline<WorkflowRunEvent>({
    endpoint: runEventsEndpoint,
    onError: (message) => setError(message),
  });

  const secondaryButtonClass =
    "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

  const goToSection = (section: AiWorkflowSection) => {
    navigate(section === "overview" ? "/plugins/ai-workflows" : `/plugins/ai-workflows/${section}`);
  };

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [settingsResponse, runsResponse] = await Promise.all([
        apiFetch(`${API_URL}/plugin/ai-workflows/settings`),
        apiFetch(`${API_URL}/plugin/ai-workflows/runs?limit=20`),
      ]);

      if (!settingsResponse.ok) {
        throw new Error(`Failed to load AI settings (${settingsResponse.status})`);
      }
      if (!runsResponse.ok) {
        throw new Error(`Failed to load AI runs (${runsResponse.status})`);
      }

      const settingsJson = (await settingsResponse.json()) as { data?: AiWorkflowSettings };
      const runsJson = (await runsResponse.json()) as { data?: WorkflowRun[] };

      setSettings(settingsJson.data ?? defaultSettings);
      setRuns(runsJson.data ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load AI workflow data");
    } finally {
      setLoading(false);
    }
  };

  const loadRunDetail = async (runId: string) => {
    try {
      const detailResponse = await apiFetch(`${API_URL}/plugin/ai-workflows/runs/${encodeURIComponent(runId)}`);
      if (!detailResponse.ok) {
        throw new Error(`Failed to load run detail (${detailResponse.status})`);
      }
      const json = (await detailResponse.json()) as { data?: WorkflowRunDetail };
      setRunDetail(json.data ?? null);
      setSelectedRunId(runId);
      navigate(`/plugins/ai-workflows/${encodeURIComponent(runId)}`, { replace: true });
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Failed to load run detail");
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    const loadCapability = async () => {
      const response = await apiFetch(`${API_URL}/plugin/capabilities/ai-workflows`);
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as { data?: PluginCapabilityDescriptor };
      setCapability(json.data ?? null);
    };
    void loadCapability();
  }, []);

  useEffect(() => {
    if (!params.id) {
      return;
    }
    void loadRunDetail(params.id);
  }, [params.id]);

  const parsedBrief = useMemo(() => {
    try {
      return JSON.parse(briefJson) as Record<string, unknown>;
    } catch {
      return null;
    }
  }, [briefJson]);

  const saveSettings = async () => {
    setSavingSettings(true);
    setError("");
    setSuccess("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/ai-workflows/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (!response.ok) {
        throw new Error(`Failed to save settings (${response.status})`);
      }
      const json = (await response.json()) as { data?: AiWorkflowSettings };
      setSettings(json.data ?? settings);
      setSuccess("AI settings updated.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to save AI settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const runAnalysis = async () => {
    if (!parsedBrief) {
      setError("Brief JSON is invalid.");
      return;
    }

    setAnalyzing(true);
    setError("");
    setSuccess("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/ai-workflows/briefs/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: parsedBrief }),
      });
      if (!response.ok) {
        throw new Error(`Failed to analyze brief (${response.status})`);
      }
      const json = (await response.json()) as { data?: BriefAnalysisResult };
      setAnalysis(json.data ?? null);
      setSuccess("Brief analyzed.");
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : "Failed to analyze brief");
    } finally {
      setAnalyzing(false);
    }
  };

  const createTrelloRun = async () => {
    if (!parsedBrief) {
      setError("Brief JSON is invalid.");
      return;
    }

    setCreateRunLoading(true);
    setError("");
    setSuccess("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/ai-workflows/triggers/trello`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId,
          cardId,
          instruction,
          brief: parsedBrief,
          analyzeBrief: true,
        }),
      });
      if (!response.ok) {
        throw new Error(`Failed to create workflow run (${response.status})`);
      }
      const json = (await response.json()) as { data?: WorkflowRun; analysis?: BriefAnalysisResult };
      if (json.analysis) {
        setAnalysis(json.analysis);
      }
      if (json.data?.id) {
        await Promise.all([loadData(), loadRunDetail(json.data.id)]);
      } else {
        await loadData();
      }
      setSuccess("Trello-triggered workflow run created.");
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Failed to create workflow run");
    } finally {
      setCreateRunLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="AI Workflow Orchestrator"
        subtitle="Configure LLM settings, validate Trello briefs with AI analysis, and run workflow executions."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">AI Workflows Menu</h3>
          <div className="mt-3 space-y-2">
            <button type="button" data-testid="ai-workflows-nav-overview" onClick={() => goToSection("overview")} className={sectionClass(activeSection === "overview")}>
              <span className="font-semibold">Overview</span>
              <span className="mt-1 block text-xs opacity-80">Run timeline, brief analysis, trigger, and execution detail</span>
            </button>
            <button type="button" data-testid="ai-workflows-nav-settings" onClick={() => goToSection("settings")} className={sectionClass(activeSection === "settings")}>
              <span className="font-semibold">Settings</span>
              <span className="mt-1 block text-xs opacity-80">Provider, model, prompt, and guardrail controls</span>
            </button>
            <button type="button" data-testid="ai-workflows-nav-info" onClick={() => goToSection("info")} className={sectionClass(activeSection === "info")}>
              <span className="font-semibold">App Info</span>
              <span className="mt-1 block text-xs opacity-80">Purpose, integrations, and usage examples</span>
            </button>
          </div>
        </SurfaceCard>

        <div className="space-y-6">
          {error ? (
            <SurfaceCard>
              <p className="text-sm text-rose-500">{error}</p>
            </SurfaceCard>
          ) : null}
          {success ? (
            <SurfaceCard>
              <p className="text-sm text-emerald-600">{success}</p>
            </SurfaceCard>
          ) : null}

          {activeSection === "overview" ? (
            <>
              <SurfaceCard>
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm text-ink-600 dark:text-slate-300">
                    AI plugin status: use these settings to enable deterministic or LLM-assisted brief analysis in workflows.
                  </p>
                  <button type="button" onClick={() => void loadData()} disabled={loading} className={secondaryButtonClass}>
                    {loading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
              </SurfaceCard>

              {capability ? (
                <SurfaceCard data-testid="ai-workflow-capability-contract">
                  <h3 className="text-base font-semibold text-ink-900 dark:text-white">Capability Contract</h3>
                  <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                    Workflow-facing contract used by orchestration to bind trigger/action settings.
                  </p>
                  <div className="mt-3 rounded-md border border-surface-300 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900">
                    <p className="font-semibold text-ink-900 dark:text-white">
                      settings: {capability.settingsSchema.schema} v{capability.settingsSchema.version}
                    </p>
                    <p className="mt-2 font-medium text-ink-700 dark:text-slate-200">Triggers</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {capability.triggers.map((trigger) => (
                        <span
                          key={trigger.key}
                          className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {trigger.key}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 font-medium text-ink-700 dark:text-slate-200">Actions</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {capability.actions.map((action) => (
                        <span
                          key={action.key}
                          className="rounded bg-brand-100 px-2 py-0.5 text-xs text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                        >
                          {action.key}
                        </span>
                      ))}
                    </div>
                  </div>
                </SurfaceCard>
              ) : null}
            </>
          ) : null}

          {activeSection === "settings" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Provider Controls</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Configure provider, model, API reference, and base URL used by LLM-assisted brief analysis.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Determinism & Guardrails</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Control temperature/topP/max tokens and keep analysis deterministic by default for repeatable results.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "info" ? (
            <div className="space-y-4">
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Purpose</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  AI Workflows orchestrates brief validation and run decisions while keeping execution traceable and policy-gated.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Integration Mode</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Standalone for manual/trello-triggered runs, or integrated with Campaign Pipelines, Policy Engine, and Approval Workflows.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Example Usage</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Trigger from Trello update, analyze brief for completeness, return typed decision, and dispatch next action with audit trail.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection !== "info" ? (
            <SurfaceCard>
              <h3 className="text-base font-semibold text-ink-900 dark:text-white">LLM Settings</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="text-xs text-ink-600 dark:text-slate-300">
            Enabled
            <select
              value={settings.enabled ? "yes" : "no"}
              onChange={(event) => setSettings((prev) => ({ ...prev, enabled: event.target.value === "yes" }))}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="no">Disabled</option>
              <option value="yes">Enabled</option>
            </select>
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            Analysis mode
            <select
              value={settings.analysisMode}
              onChange={(event) =>
                setSettings((prev) => ({ ...prev, analysisMode: event.target.value as AiAnalysisMode }))
              }
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="deterministic">deterministic</option>
              <option value="llm_assisted">llm_assisted</option>
            </select>
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            Provider
            <select
              value={settings.llmProvider}
              onChange={(event) => setSettings((prev) => ({ ...prev, llmProvider: event.target.value as AiLlmProvider }))}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="none">none</option>
              <option value="openai">openai</option>
              <option value="azure_openai">azure_openai</option>
              <option value="anthropic">anthropic</option>
              <option value="custom">custom</option>
            </select>
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            Model
            <input
              value={settings.llmModel}
              onChange={(event) => setSettings((prev) => ({ ...prev, llmModel: event.target.value }))}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            API key reference
            <input
              value={settings.llmApiKeyRef ?? ""}
              onChange={(event) => setSettings((prev) => ({ ...prev, llmApiKeyRef: event.target.value || null }))}
              placeholder="secret://ai/openai_key"
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            Base URL
            <input
              value={settings.llmBaseUrl ?? ""}
              onChange={(event) => setSettings((prev) => ({ ...prev, llmBaseUrl: event.target.value || null }))}
              placeholder="https://api.openai.com/v1"
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            Temperature
            <input
              type="number"
              step="0.1"
              min={0}
              max={2}
              value={settings.temperature}
              onChange={(event) =>
                setSettings((prev) => ({ ...prev, temperature: Number(event.target.value || 0) }))
              }
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            Top P
            <input
              type="number"
              step="0.05"
              min={0}
              max={1}
              value={settings.topP}
              onChange={(event) => setSettings((prev) => ({ ...prev, topP: Number(event.target.value || 0) }))}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>

          <label className="text-xs text-ink-600 dark:text-slate-300">
            Max tokens
            <input
              type="number"
              min={128}
              max={8192}
              value={settings.maxTokens}
              onChange={(event) => setSettings((prev) => ({ ...prev, maxTokens: Number(event.target.value || 0) }))}
              className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
              </div>

              <label className="mt-3 block text-xs text-ink-600 dark:text-slate-300">
                Brief validation prompt
                <textarea
                  value={settings.briefValidationPrompt}
                  onChange={(event) => setSettings((prev) => ({ ...prev, briefValidationPrompt: event.target.value }))}
                  rows={3}
                  className="mt-1 w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <div className="mt-3">
                <button type="button" onClick={() => void saveSettings()} disabled={savingSettings} className={secondaryButtonClass}>
                  {savingSettings ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </SurfaceCard>
          ) : null}

          {activeSection === "overview" ? (
            <>
              <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Analyze Brief</h3>
        <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
          Paste a Trello brief JSON payload and run AI validation before moving to Stage B.
        </p>
        <textarea
          value={briefJson}
          onChange={(event) => setBriefJson(event.target.value)}
          rows={14}
          className="mt-3 w-full rounded-md border border-ink-200 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void runAnalysis()} disabled={analyzing} className={secondaryButtonClass}>
            {analyzing ? "Analyzing..." : "Analyze Brief"}
          </button>
          <button type="button" onClick={() => setBriefJson(defaultBriefJson)} className={secondaryButtonClass}>
            Reset Sample
          </button>
        </div>
        {analysis ? (
          <div className="mt-3 rounded-md border border-ink-200 p-3 text-sm dark:border-slate-700">
            <p className="font-semibold text-ink-900 dark:text-white">{analysis.summary}</p>
            <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
              completeness: {analysis.completenessScore}% | recommended mode: {analysis.recommendedMode} | next stage:{" "}
              {analysis.nextStage}
            </p>
            <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
              llm mode: {analysis.llm.mode} | provider: {analysis.llm.provider} | model: {analysis.llm.model}
            </p>
            {analysis.missingFields.length > 0 ? (
              <p className="mt-2 text-xs text-rose-500">missing: {analysis.missingFields.join(", ")}</p>
            ) : null}
            {analysis.warnings.length > 0 ? (
              <p className="mt-1 text-xs text-amber-500">warnings: {analysis.warnings.join(" | ")}</p>
            ) : null}
          </div>
        ) : null}
              </SurfaceCard>

              <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Trigger Trello Workflow Run</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            value={boardId}
            onChange={(event) => setBoardId(event.target.value)}
            placeholder="board id"
            className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={cardId}
            onChange={(event) => setCardId(event.target.value)}
            placeholder="card id"
            className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="workflow instruction"
            className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() => void createTrelloRun()}
            disabled={createRunLoading}
            className={secondaryButtonClass}
          >
            {createRunLoading ? "Creating..." : "Create Workflow Run"}
          </button>
        </div>
              </SurfaceCard>

              <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Recent Runs</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[840px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ink-200 dark:border-slate-700">
                <th className="py-2">Run</th>
                <th className="py-2">Trigger</th>
                <th className="py-2">Workflow</th>
                <th className="py-2">Status</th>
                <th className="py-2">Created</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id} className="border-b border-ink-100 dark:border-slate-800">
                  <td className="py-2 font-mono text-xs">{run.id}</td>
                  <td className="py-2">{run.triggerType}</td>
                  <td className="py-2">{run.workflowKey}</td>
                  <td className="py-2">{run.status}</td>
                  <td className="py-2">{run.createdAt}</td>
                  <td className="py-2">
                    <button type="button" onClick={() => void loadRunDetail(run.id)} className={secondaryButtonClass}>
                      Open
                    </button>
                  </td>
                </tr>
              ))}
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-3 text-xs text-ink-500 dark:text-slate-400">
                    No workflow runs yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
              </SurfaceCard>

              {runDetail ? (
                <SurfaceCard>
          <h3 className="text-base font-semibold text-ink-900 dark:text-white">Run Detail: {selectedRunId}</h3>
          <p className="mt-1 text-xs text-ink-600 dark:text-slate-300">
            status: {runDetail.run.status} | steps: {runDetail.steps.length} | decisions: {runDetail.decisions.length} |
            dispatches: {runDetail.dispatches.length}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-ink-700 dark:text-slate-200">Input JSON</p>
              <pre className="mt-1 overflow-auto rounded-md border border-ink-200 bg-surface-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                {runDetail.run.inputJson}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-ink-700 dark:text-slate-200">Decision JSON</p>
              <pre className="mt-1 overflow-auto rounded-md border border-ink-200 bg-surface-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                {runDetail.run.decisionJson ?? "(none)"}
              </pre>
            </div>
          </div>
          <WorkflowTimelinePanel
            title="Standardized Run Events"
            events={runEvents}
            loading={eventsLoading}
            onRefresh={selectedRunId ? refreshRunEvents : undefined}
            testId="ai-workflows-run-events"
            refreshTestId="ai-workflows-run-events-refresh"
            emptyText="No run events recorded yet."
          />
          <div className="mt-3">
            <button
              type="button"
              onClick={() => {
                setRunDetail(null);
                setSelectedRunId("");
                navigate("/plugins/ai-workflows", { replace: true });
              }}
              className={secondaryButtonClass}
            >
              Close Detail
            </button>
          </div>
                </SurfaceCard>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
