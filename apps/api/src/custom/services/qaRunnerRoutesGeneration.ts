import { asTestType } from "./qaRunnerPrimitives";
import {
  isQaApplyIntelligentFixPayload,
  isQaAutomationRunPayload,
  isQaGeneratePayload,
  isQaIntelligentFixesPayload,
  isQaIntelligentReviewPayload,
  isQaLoadExistingTestsPayload,
  isQaRetestIntelligentFixPayload,
  isQaTestsLoadPayload,
} from "./qaRunnerPayloadValidators";
import { getActorId, type QaRunnerRouteDeps } from "./qaRunnerRouterShared";

export const registerQaRunnerGenerationRoutes = ({ router, context, service, aiEnabled }: QaRunnerRouteDeps): void => {
  router.post(
    "/generate",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaGeneratePayload, {
      code: "qa_generate_payload_invalid",
      message: "Invalid generation payload. Expected prompt and optional context scope.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const contextScope = payload.context ?? {};
        const job = service.createGenerationJob({
          requestedByUserId: getActorId(req),
          prompt: payload.prompt.trim(),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item: unknown) => asTestType(item))
            .filter((item: unknown): item is NonNullable<typeof item> => item !== null),
          scope: {
            pluginIds: (contextScope.pluginIds ?? []).map((item: string) => item.trim()).filter(Boolean),
            routes: (contextScope.routes ?? []).map((item: string) => item.trim()).filter(Boolean),
          },
        });
        res.status(201).json({ data: job });
      } catch {
        res.status(500).json({ error: "Failed to create QA generation job" });
      }
    },
  );

  router.get("/generate/:jobId", context.guards.permission("qa:generate"), (req, res) => {
    if (!aiEnabled) {
      res.status(404).json({ error: "QA AI mode is disabled." });
      return;
    }
    try {
      const job = service.getGenerationJob(String(req.params.jobId ?? ""));
      res.json({ data: job });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch generation job";
      if (message === "qa_generation_job_not_found") {
        res.status(404).json({ error: "QA generation job not found" });
        return;
      }
      res.status(500).json({ error: "Failed to fetch QA generation job" });
    }
  });

  router.post(
    "/generate/tests",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaGeneratePayload, {
      code: "qa_generate_tests_payload_invalid",
      message: "Invalid generate tests payload. Expected prompt, optional testTypes and context scope.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const contextScope = payload.context ?? {};
        const job = service.createGenerationTestsJob({
          requestedByUserId: getActorId(req),
          prompt: payload.prompt.trim(),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item: unknown) => asTestType(item))
            .filter((item: unknown): item is NonNullable<typeof item> => item !== null),
          scope: {
            pluginIds: (contextScope.pluginIds ?? []).map((item: string) => item.trim()).filter(Boolean),
            routes: (contextScope.routes ?? []).map((item: string) => item.trim()).filter(Boolean),
          },
        });
        res.status(201).json({ data: job });
      } catch {
        res.status(500).json({ error: "Failed to generate QA tests" });
      }
    },
  );

  router.post(
    "/tests/load-existing",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaLoadExistingTestsPayload, {
      code: "qa_load_existing_tests_payload_invalid",
      message: "Invalid load existing tests payload.",
      allowUndefinedBody: true,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = (req.body ?? {}) as any;
        const job = service.createExistingTestsGenerationJob({
          requestedByUserId: getActorId(req),
          selectedTestTypes: (payload.testTypes ?? [])
            .map((item: unknown) => asTestType(item))
            .filter((item: unknown): item is NonNullable<typeof item> => item !== null),
          tags: (payload.tags ?? []).map((item: string) => item.trim()).filter(Boolean),
          testDir: payload.testDir?.trim(),
        });
        res.status(201).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load existing tests";
        if (message === "qa_existing_tests_dir_not_found") {
          res.status(404).json({ error: "Existing tests directory not found" });
          return;
        }
        res.status(500).json({ error: "Failed to load existing Playwright tests" });
      }
    },
  );

  router.post(
    "/tests/review-intelligent",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaIntelligentReviewPayload, {
      code: "qa_intelligent_review_payload_invalid",
      message: "Invalid intelligent review payload. Expected generationJobId and optional maxSuggestions.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const job = service.createIntelligentReview({
          generationJobId: payload.generationJobId.trim(),
          requestedByUserId: getActorId(req),
          maxSuggestions: payload.maxSuggestions,
        });
        res.status(201).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to create intelligent review";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_generation_review_not_available") {
          res.status(409).json({ error: "Run load-existing review first before intelligent review" });
          return;
        }
        res.status(500).json({ error: "Failed to create intelligent review" });
      }
    },
  );

  router.post(
    "/tests/suggest-fixes",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaIntelligentFixesPayload, {
      code: "qa_intelligent_fixes_payload_invalid",
      message: "Invalid intelligent fixes payload. Expected generationJobId and optional maxProposals.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const job = service.createIntelligentFixProposals({
          generationJobId: payload.generationJobId.trim(),
          requestedByUserId: getActorId(req),
          maxProposals: payload.maxProposals,
        });
        res.status(201).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to generate intelligent fix proposals";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_intelligent_review_not_available") {
          res.status(409).json({ error: "Run intelligent review first before generating fix proposals" });
          return;
        }
        res.status(500).json({ error: "Failed to generate intelligent fix proposals" });
      }
    },
  );

  router.post(
    "/tests/apply-fix",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaApplyIntelligentFixPayload, {
      code: "qa_apply_intelligent_fix_payload_invalid",
      message: "Invalid apply fix payload. Expected generationJobId and proposalId.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const job = service.applyIntelligentFixProposal({
          generationJobId: payload.generationJobId.trim(),
          proposalId: payload.proposalId.trim(),
          requestedByUserId: getActorId(req),
        });
        res.status(200).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to apply intelligent fix proposal";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_found") {
          res.status(404).json({ error: "QA intelligent fix proposal not found" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_supported") {
          res.status(409).json({ error: "Only safe selector-stability test fixes can be auto-applied currently" });
          return;
        }
        res.status(500).json({ error: "Failed to apply intelligent fix proposal" });
      }
    },
  );

  router.post(
    "/tests/retest-fix",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaRetestIntelligentFixPayload, {
      code: "qa_retest_intelligent_fix_payload_invalid",
      message: "Invalid retest fix payload. Expected generationJobId and proposalId.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const job = service.retestIntelligentFixProposal({
          generationJobId: payload.generationJobId.trim(),
          proposalId: payload.proposalId.trim(),
          requestedByUserId: getActorId(req),
        });
        res.status(200).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to retest intelligent fix proposal";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_found") {
          res.status(404).json({ error: "QA intelligent fix proposal not found" });
          return;
        }
        if (message === "qa_intelligent_fix_proposal_not_applied") {
          res.status(409).json({ error: "Apply the proposal before retesting it" });
          return;
        }
        res.status(500).json({ error: "Failed to retest intelligent fix proposal" });
      }
    },
  );

  router.post(
    "/tests/automation/run",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaAutomationRunPayload, {
      code: "qa_automation_run_payload_invalid",
      message: "Invalid automation payload. Expected generationJobId, strategy, and optional maxIterations.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const job = service.runAutomationStrategy({
          generationJobId: payload.generationJobId.trim(),
          strategy: payload.strategy,
          maxIterations: payload.maxIterations,
          requestedByUserId: getActorId(req),
        });
        res.status(200).json({ data: job });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to run QA automation strategy";
        if (message === "qa_generation_job_not_found") {
          res.status(404).json({ error: "QA generation job not found" });
          return;
        }
        if (message === "qa_generation_job_not_ready") {
          res.status(409).json({ error: "QA generation job is not ready" });
          return;
        }
        if (message === "qa_generation_review_not_available") {
          res.status(409).json({ error: "Load existing tests first so baseline review data is available for automation." });
          return;
        }
        res.status(500).json({ error: "Failed to run QA automation strategy" });
      }
    },
  );

  router.post(
    "/tests/load",
    context.guards.permission("qa:generate"),
    context.validateBody(isQaTestsLoadPayload, {
      code: "qa_tests_load_payload_invalid",
      message: "Invalid tests load payload. Expected generationJobId and optional runId.",
      allowUndefinedBody: false,
    }),
    (req, res) => {
      if (!aiEnabled) {
        res.status(404).json({ error: "QA AI mode is disabled." });
        return;
      }
      try {
        const payload = req.body as any;
        const result = service.loadGeneratedTests({
          generationJobId: payload.generationJobId.trim(),
          runId: payload.runId?.trim() || undefined,
          loadedByUserId: getActorId(req),
        });
        res.status(201).json({ data: result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load generated tests";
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
        res.status(500).json({ error: "Failed to load generated tests" });
      }
    },
  );
};
