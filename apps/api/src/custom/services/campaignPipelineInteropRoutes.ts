import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asRecord, asString } from "./campaignPipelinesPrimitives";

type CampaignWorkflowTriggerType = "manual" | "webhook" | "cron";

type InteropRoutesStore = {
  dispatchExternalOrchestratorRun: (input: {
    executorId: string;
    workflowId: string;
    triggerType: CampaignWorkflowTriggerType;
    correlationId: string;
    payload: Record<string, unknown>;
    dispatchPayload: Record<string, unknown>;
    requestedByUserId: string;
  }) =>
    | {
        execution: Record<string, unknown>;
        interopDispatch: {
          dispatchId: string;
          executorId: string;
          contractVersion: string;
          callback: { method: string; endpoint: string; requiredFields: string[] };
          run: { workflowId: string; executionId: string; correlationId: string; status: string };
          payload: Record<string, unknown>;
        };
      }
    | { error: "workflow_not_found" | "correlation_id_required" };
  reconcileExternalOrchestratorCallback: (input: {
    executorId: string;
    executionId: string;
    correlationId: string;
    callbackStatus: "acknowledged" | "succeeded" | "failed" | "paused";
    callbackEventType: string;
    callbackPayload: Record<string, unknown>;
    reconciledByUserId: string;
  }) =>
    | {
        executionId: string;
        workflowId: string;
        correlationId: string;
        callbackStatus: "acknowledged" | "succeeded" | "failed" | "paused";
        callbackEventType: string;
      }
    | { error: "execution_not_found" | "correlation_mismatch" };
};

const getActorId = (req: any): string => {
  const authUser = req?.authUser as { id?: unknown } | undefined;
  return typeof authUser?.id === "string" && authUser.id.trim() ? authUser.id : "system";
};

export const registerCampaignPipelineInteropRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: InteropRoutesStore;
}): void => {
  const { router, context, store } = input;

  router.get("/interop/contracts", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({
      ok: true,
      data: {
        version: "1.0.0",
        dispatch: {
          method: "POST",
          path: "/plugin/campaign-pipelines/interop/executors/:executorId/dispatch",
          requiredFields: ["workflowId", "triggerType", "correlationId", "payload"],
        },
        callback: {
          method: "POST",
          path: "/plugin/campaign-pipelines/interop/executors/:executorId/callback",
          requiredFields: ["executionId", "correlationId", "callbackStatus", "callbackEventType", "callbackPayload"],
        },
      },
    });
  });

  router.post("/interop/executors/:executorId/dispatch", context.guards.permission("campaign:update"), (req, res) => {
    const executorId = String(req.params.executorId ?? "").trim();
    if (!executorId) {
      res.status(400).json({ ok: false, error: "executor_id_required", message: "executorId is required" });
      return;
    }
    const workflowId = String(req.body?.workflowId ?? "").trim();
    if (!workflowId) {
      res.status(400).json({ ok: false, error: "workflow_id_required", message: "workflowId is required" });
      return;
    }
    const triggerTypeRaw = asString(req.body?.triggerType)?.toLowerCase();
    const triggerType: CampaignWorkflowTriggerType =
      triggerTypeRaw === "webhook" || triggerTypeRaw === "cron" || triggerTypeRaw === "manual"
        ? triggerTypeRaw
        : "manual";
    const correlationId = asString(req.body?.correlationId) ?? "";
    const payload = asRecord(req.body?.payload) ?? {};
    const dispatchPayload = asRecord(req.body?.dispatchPayload) ?? {};

    const result = store.dispatchExternalOrchestratorRun({
      executorId,
      workflowId,
      triggerType,
      correlationId,
      payload,
      dispatchPayload,
      requestedByUserId: getActorId(req),
    });
    if ("error" in result) {
      if (result.error === "workflow_not_found") {
        res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
        return;
      }
      res.status(400).json({ ok: false, error: "correlation_id_required", message: "correlationId is required" });
      return;
    }

    res.status(202).json({
      ok: true,
      data: result,
    });
  });

  router.post("/interop/executors/:executorId/callback", context.guards.permission("campaign:update"), (req, res) => {
    const executorId = String(req.params.executorId ?? "").trim();
    if (!executorId) {
      res.status(400).json({ ok: false, error: "executor_id_required", message: "executorId is required" });
      return;
    }
    const executionId = asString(req.body?.executionId) ?? "";
    const correlationId = asString(req.body?.correlationId) ?? "";
    const callbackStatusRaw = asString(req.body?.callbackStatus)?.toLowerCase();
    const callbackStatus: "acknowledged" | "succeeded" | "failed" | "paused" | null =
      callbackStatusRaw === "acknowledged" ||
      callbackStatusRaw === "succeeded" ||
      callbackStatusRaw === "failed" ||
      callbackStatusRaw === "paused"
        ? callbackStatusRaw
        : null;
    const callbackEventType = asString(req.body?.callbackEventType) ?? "";
    const callbackPayload = asRecord(req.body?.callbackPayload) ?? {};

    if (!executionId || !correlationId || !callbackStatus || !callbackEventType) {
      res.status(400).json({
        ok: false,
        error: "callback_payload_invalid",
        message: "executionId, correlationId, callbackStatus, and callbackEventType are required.",
      });
      return;
    }

    const result = store.reconcileExternalOrchestratorCallback({
      executorId,
      executionId,
      correlationId,
      callbackStatus,
      callbackEventType,
      callbackPayload,
      reconciledByUserId: getActorId(req),
    });
    if ("error" in result) {
      if (result.error === "execution_not_found") {
        res.status(404).json({ ok: false, error: "execution_not_found", message: "Campaign execution not found" });
        return;
      }
      res.status(409).json({ ok: false, error: "correlation_mismatch", message: "Correlation ID does not match run record" });
      return;
    }

    res.json({ ok: true, data: result });
  });
};
