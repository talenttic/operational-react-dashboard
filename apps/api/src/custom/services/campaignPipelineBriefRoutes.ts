import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asString } from "./campaignPipelinesPrimitives";

type BriefRoutesStoreRecord = Record<string, unknown>;

type BriefRoutesStore = {
  createValidatedBrief: (input: {
    profileId: string;
    payload: unknown;
  }) => (BriefRoutesStoreRecord & { status: string }) | null;
  getBrief: (briefId: string) => BriefRoutesStoreRecord | null;
  generateConcept: (input: {
    briefId: string;
  }) => BriefRoutesStoreRecord | { error: "brief_not_found" | "brief_not_ready" };
  getLatestConcept: (briefId: string) => BriefRoutesStoreRecord | null;
  applyConceptFeedback: (input: {
    briefId: string;
    decision: "approve" | "amend";
    notes?: string | null;
  }) => BriefRoutesStoreRecord | { error: "brief_not_found" | "concept_not_found" };
  listTrelloUpdates: (briefId: string) => BriefRoutesStoreRecord[];
  syncPendingTrelloUpdates: (briefId: string) => BriefRoutesStoreRecord;
};

export const registerCampaignPipelineBriefRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: BriefRoutesStore;
}): void => {
  const { router, context, store } = input;

  router.post("/briefs/validate", context.guards.permission("campaign:create"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const payload = req.body?.payload ?? req.body;
    const validated = store.createValidatedBrief({ profileId, payload });
    if (!validated) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    res.status(validated.status === "validated" ? 201 : 202).json({ ok: true, data: validated });
  });

  router.get("/briefs/:id", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const brief = store.getBrief(id);
    if (!brief) {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }
    res.json({ ok: true, data: brief });
  });

  router.post("/briefs/:id/concept/generate", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const generated = store.generateConcept({ briefId });
    if ("error" in generated) {
      if (generated.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      res.status(409).json({
        ok: false,
        error: "brief_not_ready",
        message: "Brief must be in validated/concept_approved before concept generation",
      });
      return;
    }
    res.status(201).json({ ok: true, data: generated });
  });

  router.get("/briefs/:id/concept", context.guards.permission("campaign:list"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const concept = store.getLatestConcept(briefId);
    if (!concept) {
      res.status(404).json({ ok: false, error: "concept_not_found", message: "Concept not found" });
      return;
    }
    res.json({ ok: true, data: concept });
  });

  router.post("/briefs/:id/concept/feedback", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const decision = asString(req.body?.decision);
    if (decision !== "approve" && decision !== "amend") {
      res.status(400).json({ ok: false, error: "decision_invalid", message: "decision must be approve or amend" });
      return;
    }
    const decided = store.applyConceptFeedback({
      briefId,
      decision,
      notes: asString(req.body?.notes),
    });
    if ("error" in decided) {
      if (decided.error === "brief_not_found") {
        res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
        return;
      }
      res.status(404).json({ ok: false, error: "concept_not_found", message: "Draft concept not found" });
      return;
    }
    res.json({ ok: true, data: decided });
  });

  router.get("/briefs/:id/trello/updates", context.guards.permission("campaign:list"), (req, res) => {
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
    res.json({ ok: true, data: store.listTrelloUpdates(briefId) });
  });

  router.post("/briefs/:id/trello/sync", context.guards.permission("campaign:update"), (req, res) => {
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
    const synced = store.syncPendingTrelloUpdates(briefId);
    res.json({ ok: true, data: synced });
  });
};
