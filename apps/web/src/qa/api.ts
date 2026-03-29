import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
import type {
  QaAutomationStrategy,
  QaAiExecutionStatus,
  QaAiExecuteResult,
  QaAiPrepareResult,
  QaCaseStatus,
  QaGenerationJob,
  QaManualRunReport,
  QaPlaywrightArtifacts,
  QaRun,
  QaRunDetail,
  QaSuiteFile,
  QaStepRunCheck,
  QaSuite,
  QaMarkdownValidationReport,
  QaTestType,
  QaTestsLoadResult,
  QaRuntimeStatus,
} from "./types";

const parseError = async (response: Response): Promise<Error> => {
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  return new Error(payload.error ?? `Request failed (${response.status})`);
};

const safeText = (value: unknown): string => (typeof value === "string" ? value : "");

export const fetchQaSuites = async (): Promise<QaSuite[]> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaSuite[] };
  return Array.isArray(payload.data) ? payload.data : [];
};

export const fetchQaSuiteFiles = async (): Promise<QaSuiteFile[]> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites/files`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as {
    data?: Array<{
      suiteId?: unknown;
      fileName?: unknown;
      relativePath?: unknown;
      suiteName?: unknown;
      feature?: unknown;
      date?: unknown;
    }>;
  };
  const rows = Array.isArray(payload.data) ? payload.data : [];
  return rows.map((row) => ({
    suiteId: safeText(row.suiteId),
    fileName: safeText(row.fileName),
    relativePath: safeText(row.relativePath),
    suiteName: safeText(row.suiteName),
    feature: safeText(row.feature),
    date: safeText(row.date),
  }));
};

export const fetchQaMarkdownValidation = async (): Promise<QaMarkdownValidationReport> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites/validation`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaMarkdownValidationReport };
  if (!payload.data) {
    throw new Error("QA markdown validation response shape mismatch");
  }
  return payload.data;
};

export const duplicateQaSuite = async (suiteId: string): Promise<QaSuite> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites/${encodeURIComponent(suiteId)}/duplicate`, {
    method: "POST",
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaSuite };
  if (!payload.data) {
    throw new Error("Duplicate suite response shape mismatch");
  }
  return payload.data;
};

export const archiveQaSuite = async (suiteId: string, reason?: string): Promise<{ archivedPath: string }> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites/${encodeURIComponent(suiteId)}/archive`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: reason ?? "" }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: { archivedPath?: string } };
  return { archivedPath: safeText(payload.data?.archivedPath) || "" };
};

export const deleteQaSuite = async (suiteId: string, reason?: string): Promise<{ deletedPath: string }> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites/${encodeURIComponent(suiteId)}/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: reason ?? "" }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: { deletedPath?: string } };
  return { deletedPath: safeText(payload.data?.deletedPath) || "" };
};

export const fetchQaArchivedSuites = async (): Promise<
  Array<{ fileName: string; relativePath: string; suiteName: string; feature: string; date: string }>
> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites/archived`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as {
    data?: Array<{
      fileName?: unknown;
      relativePath?: unknown;
      suiteName?: unknown;
      feature?: unknown;
      date?: unknown;
    }>;
  };
  const rows = Array.isArray(payload.data) ? payload.data : [];
  return rows.map((row) => ({
    fileName: safeText(row.fileName),
    relativePath: safeText(row.relativePath),
    suiteName: safeText(row.suiteName),
    feature: safeText(row.feature),
    date: safeText(row.date),
  }));
};

export const restoreQaArchivedSuite = async (input: {
  fileName: string;
  reason?: string;
}): Promise<{ suiteId: string; restoredPath: string }> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/suites/restore`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: input.fileName,
      reason: input.reason ?? "",
    }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as {
    data?: { suite?: { id?: unknown }; restoredPath?: unknown };
  };
  return {
    suiteId: safeText(payload.data?.suite?.id),
    restoredPath: safeText(payload.data?.restoredPath),
  };
};

