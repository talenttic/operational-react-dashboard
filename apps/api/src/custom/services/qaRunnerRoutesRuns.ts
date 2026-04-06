import { asString } from "./qaRunnerPrimitives";
import {
  isQaCaseUpdatePayload,
  isQaEvidencePayload,
  isQaFinalizeRunPayload,
  isQaRunCreatePayload,
  isQaStepUpdatePayload,
} from "./qaRunnerPayloadValidators";
import { getActorId, type QaRunnerRouteDeps } from "./qaRunnerRouterShared";

export const registerQaRunnerRunRoutes = ({ router, context, service }: QaRunnerRouteDeps): void => {
  router.post(
    "/runs",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaRunCreatePayload, {
      code: "qa_run_payload_invalid",
      message: "Invalid run payload. Expected suiteId and optional mode.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as any;
        const created = service.createRun({
          suiteId: payload.suiteId,
          mode: payload.mode === "ai" ? "ai" : "manual",
          executedByUserId: getActorId(req),
        });
        res.status(201).json({ data: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create run";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        res.status(500).json({ error: "Failed to create QA run" });
      }
    },
  );

  router.get("/runs", context.guards.permission("qa:list"), (req, res) => {
    const suiteId = asString(req.query.suiteId).trim();
    const parsedLimit = Number(asString(req.query.limit).trim() || "50");
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 50;
    const rawStatus = asString(req.query.status).trim();
    const rawMode = asString(req.query.mode).trim();
    const status =
      rawStatus === "not_started" ||
      rawStatus === "in_progress" ||
      rawStatus === "passed" ||
      rawStatus === "failed" ||
      rawStatus === "blocked"
        ? rawStatus
        : undefined;
    const mode = rawMode === "manual" || rawMode === "ai" ? rawMode : undefined;

    res.json({
      data: service.listRuns({
        limit,
        suiteId: suiteId || undefined,
        status,
        mode,
      }),
    });
  });

  router.get("/runs/:runId", context.guards.permission("qa:list"), (req, res) => {
    try {
      res.json({ data: service.getRunDetail(String(req.params.runId ?? "")) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load run";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      res.status(500).json({ error: "Failed to load QA run detail" });
    }
  });

  router.get("/runs/:runId/report", context.guards.permission("qa:list"), (req, res) => {
    const runId = String(req.params.runId ?? "").trim();
    if (!runId) {
      res.status(400).json({ error: "Run id is required" });
      return;
    }
    const format = asString(req.query.format).trim().toLowerCase();
    try {
      const report = service.generateManualRunReport(runId);
      if (format === "markdown" || format === "md") {
        res.json({
          data: {
            format: "markdown",
            markdown: service.renderManualRunReportMarkdown(report),
            report,
          },
        });
        return;
      }
      res.json({ data: { format: "json", report } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate run report";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      res.status(500).json({ error: "Failed to generate QA run report" });
    }
  });

  router.post("/runs/:runId/report/webhook", context.guards.permission("qa:execute"), (req, res) => {
    const runId = String(req.params.runId ?? "").trim();
    if (!runId) {
      res.status(400).json({ error: "Run id is required" });
      return;
    }
    try {
      const report = service.emitManualRunReportWebhook(runId, getActorId(req));
      res.status(202).json({
        data: {
          delivered: true,
          event: "qa.manual.report.ready",
          runId: report.run.id,
          generatedAt: report.generatedAt,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to emit run report webhook";
      if (message === "qa_run_not_found") {
        res.status(404).json({ error: "QA run not found" });
        return;
      }
      if (message === "qa_manual_report_webhook_disabled") {
        res.status(409).json({ error: "Manual report webhook is disabled." });
        return;
      }
      res.status(500).json({ error: "Failed to emit QA run report webhook" });
    }
  });

  router.put(
    "/runs/:runId/cases/:caseId",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaCaseUpdatePayload, {
      code: "qa_case_update_payload_invalid",
      message: "Invalid case update payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as any;
        const updated = service.updateCaseResult({
          runId: String(req.params.runId ?? ""),
          caseId: String(req.params.caseId ?? ""),
          status: payload.status,
          notes: payload.notes,
          failureReason: payload.failureReason,
          testerName: payload.testerName,
          markDone: payload.markDone,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update case";
        if (message === "qa_case_result_not_found") {
          res.status(404).json({ error: "QA case result not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to update QA case result" });
      }
    },
  );

  router.put(
    "/runs/:runId/cases/:caseId/steps/:stepId",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaStepUpdatePayload, {
      code: "qa_step_update_payload_invalid",
      message: "Invalid step update payload. Expected checked boolean.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as any;
        const updated = service.updateStepCheck({
          runId: String(req.params.runId ?? ""),
          caseId: String(req.params.caseId ?? ""),
          stepId: String(req.params.stepId ?? ""),
          checked: payload.checked,
          failureReason: payload.failureReason,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update step";
        if (message === "qa_step_result_not_found") {
          res.status(404).json({ error: "QA step result not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to update QA step result" });
      }
    },
  );

  router.post(
    "/runs/:runId/cases/:caseId/evidence",
    context.guards.permission("qa:evidence"),
    context.validateBody(isQaEvidencePayload, {
      code: "qa_evidence_payload_invalid",
      message: "Invalid evidence payload. Expected type, label and ref.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as any;
        const updated = service.addEvidence({
          runId: String(req.params.runId ?? ""),
          caseId: String(req.params.caseId ?? ""),
          evidence: {
            type: payload.type,
            label: payload.label,
            ref: payload.ref,
          },
          updatedByUserId: getActorId(req),
        });
        res.status(201).json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to attach evidence";
        if (message === "qa_case_result_not_found") {
          res.status(404).json({ error: "QA case result not found" });
          return;
        }
        if (message === "qa_evidence_binary_not_supported") {
          res.status(409).json({
            error:
              "Binary evidence payloads are not supported in metadata-only mode. Attach a stable artifact reference URI instead.",
          });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to attach QA evidence" });
      }
    },
  );

  router.post(
    "/runs/:runId/finalize",
    context.guards.permission("qa:execute"),
    context.validateBody(isQaFinalizeRunPayload, {
      code: "qa_finalize_payload_invalid",
      message: "Invalid finalize payload. testerName must be a string when provided.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      try {
        const payload = (req.body ?? {}) as any;
        const run = service.finalizeRun(
          String(req.params.runId ?? ""),
          getActorId(req),
          payload.testerName?.trim() || undefined,
          payload.notes?.trim() || undefined,
        );
        res.json({ data: run });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to finalize run";
        if (message === "qa_run_not_found") {
          res.status(404).json({ error: "QA run not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to finalize QA run" });
      }
    },
  );
};
