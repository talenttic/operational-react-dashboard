import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asRecord } from "./campaignPipelinesPrimitives";

type SignalEvaluationResult = {
  reasonCode: string;
  [key: string]: unknown;
};

type SignalsRoutesStore = {
  evaluateSignals: (input: {
    briefId: string;
    signals: Array<{
      type: string;
      key: string;
      value: string;
    }>;
  }) => SignalEvaluationResult;
};

export const registerCampaignPipelineSignalsRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: SignalsRoutesStore;
}): void => {
  const { router, context, store } = input;

  router.post("/briefs/:id/signals/evaluate", context.guards.permission("campaign:update"), (req, res) => {
    const briefId = String(req.params.id ?? "").trim();
    if (!briefId) {
      res.status(400).json({ ok: false, error: "brief_id_required", message: "brief id is required" });
      return;
    }
    const signalItems = Array.isArray(req.body?.signals) ? req.body.signals : [];
    const signals = signalItems.map((item: unknown) => {
      const row = asRecord(item) ?? {};
      return {
        type: String(row.type ?? ""),
        key: String(row.key ?? ""),
        value: String(row.value ?? ""),
      };
    });

    const evaluated = store.evaluateSignals({ briefId, signals });
    if (evaluated.reasonCode === "brief_not_found") {
      res.status(404).json({ ok: false, error: "brief_not_found", message: "Campaign brief not found" });
      return;
    }

    res.json({ ok: true, data: evaluated });
  });
};