export const fetchQaRuntimeStatus = async (): Promise<QaRuntimeStatus> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runtime`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaRuntimeStatus };
  if (!payload.data) {
    throw new Error("QA runtime response shape mismatch");
  }
  return payload.data;
};

export const createQaRun = async (suiteId: string, mode: "manual" | "ai" = "manual"): Promise<QaRun> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ suiteId, mode }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaRun };
  if (!payload.data) {
    throw new Error("Run response shape mismatch");
  }
  return payload.data;
};

export const fetchQaRunDetail = async (runId: string): Promise<QaRunDetail> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaRunDetail };
  if (!payload.data) {
    throw new Error("Run detail response shape mismatch");
  }
  return payload.data;
};

export const fetchQaRunReport = async (
  runId: string,
  format: "json" | "markdown" = "json",
): Promise<{ format: "json" | "markdown"; report: QaManualRunReport; markdown?: string }> => {
  const response = await apiFetch(
    `${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/report?format=${encodeURIComponent(format)}`,
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as {
    data?: { format?: unknown; report?: QaManualRunReport; markdown?: unknown };
  };
  if (!payload.data?.report) {
    throw new Error("Run report response shape mismatch");
  }
  const resolvedFormat = payload.data.format === "markdown" ? "markdown" : "json";
  return {
    format: resolvedFormat,
    report: payload.data.report,
    markdown: typeof payload.data.markdown === "string" ? payload.data.markdown : undefined,
  };
};

export const triggerQaRunReportWebhook = async (
  runId: string,
): Promise<{ delivered: boolean; event: string; runId: string; generatedAt: string }> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/report/webhook`, {
    method: "POST",
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as {
    data?: { delivered?: unknown; event?: unknown; runId?: unknown; generatedAt?: unknown };
  };
  return {
    delivered: payload.data?.delivered === true,
    event: safeText(payload.data?.event),
    runId: safeText(payload.data?.runId),
    generatedAt: safeText(payload.data?.generatedAt),
  };
};

export const fetchQaRuns = async (input?: {
  limit?: number;
  suiteId?: string;
  status?: QaCaseStatus;
  mode?: "manual" | "ai";
}): Promise<QaRun[]> => {
  const params = new URLSearchParams();
  if (input?.limit) {
    params.set("limit", String(input.limit));
  }
  if (input?.suiteId) {
    params.set("suiteId", input.suiteId);
  }
  if (input?.status) {
    params.set("status", input.status);
  }
  if (input?.mode) {
    params.set("mode", input.mode);
  }
  const query = params.toString();
  const response = await apiFetch(`${API_URL}/plugin/qa/runs${query ? `?${query}` : ""}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaRun[] };
  return Array.isArray(payload.data) ? payload.data : [];
};

export const updateQaStepCheck = async (
  runId: string,
  caseId: string,
  stepId: string,
  checked: boolean,
): Promise<QaStepRunCheck> => {
  const response = await apiFetch(
    `${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/cases/${encodeURIComponent(caseId)}/steps/${encodeURIComponent(stepId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checked }),
    },
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaStepRunCheck };
  if (!payload.data) {
    throw new Error("Step update response shape mismatch");
  }
  return payload.data;
};

export const updateQaCaseResult = async (
  runId: string,
  caseId: string,
  input: { status?: QaCaseStatus; notes?: string; failureReason?: string; testerName?: string; markDone?: boolean },
): Promise<void> => {
  const response = await apiFetch(
    `${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/cases/${encodeURIComponent(caseId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    throw await parseError(response);
  }
};

export const addQaCaseEvidence = async (
  runId: string,
  caseId: string,
  input: { type: string; label: string; ref: string },
): Promise<void> => {
  const response = await apiFetch(
    `${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/cases/${encodeURIComponent(caseId)}/evidence`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    throw await parseError(response);
  }
};

export const finalizeQaRun = async (runId: string, input?: { testerName?: string; notes?: string }): Promise<QaRun> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/finalize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input ?? {}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaRun };
  if (!payload.data) {
    throw new Error("Finalize run response shape mismatch");
  }
  return payload.data;
};

export const createQaGenerationJob = async (input: {
  prompt: string;
  testTypes?: QaTestType[];
  context?: { pluginIds?: string[]; routes?: string[] };
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Generation job response shape mismatch");
  }
  return payload.data;
};

export const createQaGeneratedTestsJob = async (input: {
  prompt: string;
  testTypes: QaTestType[];
  context?: { pluginIds?: string[]; routes?: string[] };
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/generate/tests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Generate tests response shape mismatch");
  }
  return payload.data;
};

export const loadQaExistingTests = async (input: {
  testTypes: QaTestType[];
  tags?: string[];
  testDir?: string;
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/tests/load-existing`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source: "playwright",
      testTypes: input.testTypes,
      tags: input.tags ?? [],
      testDir: input.testDir,
    }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Load existing tests response shape mismatch");
  }
  return payload.data;
};

export const runQaIntelligentReview = async (input: {
  generationJobId: string;
  maxSuggestions?: number;
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/tests/review-intelligent`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Intelligent review response shape mismatch");
  }
  return payload.data;
};

export const generateQaFixProposals = async (input: {
  generationJobId: string;
  maxProposals?: number;
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/tests/suggest-fixes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Fix proposals response shape mismatch");
  }
  return payload.data;
};

export const applyQaFixProposal = async (input: {
  generationJobId: string;
  proposalId: string;
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/tests/apply-fix`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Apply fix response shape mismatch");
  }
  return payload.data;
};

export const retestQaFixProposal = async (input: {
  generationJobId: string;
  proposalId: string;
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/tests/retest-fix`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Retest fix response shape mismatch");
  }
  return payload.data;
};

export const runQaAutomation = async (input: {
  generationJobId: string;
  strategy: QaAutomationStrategy;
  maxIterations?: number;
}): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/tests/automation/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Automation run response shape mismatch");
  }
  return payload.data;
};

export const fetchQaGenerationJob = async (jobId: string): Promise<QaGenerationJob> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/generate/${encodeURIComponent(jobId)}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaGenerationJob };
  if (!payload.data) {
    throw new Error("Generation job detail response shape mismatch");
  }
  return payload.data;
};

export const loadQaGeneratedTests = async (input: {
  generationJobId: string;
  runId?: string;
}): Promise<QaTestsLoadResult> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/tests/load`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaTestsLoadResult };
  if (!payload.data) {
    throw new Error("Tests load response shape mismatch");
  }
  return payload.data;
};

export const prepareQaAiRun = async (input: {
  runId: string;
  generationJobId: string;
  testTypes: QaTestType[];
}): Promise<QaAiPrepareResult> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(input.runId)}/ai/prepare`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      generationJobId: input.generationJobId,
      testTypes: input.testTypes,
    }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaAiPrepareResult };
  if (!payload.data) {
    throw new Error("AI prepare response shape mismatch");
  }
  return payload.data;
};

export const executeQaAiRun = async (input: {
  runId: string;
  executionJobId?: string;
}): Promise<QaAiExecuteResult> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(input.runId)}/ai/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      executionJobId: input.executionJobId,
    }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaAiExecuteResult };
  if (!payload.data) {
    throw new Error("AI execute response shape mismatch");
  }
  return payload.data;
};

export const fetchQaAiExecutionStatus = async (input: {
  runId: string;
  executionJobId: string;
}): Promise<QaAiExecutionStatus> => {
  const response = await apiFetch(
    `${API_URL}/plugin/qa/runs/${encodeURIComponent(input.runId)}/ai/executions/${encodeURIComponent(input.executionJobId)}`,
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaAiExecutionStatus };
  if (!payload.data) {
    throw new Error("AI execution status response shape mismatch");
  }
  return payload.data;
};

export const importQaPlaywrightArtifacts = async (
  input: {
    runId: string;
    executionJobId?: string;
    status?: "queued" | "running" | "completed" | "failed" | "cancelled";
    playwrightCommand?: string;
    reportRef?: string;
    traceRef?: string;
    videoRef?: string;
    error?: string;
    startedAt?: string;
    completedAt?: string;
  },
): Promise<QaAiExecutionStatus> => {
  const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(input.runId)}/playwright/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      executionJobId: input.executionJobId,
      status: input.status,
      playwrightCommand: input.playwrightCommand,
      reportRef: input.reportRef,
      traceRef: input.traceRef,
      videoRef: input.videoRef,
      error: input.error,
      startedAt: input.startedAt,
      completedAt: input.completedAt,
    }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaAiExecutionStatus };
  if (!payload.data) {
    throw new Error("Playwright import response shape mismatch");
  }
  return payload.data;
};

export const fetchQaPlaywrightArtifacts = async (input: {
  runId: string;
  executionJobId?: string;
}): Promise<QaPlaywrightArtifacts> => {
  const query = input.executionJobId
    ? `?executionJobId=${encodeURIComponent(input.executionJobId)}`
    : "";
  const response = await apiFetch(
    `${API_URL}/plugin/qa/runs/${encodeURIComponent(input.runId)}/playwright/artifacts${query}`,
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  const payload = (await response.json()) as { data?: QaPlaywrightArtifacts };
  if (!payload.data) {
    throw new Error("Playwright artifacts response shape mismatch");
  }
  return payload.data;
};
