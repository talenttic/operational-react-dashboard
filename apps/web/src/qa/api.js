import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
const parseError = async (response) => {
    const payload = (await response.json().catch(() => ({})));
    return new Error(payload.error ?? `Request failed (${response.status})`);
};
const safeText = (value) => (typeof value === "string" ? value : "");
export const fetchQaSuites = async () => {
    const response = await apiFetch(`${API_URL}/plugin/qa/suites`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    return Array.isArray(payload.data) ? payload.data : [];
};
export const fetchQaSuiteFiles = async () => {
    const response = await apiFetch(`${API_URL}/plugin/qa/suites/files`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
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
export const fetchQaMarkdownValidation = async () => {
    const response = await apiFetch(`${API_URL}/plugin/qa/suites/validation`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("QA markdown validation response shape mismatch");
    }
    return payload.data;
};
export const duplicateQaSuite = async (suiteId) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/suites/${encodeURIComponent(suiteId)}/duplicate`, {
        method: "POST",
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Duplicate suite response shape mismatch");
    }
    return payload.data;
};
export const archiveQaSuite = async (suiteId, reason) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/suites/${encodeURIComponent(suiteId)}/archive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason ?? "" }),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    return { archivedPath: safeText(payload.data?.archivedPath) || "" };
};
export const deleteQaSuite = async (suiteId, reason) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/suites/${encodeURIComponent(suiteId)}/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason ?? "" }),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    return { deletedPath: safeText(payload.data?.deletedPath) || "" };
};
export const fetchQaArchivedSuites = async () => {
    const response = await apiFetch(`${API_URL}/plugin/qa/suites/archived`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    const rows = Array.isArray(payload.data) ? payload.data : [];
    return rows.map((row) => ({
        fileName: safeText(row.fileName),
        relativePath: safeText(row.relativePath),
        suiteName: safeText(row.suiteName),
        feature: safeText(row.feature),
        date: safeText(row.date),
    }));
};
export const restoreQaArchivedSuite = async (input) => {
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
    const payload = (await response.json());
    return {
        suiteId: safeText(payload.data?.suite?.id),
        restoredPath: safeText(payload.data?.restoredPath),
    };
};
export const fetchQaRuntimeStatus = async () => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runtime`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("QA runtime response shape mismatch");
    }
    return payload.data;
};
export const createQaRun = async (suiteId, mode = "manual") => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suiteId, mode }),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Run response shape mismatch");
    }
    return payload.data;
};
export const fetchQaRunDetail = async (runId) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Run detail response shape mismatch");
    }
    return payload.data;
};
export const fetchQaRunReport = async (runId, format = "json") => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/report?format=${encodeURIComponent(format)}`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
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
export const triggerQaRunReportWebhook = async (runId) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/report/webhook`, {
        method: "POST",
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    return {
        delivered: payload.data?.delivered === true,
        event: safeText(payload.data?.event),
        runId: safeText(payload.data?.runId),
        generatedAt: safeText(payload.data?.generatedAt),
    };
};
export const fetchQaRuns = async (input) => {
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
    const payload = (await response.json());
    return Array.isArray(payload.data) ? payload.data : [];
};
export const updateQaStepCheck = async (runId, caseId, stepId, checked) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/cases/${encodeURIComponent(caseId)}/steps/${encodeURIComponent(stepId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checked }),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Step update response shape mismatch");
    }
    return payload.data;
};
export const updateQaCaseResult = async (runId, caseId, input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/cases/${encodeURIComponent(caseId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
};
export const addQaCaseEvidence = async (runId, caseId, input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/cases/${encodeURIComponent(caseId)}/evidence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
};
export const finalizeQaRun = async (runId, input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(runId)}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input ?? {}),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Finalize run response shape mismatch");
    }
    return payload.data;
};
export const createQaGenerationJob = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Generation job response shape mismatch");
    }
    return payload.data;
};
export const createQaGeneratedTestsJob = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/generate/tests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Generate tests response shape mismatch");
    }
    return payload.data;
};
export const loadQaExistingTests = async (input) => {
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
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Load existing tests response shape mismatch");
    }
    return payload.data;
};
export const runQaIntelligentReview = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/tests/review-intelligent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Intelligent review response shape mismatch");
    }
    return payload.data;
};
export const generateQaFixProposals = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/tests/suggest-fixes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Fix proposals response shape mismatch");
    }
    return payload.data;
};
export const applyQaFixProposal = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/tests/apply-fix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Apply fix response shape mismatch");
    }
    return payload.data;
};
export const retestQaFixProposal = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/tests/retest-fix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Retest fix response shape mismatch");
    }
    return payload.data;
};
export const runQaAutomation = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/tests/automation/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Automation run response shape mismatch");
    }
    return payload.data;
};
export const fetchQaGenerationJob = async (jobId) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/generate/${encodeURIComponent(jobId)}`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Generation job detail response shape mismatch");
    }
    return payload.data;
};
export const loadQaGeneratedTests = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/tests/load`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Tests load response shape mismatch");
    }
    return payload.data;
};
export const prepareQaAiRun = async (input) => {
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
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("AI prepare response shape mismatch");
    }
    return payload.data;
};
export const executeQaAiRun = async (input) => {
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
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("AI execute response shape mismatch");
    }
    return payload.data;
};
export const fetchQaAiExecutionStatus = async (input) => {
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(input.runId)}/ai/executions/${encodeURIComponent(input.executionJobId)}`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("AI execution status response shape mismatch");
    }
    return payload.data;
};
export const importQaPlaywrightArtifacts = async (input) => {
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
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Playwright import response shape mismatch");
    }
    return payload.data;
};
export const fetchQaPlaywrightArtifacts = async (input) => {
    const query = input.executionJobId
        ? `?executionJobId=${encodeURIComponent(input.executionJobId)}`
        : "";
    const response = await apiFetch(`${API_URL}/plugin/qa/runs/${encodeURIComponent(input.runId)}/playwright/artifacts${query}`);
    if (!response.ok) {
        throw await parseError(response);
    }
    const payload = (await response.json());
    if (!payload.data) {
        throw new Error("Playwright artifacts response shape mismatch");
    }
    return payload.data;
};
