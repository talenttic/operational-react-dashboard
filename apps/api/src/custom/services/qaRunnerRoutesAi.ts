import { asString, asTestType } from "./qaRunnerPrimitives";
import {
  isQaAiExecutePayload,
  isQaAiPreparePayload,
  isQaPlaywrightImportPayload,
} from "./qaRunnerPayloadValidators";
import { getActorId, type QaRunnerRouteDeps } from "./qaRunnerRouterShared";

export const registerQaRunnerAiRoutes = ({ router, context, service, aiEnabled, playwrightUiEnabled }: QaRunnerRouteDeps): void => {
  router.post(
    "/runs/:runId/playwright/import",
    context.guards.permission("qa:run-ai"),
    context.validateBody(isQaPlaywrightImportPayload, {
      code: "qa_playwright_import_payload_invalid",
      message: "Invalid Playwright import payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      try {
        const payload = (req.body ?? {}) as any;
        const result = service.importPlaywrightExecution({
          runId: String(req.params.runId ?? "").trim(),
          executionJobId: payload.executionJobId?.trim() || undefined,
          status: payload.status,
          playwrightCommand: payload.playwrightCommand,
          reportRef: payload.reportRef,
          traceRef: payload.traceRef,
          videoRef: payload.videoRef,
          error: payload.error,
          startedAt: payload.startedAt,
          completedAt: payload.completedAt,
          importedByUserId: getActorId(req),
        });
        res.status(201).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to import Playwright artifacts";
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        res.status(500).json({ error: "Failed to import Playwright artifacts" });
      }
    },
  );

  router.get("/runs/:runId/playwright/artifacts", context.guards.permission("qa:run-ai"), (req, res) => {
    try {
      const runId = String(req.params.runId ?? "").trim();
      const executionJobId = asString(req.query.executionJobId).trim() || undefined;
      const result = service.getPlaywrightArtifacts({ runId, executionJobId });
      res.json({ data: result });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch Playwright artifacts";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      if (message === "qa_ai_execution_job_not_found") {
        res.status(404).json({ error: "QA AI execution job not found" });
        return;
      }
      res.status(500).json({ error: "Failed to fetch Playwright artifacts" });
    }
  });

  router.post(
    "/runs/:runId/ai/prepare",
    context.guards.permission("qa:run-ai"),
    context.validateBody(isQaAiPreparePayload, {
      code: "qa_ai_prepare_payload_invalid",
      message: "Invalid AI prepare payload. Expected generationJobId and optional testTypes.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      if (!playwrightUiEnabled) {
        res.status(404).json({ error: "QA Playwright UI execution bridge is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const result = service.prepareAiRun({
          runId: String(req.params.runId ?? "").trim(),
          generationJobId: payload.generationJobId.trim(),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item: unknown) => asTestType(item))
            .filter((item: unknown): item is NonNullable<typeof item> => item !== null),
          preparedByUserId: getActorId(req),
        });
        res.status(201).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to prepare AI run";
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        res.status(500).json({ error: "Failed to prepare QA AI run" });
      }
    },
  );

  router.post(
    "/runs/:runId/ai/execute",
    context.guards.permission("qa:run-ai"),
    context.validateBody(isQaAiExecutePayload, {
      code: "qa_ai_execute_payload_invalid",
      message: "Invalid AI execute payload. executionJobId must be a string when provided.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      if (!playwrightUiEnabled) {
        res.status(404).json({ error: "QA Playwright UI execution bridge is disabled." });
        return;
      }
      try {
        const payload = (req.body ?? {}) as any;
        const result = service.executeAiRun({
          runId: String(req.params.runId ?? "").trim(),
          executionJobId: payload.executionJobId?.trim() || undefined,
          executedByUserId: getActorId(req),
        });
        res.status(202).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to execute AI run";
        if (message === "qa_ai_execution_job_not_found") {
          res.status(404).json({ error: "QA AI execution job not found" });
          return;
        }
        if (message === "qa_ai_execution_job_not_queued") {
          res.status(409).json({ error: "QA AI execution job is not queued" });
          return;
        }
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        res.status(500).json({ error: "Failed to execute QA AI run" });
      }
    },
  );

  router.get("/runs/:runId/ai/executions/:executionJobId", context.guards.permission("qa:run-ai"), (req, res) => {
    if (!aiEnabled) {
      res.status(404).json({ error: "QA AI mode is disabled." });
      return;
    }
    if (!playwrightUiEnabled) {
      res.status(404).json({ error: "QA Playwright UI execution bridge is disabled." });
      return;
    }
    try {
      const job = service.getAiExecutionJob({
        runId: String(req.params.runId ?? "").trim(),
        executionJobId: String(req.params.executionJobId ?? "").trim(),
      });
      res.json({ data: job });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch AI execution status";
      if (message === "qa_ai_execution_job_not_found") {
        res.status(404).json({ error: "QA AI execution job not found" });
        return;
      }
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      res.status(500).json({ error: "Failed to fetch QA AI execution status" });
    }
  });
};
