import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asRecord, asString } from "./campaignPipelinesPrimitives";
import type { CampaignContractRefs } from "./campaignPipelineContracts";

type CampaignWorkflowTriggerType = "manual" | "webhook" | "cron";
type WorkflowRoutesRecord = Record<string, unknown>;

type WorkflowRoutesStore = {
  listWorkflows: (profileId: string | null) => WorkflowRoutesRecord[];
  createWorkflow: (input: Record<string, unknown>) => WorkflowRoutesRecord | { error: "profile_not_found" | "name_required" };
  updateWorkflow: (
    workflowId: string,
    input: Record<string, unknown>,
  ) => WorkflowRoutesRecord | { error: "workflow_not_found" | "profile_not_found" | "name_required" };
  deleteWorkflow: (workflowId: string) => boolean;
  getWorkflowIntegrations: (workflowId: string) => WorkflowRoutesRecord | { error: "workflow_not_found" };
  updateWorkflowIntegrations: (
    workflowId: string,
    input: Record<string, unknown>,
  ) => WorkflowRoutesRecord | { error: "workflow_not_found" };
  runWorkflowExecution: (input: {
    workflowId: string;
    triggerType: CampaignWorkflowTriggerType;
    payload: Record<string, unknown>;
  }) => WorkflowRoutesRecord | { error: "workflow_not_found" };
  retryWorkflowExecution: (input: {
    workflowId: string;
    executionId: string;
    mode: "retry" | "resume";
  }) => WorkflowRoutesRecord | { error: "workflow_not_found" | "execution_not_found" };
  listWorkflowExecutions: (workflowId: string, limit: number) => WorkflowRoutesRecord[] | { error: "workflow_not_found" };
  listWorkflowEvents: (workflowId: string, limit: number) => WorkflowRoutesRecord[] | { error: "workflow_not_found" };
};

export const registerCampaignPipelineWorkflowRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: WorkflowRoutesStore;
  campaignContractRefs: CampaignContractRefs;
}): void => {
  const { router, context, store, campaignContractRefs } = input;

  router.get("/workflows", context.guards.permission("campaign:list"), (req, res) => {
    const profileId = asString(req.query.profileId);
    res.json({ ok: true, data: store.listWorkflows(profileId) });
  });

  router.post("/workflows", context.guards.permission("campaign:create"), (req, res) => {
    const created = store.createWorkflow((req.body ?? {}) as Record<string, unknown>);
    if ("error" in created) {
      if (created.error === "profile_not_found") {
        res.status(404).json({ ok: false, error: created.error, message: "Campaign profile not found" });
        return;
      }
      res.status(400).json({ ok: false, error: created.error, message: "Workflow name is required" });
      return;
    }
    res.status(201).json({ ok: true, data: created });
  });

  router.put("/workflows/:id", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const updated = store.updateWorkflow(id, (req.body ?? {}) as Record<string, unknown>);
    if ("error" in updated) {
      if (updated.error === "workflow_not_found") {
        res.status(404).json({ ok: false, error: updated.error, message: "Campaign workflow not found" });
        return;
      }
      if (updated.error === "profile_not_found") {
        res.status(404).json({ ok: false, error: updated.error, message: "Campaign profile not found" });
        return;
      }
      res.status(400).json({ ok: false, error: updated.error, message: "Workflow name is required" });
      return;
    }
    res.json({ ok: true, data: updated });
  });

  router.delete("/workflows/:id", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const deleted = store.deleteWorkflow(id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({ ok: true, data: { id, deleted: true } });
  });

  router.get("/workflows/:id/integrations", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const integrations = store.getWorkflowIntegrations(id);
    if ("error" in integrations) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: integrations,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.put("/workflows/:id/integrations", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const integrations = store.updateWorkflowIntegrations(id, (req.body ?? {}) as Record<string, unknown>);
    if ("error" in integrations) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: integrations,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.post("/workflows/:id/executions", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const triggerTypeRaw = asString(req.body?.triggerType)?.toLowerCase();
    const triggerType: CampaignWorkflowTriggerType =
      triggerTypeRaw === "webhook" || triggerTypeRaw === "cron" ? triggerTypeRaw : "manual";
    const payload = asRecord(req.body?.payload) ?? {};
    const execution = store.runWorkflowExecution({
      workflowId: id,
      triggerType,
      payload,
    });
    if ("error" in execution) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    const contractTrigger =
      triggerType === "webhook"
        ? campaignContractRefs.triggers.trelloWebhook
        : triggerType === "cron"
          ? campaignContractRefs.triggers.trelloPoll
          : campaignContractRefs.triggers.manualRun;
    res.status(202).json({
      ok: true,
      data: execution,
      contract: {
        trigger: contractTrigger,
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });

  router.post("/workflows/:id/executions/:executionId/retry", context.guards.permission("campaign:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const executionId = String(req.params.executionId ?? "").trim();
    const modeRaw = asString(req.body?.mode)?.toLowerCase();
    const mode: "retry" | "resume" = modeRaw === "resume" ? "resume" : "retry";
    const retried = store.retryWorkflowExecution({
      workflowId: id,
      executionId,
      mode,
    });
    if ("error" in retried) {
      if (retried.error === "workflow_not_found") {
        res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
        return;
      }
      res.status(404).json({ ok: false, error: "execution_not_found", message: "Campaign workflow execution not found" });
      return;
    }
    res.status(202).json({
      ok: true,
      data: retried,
      contract: {
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });

  router.get("/workflows/:id/executions", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const limit = Number(req.query.limit ?? 20);
    const executions = store.listWorkflowExecutions(id, limit);
    if ("error" in executions) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: executions,
      contract: {
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });

  router.get("/workflows/:id/events", context.guards.permission("campaign:list"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const limit = Number(req.query.limit ?? 50);
    const events = store.listWorkflowEvents(id, limit);
    if ("error" in events) {
      res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
      return;
    }
    res.json({
      ok: true,
      data: events,
      contract: {
        action: campaignContractRefs.actions.runAutomation,
      },
    });
  });
};
