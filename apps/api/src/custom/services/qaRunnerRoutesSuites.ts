import {
  isQaCaseCreatePayloadAdmin,
  isQaCaseMappingPayload,
  isQaCaseUpdatePayloadAdmin,
  isQaSuiteCreatePayload,
  isQaSuiteLifecyclePayload,
  isQaSuiteUpdatePayload,
} from "./qaRunnerPayloadValidators";
import { getActorId, type QaRunnerRouteDeps } from "./qaRunnerRouterShared";

export const registerQaRunnerSuiteRoutes = ({ router, context, service, aiEnabled, playwrightUiEnabled }: QaRunnerRouteDeps): void => {
  router.get("/suites", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.listSuites() });
  });

  router.get("/suites/files", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.listSuiteFiles() });
  });

  router.get("/suites/validation", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.getMarkdownValidationReport() });
  });

  router.get("/runtime", context.guards.permission("qa:list"), (_req, res) => {
    res.json({ data: service.getRuntimeStatus({ aiEnabled, playwrightUiEnabled }) });
  });

  router.get("/suites/archived", context.guards.permission("qa:admin"), (_req, res) => {
    res.json({ data: service.listArchivedSuites() });
  });

  router.post(
    "/suites",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteCreatePayload, {
      code: "qa_suite_create_payload_invalid",
      message: "Invalid suite payload. name is required.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as any;
        const created = service.createSuiteAdmin({
          name: payload.name,
          description: payload.description,
          status: payload.status,
          createdByUserId: getActorId(req),
        });
        res.status(201).json({ data: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create QA suite";
        if (message === "qa_suite_name_required") {
          res.status(400).json({ error: "Suite name is required" });
          return;
        }
        res.status(500).json({ error: "Failed to create QA suite" });
      }
    },
  );

  router.put(
    "/suites/:suiteId",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteUpdatePayload, {
      code: "qa_suite_update_payload_invalid",
      message: "Invalid suite update payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const suiteId = String(req.params.suiteId ?? "").trim();
      if (!suiteId) {
        res.status(400).json({ error: "Suite id is required" });
        return;
      }
      try {
        const payload = req.body as any;
        const updated = service.updateSuiteAdmin({
          suiteId,
          name: payload.name,
          description: payload.description,
          status: payload.status,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update QA suite";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed suites are read-only. Edit the source markdown file." });
          return;
        }
        if (message === "qa_suite_name_required") {
          res.status(400).json({ error: "Suite name is required" });
          return;
        }
        res.status(500).json({ error: "Failed to update QA suite" });
      }
    },
  );

  router.get("/suites/:suiteId/cases", context.guards.permission("qa:list"), (req, res) => {
    const suiteId = String(req.params.suiteId ?? "").trim();
    if (!suiteId) {
      res.status(400).json({ error: "Suite id is required" });
      return;
    }
    res.json({ data: service.listCasesForSuite(suiteId) });
  });

  router.post(
    "/cases",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaCaseCreatePayloadAdmin, {
      code: "qa_case_create_payload_invalid",
      message: "Invalid case payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      try {
        const payload = req.body as any;
        const created = service.createCaseAdmin({
          suiteId: payload.suiteId,
          title: payload.title,
          useCase: payload.useCase,
          expectedResult: payload.expectedResult,
          priority: payload.priority,
          tags: payload.tags,
          playwrightMap: payload.playwrightMap,
          orderIndex: payload.orderIndex,
          steps: (payload.steps ?? []).map((step: any) => ({
            text: step.text,
            expectedStepResult: step.expectedStepResult,
          })),
          createdByUserId: getActorId(req),
        });
        res.status(201).json({ data: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create QA case";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed suites are read-only. Edit the source markdown file." });
          return;
        }
        if (message === "qa_case_required_fields_missing") {
          res.status(400).json({ error: "title, useCase and expectedResult are required" });
          return;
        }
        res.status(500).json({ error: "Failed to create QA case" });
      }
    },
  );

  router.put(
    "/cases/:caseId",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaCaseUpdatePayloadAdmin, {
      code: "qa_case_update_admin_payload_invalid",
      message: "Invalid case update payload.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const caseId = String(req.params.caseId ?? "").trim();
      if (!caseId) {
        res.status(400).json({ error: "Case id is required" });
        return;
      }
      try {
        const payload = req.body as any;
        const updated = service.updateCaseAdmin({
          caseId,
          title: payload.title,
          useCase: payload.useCase,
          expectedResult: payload.expectedResult,
          priority: payload.priority,
          tags: payload.tags,
          orderIndex: payload.orderIndex,
          steps: payload.steps,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update QA case";
        if (message === "qa_case_not_found") {
          res.status(404).json({ error: "QA case not found" });
          return;
        }
        if (message === "qa_case_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed cases are read-only. Edit the source markdown file." });
          return;
        }
        if (message === "qa_case_required_fields_missing") {
          res.status(400).json({ error: "title, useCase and expectedResult are required" });
          return;
        }
        res.status(500).json({ error: "Failed to update QA case" });
      }
    },
  );

  router.put(
    "/cases/:caseId/mapping",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaCaseMappingPayload, {
      code: "qa_case_mapping_payload_invalid",
      message: "Invalid case mapping payload. playwrightMap object is required.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const caseId = String(req.params.caseId ?? "").trim();
      if (!caseId) {
        res.status(400).json({ error: "Case id is required" });
        return;
      }
      try {
        const payload = req.body as any;
        const updated = service.updateCaseMappingAdmin({
          caseId,
          playwrightMap: payload.playwrightMap,
          updatedByUserId: getActorId(req),
        });
        res.json({ data: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to update QA case mapping";
        if (message === "qa_case_not_found") {
          res.status(404).json({ error: "QA case not found" });
          return;
        }
        if (message === "qa_case_markdown_read_only") {
          res.status(409).json({ error: "Markdown-backed cases are read-only. Edit the source markdown file." });
          return;
        }
        res.status(500).json({ error: "Failed to update QA case mapping" });
      }
    },
  );

  router.post("/suites/:suiteId/duplicate", context.guards.permission("qa:execute"), (req, res) => {
    const suiteId = String(req.params.suiteId ?? "").trim();
    if (!suiteId) {
      res.status(400).json({ error: "Suite id is required" });
      return;
    }
    try {
      const duplicated = service.duplicateSuite({
        suiteId,
        actorUserId: getActorId(req),
      });
      res.status(201).json({ data: duplicated });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to duplicate suite";
      if (message === "qa_suite_not_found") {
        res.status(404).json({ error: "QA suite not found" });
        return;
      }
      if (message === "qa_suite_source_unreadable") {
        res.status(409).json({ error: "Suite source file could not be read for duplication" });
        return;
      }
      if (message === "qa_markdown_file_locked" || message.includes("EEXIST")) {
        res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
        return;
      }
      res.status(500).json({ error: "Failed to duplicate QA suite" });
    }
  });

  router.post(
    "/suites/:suiteId/archive",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteLifecyclePayload, {
      code: "qa_suite_archive_payload_invalid",
      message: "Invalid archive payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      const suiteId = String(req.params.suiteId ?? "").trim();
      if (!suiteId) {
        res.status(400).json({ error: "Suite id is required" });
        return;
      }
      try {
        const payload = (req.body ?? {}) as any;
        const result = service.archiveSuite({
          suiteId,
          actorUserId: getActorId(req),
          reason: payload.reason,
        });
        res.status(200).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to archive suite";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_not_markdown_backed") {
          res.status(409).json({ error: "Only markdown-backed suites can be archived" });
          return;
        }
        if (message === "qa_suite_active_run_exists") {
          res.status(409).json({ error: "Cannot archive suite with active runs" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to archive QA suite" });
      }
    },
  );

  router.post(
    "/suites/:suiteId/delete",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteLifecyclePayload, {
      code: "qa_suite_delete_payload_invalid",
      message: "Invalid delete payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      const suiteId = String(req.params.suiteId ?? "").trim();
      if (!suiteId) {
        res.status(400).json({ error: "Suite id is required" });
        return;
      }
      try {
        const payload = (req.body ?? {}) as any;
        const result = service.deleteSuite({
          suiteId,
          actorUserId: getActorId(req),
          reason: payload.reason,
        });
        res.status(200).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to delete suite";
        if (message === "qa_suite_not_found") {
          res.status(404).json({ error: "QA suite not found" });
          return;
        }
        if (message === "qa_suite_not_markdown_backed") {
          res.status(409).json({ error: "Only markdown-backed suites can be deleted from file source" });
          return;
        }
        if (message === "qa_suite_active_run_exists") {
          res.status(409).json({ error: "Cannot delete suite with active runs" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to delete QA suite" });
      }
    },
  );

  router.post(
    "/suites/restore",
    context.guards.permission("qa:admin"),
    context.validateBody(isQaSuiteLifecyclePayload, {
      code: "qa_suite_restore_payload_invalid",
      message: "Invalid restore payload. fileName is required.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      const payload = (req.body ?? {}) as any;
      const fileName = (payload.fileName ?? "").trim();
      if (!fileName) {
        res.status(400).json({ error: "Archived file name is required" });
        return;
      }
      try {
        const result = service.restoreArchivedSuite({
          fileName,
          actorUserId: getActorId(req),
          reason: payload.reason,
        });
        res.status(200).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to restore archived suite";
        if (message === "qa_archived_file_invalid") {
          res.status(400).json({ error: "Invalid archived file name" });
          return;
        }
        if (message === "qa_archived_file_not_found") {
          res.status(404).json({ error: "Archived suite file not found" });
          return;
        }
        if (message === "qa_markdown_file_locked") {
          res.status(409).json({ error: "Markdown suite file is busy. Please retry." });
          return;
        }
        res.status(500).json({ error: "Failed to restore archived QA suite" });
      }
    },
  );
};
