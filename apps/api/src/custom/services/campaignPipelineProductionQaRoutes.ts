import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asString } from "./campaignPipelinesPrimitives";

type RoutesRecord = Record<string, unknown>;

type ProductionDispatchResult =
  | RoutesRecord
  | {
      error: "brief_not_found" | "brief_not_ready" | "production_payload_invalid";
      errors?: string[];
    };

type QaCreateResult =
  | RoutesRecord
  | {
      error: "brief_not_found" | "production_job_not_found" | "production_not_ready";
    };

type QaDecisionResult =
  | RoutesRecord
  | {
      error: "brief_not_found" | "qa_review_not_found";
    };

type DistributionPublishResult =
  | RoutesRecord
  | {
      error: "brief_not_found" | "qa_not_ready" | "production_artifacts_missing";
    };

type ProductionQaRoutesStore = {
  dispatchProductionJob: (input: {
    briefId: string;
    payload: unknown;
    executorMode: "desktop_bridge";
  }) => ProductionDispatchResult;
  getProductionJob: (jobId: string) => RoutesRecord | null;
  executeProductionJob: (jobId: string) => RoutesRecord | null;
  createQaReview: (input: { briefId: string; productionJobId?: string }) => QaCreateResult;
  getLatestQaReview: (briefId: string) => RoutesRecord | null;
  decideQaReview: (input: {
    briefId: string;
    decision: "approve" | "rework";
    notes?: string | null;
  }) => QaDecisionResult;
  publishDistribution: (input: {
    briefId: string;
    provider: "canto";
  }) => DistributionPublishResult;
  getLatestDistribution: (briefId: string) => RoutesRecord | null;
};

export const registerCampaignPipelineProductionQaRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: ProductionQaRoutesStore;
}): void => {
  const { router, context, store } = input;

  router.post("/briefs/:id/production/dispatch", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const dispatched = store.dispatchProductionJob({
      briefId,
      payload: req.body?.payload ?? req.body ?? {},
      executorMode: "desktop_bridge",
    });
    if ("error" in dispatched) {
      if (dispatched.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      if (dispatched.error === "brief_not_ready") {
        res.status(409).json({
          ok: false,
          error: "brief_not_ready",
          message: "Brief must be concept_approved before production dispatch",
        });
        return;
      }
      res.status(400).json({
        ok: false,
        error: "production_payload_invalid",
        message: "Production dispatch payload is invalid",
        errors: dispatched.errors ?? [],
      });
      return;
    }
    res.status(202).json({ ok: true, data: dispatched });
  });

  router.get("/production/jobs/:id", context.guards.permission("campaign:list"), (req, res) => {
    const jobId = String(req.params.id ?? "").trim();
    if (!jobId) {
      res.status(400).json({ ok: false, error: "job_id_required", message: "job id is required" });
      return;
    }
    const job = store.getProductionJob(jobId);
    if (!job) {
      res.status(404).json({ ok: false, error: "production_job_not_found", message: "Production job not found" });
      return;
    }
    res.json({ ok: true, data: job });
  });

  router.post("/production/jobs/:id/execute", context.guards.permission("campaign:update"), (req, res) => {
    const jobId = String(req.params.id ?? "").trim();
    if (!jobId) {
      res.status(400).json({ ok: false, error: "job_id_required", message: "job id is required" });
      return;
    }
    const executed = store.executeProductionJob(jobId);
    if (!executed) {
      res.status(404).json({ ok: false, error: "production_job_not_found", message: "Production job not found" });
      return;
    }
    res.json({ ok: true, data: executed });
  });

  router.post("/briefs/:id/qa/review/create", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const productionJobId = asString(req.body?.productionJobId) ?? undefined;
    const created = store.createQaReview({ briefId, productionJobId });
    if ("error" in created) {
      if (created.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      if (created.error === "production_job_not_found") {
        res.status(404).json({ ok: false, error: "production_job_not_found", message: "Production job not found" });
        return;
      }
      res.status(409).json({
        ok: false,
        error: "production_not_ready",
        message: "Production job must be succeeded before QA review",
      });
      return;
    }
    res.status(201).json({ ok: true, data: created });
  });

  router.get("/briefs/:id/qa/review", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const review = store.getLatestQaReview(briefId);
    if (!review) {
      res.status(404).json({ ok: false, error: "qa_review_not_found", message: "QA review not found" });
      return;
    }
    res.json({ ok: true, data: review });
  });

  router.post("/briefs/:id/qa/review/decision", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const decision = asString(req.body?.decision);
    if (decision !== "approve" && decision !== "rework") {
      res.status(400).json({ ok: false, error: "decision_invalid", message: "decision must be approve or rework" });
      return;
    }
    const decided = store.decideQaReview({
      briefId,
      decision,
      notes: asString(req.body?.notes),
    });
    if ("error" in decided) {
      if (decided.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      res.status(404).json({ ok: false, error: "qa_review_not_found", message: "Pending QA review not found" });
      return;
    }
    res.json({ ok: true, data: decided });
  });

  router.post("/briefs/:id/distribution/publish", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const published = store.publishDistribution({
      briefId,
      provider: "canto",
    });
    if ("error" in published) {
      if (published.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      if (published.error === "qa_not_ready") {
        res.status(409).json({
          ok: false,
          error: "qa_not_ready",
          message: "QA must be approved before distribution publish",
        });
        return;
      }
      res.status(409).json({
        ok: false,
        error: "production_artifacts_missing",
        message: "Production artifacts are required before distribution publish",
      });
      return;
    }
    res.status(201).json({ ok: true, data: published });
  });

  router.get("/briefs/:id/distribution", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const distribution = store.getLatestDistribution(briefId);
    if (!distribution) {
      res.status(404).json({ ok: false, error: "distribution_not_found", message: "Distribution not found" });
      return;
    }
    res.json({ ok: true, data: distribution });
  });
};
