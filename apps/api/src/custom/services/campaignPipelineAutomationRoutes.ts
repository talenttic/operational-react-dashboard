import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asBoolean, asFiniteNumber, asString } from "./campaignPipelinesPrimitives";

type AutomationRoutesRecord = Record<string, unknown>;

type AutomationWorkerConfig = {
  id: string;
  profileId: string;
  enabled: boolean;
  intervalMs: number;
  autoConceptApprove: boolean;
  autoQaApprove: boolean;
  lastRunAt: string | null;
  updatedAt: string;
};

type AutomationPlanResult = {
  status: string;
  [key: string]: unknown;
};

type AutomationRunResult = {
  finalStatus: string;
  [key: string]: unknown;
};

type AutomationRoutesStore = {
  planAutomationForBrief: (input: {
    briefId: string;
    autoConceptApprove?: boolean;
    autoQaApprove?: boolean;
  }) => AutomationPlanResult;
  runAutomationForBrief: (input: {
    briefId: string;
    autoConceptApprove?: boolean;
    autoQaApprove?: boolean;
  }) => AutomationRunResult;
  getBrief: (briefId: string) => AutomationRoutesRecord | null;
  listAutomationRuns: (briefId: string, limit?: number) => AutomationRoutesRecord[];
  runAutomationWorkerTick: (input: {
    profileId: string;
    limit?: number;
    autoConceptApprove?: boolean;
    autoQaApprove?: boolean;
  }) => AutomationRoutesRecord;
  getWorkerConfig: () => AutomationWorkerConfig;
  updateWorkerConfig: (input: {
    enabled?: boolean;
    intervalMs?: number;
    profileId?: string;
    autoConceptApprove?: boolean;
    autoQaApprove?: boolean;
  }) => AutomationWorkerConfig;
  runWorkerIfDue: (input?: { force?: boolean }) => AutomationRoutesRecord;
};

export const registerCampaignPipelineAutomationRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: AutomationRoutesStore;
}): void => {
  const { router, context, store } = input;

  router.get("/automation/briefs/:id/plan", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const autoConceptApprove = req.query.autoConceptApprove === "true";
    const autoQaApprove = req.query.autoQaApprove === "true";
    const plan = store.planAutomationForBrief({ briefId, autoConceptApprove, autoQaApprove });
    if (plan.status === "not_found") {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    res.json({ ok: true, data: plan });
  });

  router.post("/automation/briefs/:id/run", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const run = store.runAutomationForBrief({
      briefId,
      autoConceptApprove: req.body?.autoConceptApprove !== false,
      autoQaApprove: req.body?.autoQaApprove === true,
    });
    if (run.finalStatus === "not_found") {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    res.json({ ok: true, data: run });
  });

  router.get("/automation/briefs/:id/runs", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const brief = store.getBrief(briefId);
    if (!brief) {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    const limit = Number(req.query.limit ?? 20);
    res.json({ ok: true, data: store.listAutomationRuns(briefId, Number.isFinite(limit) ? limit : 20) });
  });

  router.post("/automation/worker/tick", context.guards.permission("campaign:update"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const limit = Number(req.body?.limit ?? 20);
    const result = store.runAutomationWorkerTick({
      profileId,
      limit: Number.isFinite(limit) ? limit : 20,
      autoConceptApprove: req.body?.autoConceptApprove !== false,
      autoQaApprove: req.body?.autoQaApprove === true,
    });
    res.json({ ok: true, data: result });
  });

  router.get("/automation/worker/config", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({ ok: true, data: store.getWorkerConfig() });
  });

  router.put("/automation/worker/config", context.guards.permission("campaign:update"), (req, res) => {
    const updated = store.updateWorkerConfig({
      enabled: asBoolean(req.body?.enabled) ?? undefined,
      intervalMs: asFiniteNumber(req.body?.intervalMs) ?? undefined,
      profileId: asString(req.body?.profileId) ?? undefined,
      autoConceptApprove: asBoolean(req.body?.autoConceptApprove) ?? undefined,
      autoQaApprove: asBoolean(req.body?.autoQaApprove) ?? undefined,
    });
    res.json({ ok: true, data: updated });
  });

  router.post("/automation/worker/run-due", context.guards.permission("campaign:update"), (req, res) => {
    const result = store.runWorkerIfDue({
      force: req.body?.force === true,
    });
    res.json({ ok: true, data: result });
  });
};
