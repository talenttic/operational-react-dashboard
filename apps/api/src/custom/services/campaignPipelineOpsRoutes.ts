import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asString } from "./campaignPipelinesPrimitives";
import type { CampaignContractRefs } from "./campaignPipelineContracts";

type OpsRoutesStore = {
  testConnector: (provider: string) => Record<string, unknown>;
  previewTrelloPayload: (trelloEvent: unknown) => Record<string, unknown>;
  getDashboardSummary: () => Record<string, unknown>;
  getSystemHealth: () => Record<string, unknown>;
  ingestTrelloBrief: (input: {
    profileId: string;
    trelloEvent: unknown;
    idempotencyKey: string | null;
    sourceRef: string | null;
  }) =>
    | {
        replayed: boolean;
        idempotencyKey: string;
        brief: Record<string, unknown>;
      }
    | { error: "profile_not_found" };
  getTrelloPollerState: (profileId: string) => Record<string, unknown>;
  pollTrelloIngest: (input: {
    profileId: string;
    events: unknown[];
    cursor: string | null;
  }) => Record<string, unknown> | { error: "profile_not_found" };
};

export const registerCampaignPipelineOpsRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: OpsRoutesStore;
  campaignContractRefs: CampaignContractRefs;
}): void => {
  const { router, context, store, campaignContractRefs } = input;

  router.post("/connectors/:provider/test", context.guards.permission("campaign:update"), (req, res) => {
    const provider = String(req.params.provider ?? "").trim();
    if (!provider) {
      res.status(400).json({ ok: false, error: "provider_required", message: "provider is required" });
      return;
    }
    res.json({ ok: true, data: store.testConnector(provider) });
  });

  router.post("/connectors/trello/preview", context.guards.permission("campaign:update"), (req, res) => {
    const trelloEvent = req.body?.trelloEvent ?? req.body;
    res.json({
      ok: true,
      data: {
        preview: store.previewTrelloPayload(trelloEvent),
      },
    });
  });

  router.get("/dashboard/summary", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({ ok: true, data: store.getDashboardSummary() });
  });

  router.get("/health", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({
      ok: true,
      data: store.getSystemHealth(),
      contract: {
        action: campaignContractRefs.actions.dispatchProduction,
      },
    });
  });

  router.post("/ingest/trello", context.guards.permission("campaign:create"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const idempotencyKey = asString(req.body?.idempotencyKey) ?? asString(req.headers["x-idempotency-key"]);
    const sourceRef = asString(req.body?.sourceRef);
    const trelloEvent = req.body?.trelloEvent ?? req.body;

    const ingested = store.ingestTrelloBrief({
      profileId,
      trelloEvent,
      idempotencyKey,
      sourceRef,
    });
    if ("error" in ingested) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }

    res.status(ingested.replayed ? 200 : 202).json({
      ok: true,
      data: {
        replayed: ingested.replayed,
        idempotencyKey: ingested.idempotencyKey,
        brief: ingested.brief,
      },
      contract: {
        trigger: campaignContractRefs.triggers.trelloWebhook,
      },
    });
  });

  router.get("/ingest/trello/poll/state", context.guards.permission("campaign:list"), (req, res) => {
    const profileId = asString(req.query.profileId) ?? "arc_default";
    const state = store.getTrelloPollerState(profileId);
    res.json({ ok: true, data: state });
  });

  router.post("/ingest/trello/poll", context.guards.permission("campaign:update"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const events = Array.isArray(req.body?.events) ? req.body.events : [];
    const cursor = asString(req.body?.cursor);
    const polled = store.pollTrelloIngest({
      profileId,
      events,
      cursor,
    });
    if ("error" in polled) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    res.status(202).json({
      ok: true,
      data: polled,
      contract: {
        trigger: campaignContractRefs.triggers.trelloPoll,
      },
    });
  });
};
