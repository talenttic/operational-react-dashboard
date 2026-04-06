import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asRecord, asString } from "./campaignPipelinesPrimitives";
import type { CampaignContractRefs } from "./campaignPipelineContracts";
import {
  campaignPipelineSamples,
  sampleTag,
  type CampaignPipelineSampleDefinition,
  type CampaignWorkflowIntegrationsInput,
} from "./campaignPipelineSamples";

type CampaignWorkflowTriggerType = "manual" | "webhook" | "cron";

type SampleWorkflowRecord = {
  id: string;
  description: string | null;
};

type SampleRoutesStore = {
  listWorkflows: (profileId: string | null) => SampleWorkflowRecord[];
  createWorkflow: (input: {
    profileId?: string | null;
    name?: string | null;
    status?: "active" | "inactive" | null;
    description?: string | null;
    dependencies?: string[];
  }) => SampleWorkflowRecord | { error: "profile_not_found" | "name_required" };
  updateWorkflowIntegrations: (
    workflowId: string,
    input: CampaignWorkflowIntegrationsInput,
  ) => Record<string, unknown> | { error: "workflow_not_found" };
  runWorkflowExecution: (input: {
    workflowId: string;
    triggerType: CampaignWorkflowTriggerType;
    payload: Record<string, unknown>;
  }) => Record<string, unknown> | { error: "workflow_not_found" };
  runWorkflowExecutionWithQa?: (input: {
    workflowId: string;
    triggerType: CampaignWorkflowTriggerType;
    payload: Record<string, unknown>;
    requestedByUserId: string;
    qa: {
      prompt?: string;
      selectedTestTypes?: Array<
        "ui_functional" | "visual_regression" | "accessibility" | "integration_e2e" | "security"
      >;
      scopePluginIds?: string[];
      scopeRoutes?: string[];
    };
  }) =>
    | {
        execution: Record<string, unknown>;
        qa: {
          generationJobId: string;
          loadedCount: number;
          loadedAt: string;
          selectedTestTypes: string[];
          suiteName: string;
        };
      }
    | { error: "workflow_not_found" | "qa_generation_unavailable" };
  listSampleExecutions: (limit: number, sampleId?: string | null) => unknown[];
};

type SamplePresetId = "onboarding" | "incident-response" | "campaign-launch";

const samplePresetToSampleId: Record<SamplePresetId, string> = {
  onboarding: "sample-onboarding-provisioning",
  "incident-response": "sample-incident-recovery",
  "campaign-launch": "sample-campaign-stage-af",
};

const resolvePresetSample = (presetId: string): { presetId: SamplePresetId; sample: CampaignPipelineSampleDefinition } | null => {
  const normalized = presetId.trim().toLowerCase();
  if (normalized !== "onboarding" && normalized !== "incident-response" && normalized !== "campaign-launch") {
    return null;
  }
  const sample = resolveSample(samplePresetToSampleId[normalized]);
  if (!sample) {
    return null;
  }
  return { presetId: normalized, sample };
};

const resolveSample = (id: string): CampaignPipelineSampleDefinition | null => {
  const normalized = id.trim();
  if (!normalized) {
    return null;
  }
  return campaignPipelineSamples.find((sample) => sample.id === normalized) ?? null;
};

const ensureSampleWorkflow = (
  store: SampleRoutesStore,
  sample: CampaignPipelineSampleDefinition,
): { workflow: SampleWorkflowRecord; created: boolean } | { error: "profile_not_found" | "name_required" } => {
  const existing = store
    .listWorkflows(sample.profileId)
    .find((item) => (item.description ?? "").includes(sampleTag(sample.id)));
  if (existing) {
    return { workflow: existing, created: false };
  }

  const created = store.createWorkflow({
    profileId: sample.profileId,
    name: sample.name,
    status: "active",
    description: `${sample.description} ${sampleTag(sample.id)}`,
    dependencies: sample.dependencies,
  });
  if ("error" in created) {
    return created;
  }
  return { workflow: created, created: true };
};

const mergeSampleIntegrations = (
  base: CampaignWorkflowIntegrationsInput,
  overrides: unknown,
): CampaignWorkflowIntegrationsInput => {
  const parsed = asRecord(overrides);
  if (!parsed) {
    return base;
  }
  return {
    webhook: Object.prototype.hasOwnProperty.call(parsed, "webhook")
      ? asRecord(parsed.webhook)
      : base.webhook,
    notifications: Object.prototype.hasOwnProperty.call(parsed, "notifications")
      ? asRecord(parsed.notifications)
      : base.notifications,
    cron: Object.prototype.hasOwnProperty.call(parsed, "cron")
      ? asRecord(parsed.cron)
      : base.cron,
    approval: Object.prototype.hasOwnProperty.call(parsed, "approval")
      ? asRecord(parsed.approval)
      : base.approval,
    rules: Object.prototype.hasOwnProperty.call(parsed, "rules")
      ? asRecord(parsed.rules)
      : base.rules,
  };
};

const getActorId = (req: any): string => {
  const authUser = req?.authUser as { id?: unknown } | undefined;
  return typeof authUser?.id === "string" && authUser.id.trim() ? authUser.id : "system";
};

export const registerCampaignPipelineSampleRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: SampleRoutesStore;
  campaignContractRefs: CampaignContractRefs;
}): void => {
  const { router, context, store, campaignContractRefs } = input;

  const bootstrapSample = (
    sample: CampaignPipelineSampleDefinition,
    integrationsOverride: unknown,
  ): {
    statusCode: number;
    body: Record<string, unknown>;
  } => {
    const workflowResult = ensureSampleWorkflow(store, sample);
    if ("error" in workflowResult) {
      if (workflowResult.error === "profile_not_found") {
        return {
          statusCode: 404,
          body: { ok: false, error: "profile_not_found", message: "Campaign profile not found" },
        };
      }
      return {
        statusCode: 400,
        body: { ok: false, error: "name_required", message: "Workflow name is required" },
      };
    }

    const integrationsConfig = mergeSampleIntegrations(sample.integrations, integrationsOverride);
    const integrations = store.updateWorkflowIntegrations(workflowResult.workflow.id, integrationsConfig);
    if ("error" in integrations) {
      return {
        statusCode: 404,
        body: { ok: false, error: "workflow_not_found", message: "Campaign workflow not found" },
      };
    }

    return {
      statusCode: workflowResult.created ? 201 : 200,
      body: {
        ok: true,
        data: {
          sampleId: sample.id,
          workflow: workflowResult.workflow,
          integrations,
          composition: sample.composition,
          created: workflowResult.created,
        },
        contract: {
          action: campaignContractRefs.actions.runAutomation,
        },
      },
    };
  };

  const runSample = (
    sample: CampaignPipelineSampleDefinition,
    runBody: unknown,
  ): {
    statusCode: number;
    body: Record<string, unknown>;
  } => {
    const payloadBody = asRecord(runBody) ?? {};
    const workflowResult = ensureSampleWorkflow(store, sample);
    if ("error" in workflowResult) {
      if (workflowResult.error === "profile_not_found") {
        return {
          statusCode: 404,
          body: { ok: false, error: "profile_not_found", message: "Campaign profile not found" },
        };
      }
      return {
        statusCode: 400,
        body: { ok: false, error: "name_required", message: "Workflow name is required" },
      };
    }

    const integrationsConfig = mergeSampleIntegrations(sample.integrations, payloadBody.integrations);
    const integrations = store.updateWorkflowIntegrations(workflowResult.workflow.id, integrationsConfig);
    if ("error" in integrations) {
      return {
        statusCode: 404,
        body: { ok: false, error: "workflow_not_found", message: "Campaign workflow not found" },
      };
    }

    const triggerRaw = asString(payloadBody.triggerType)?.toLowerCase();
    const triggerType: CampaignWorkflowTriggerType =
      triggerRaw === "webhook" || triggerRaw === "cron" || triggerRaw === "manual"
        ? triggerRaw
        : sample.execution.triggerType;
    const payloadOverrides = asRecord(payloadBody.payload);
    const payloadInput =
      payloadOverrides
        ? {
            ...sample.execution.payload,
            ...payloadOverrides,
          }
        : sample.execution.payload;
    const payload: Record<string, unknown> = {
      ...payloadInput,
      source: asString(payloadInput.source) ?? "sample-pack",
      sampleId: sample.id,
    };
    const execution = store.runWorkflowExecution({
      workflowId: workflowResult.workflow.id,
      triggerType,
      payload,
    });
    if ("error" in execution) {
      return {
        statusCode: 404,
        body: { ok: false, error: "workflow_not_found", message: "Campaign workflow not found" },
      };
    }

    return {
      statusCode: 202,
      body: {
        ok: true,
        data: {
          sampleId: sample.id,
          workflow: workflowResult.workflow,
          integrations,
          composition: sample.composition,
          execution,
        },
        contract: {
          trigger:
            triggerType === "webhook"
              ? campaignContractRefs.triggers.trelloWebhook
              : triggerType === "cron"
                ? campaignContractRefs.triggers.trelloPoll
                : campaignContractRefs.triggers.manualRun,
          action: campaignContractRefs.actions.runAutomation,
        },
      },
    };
  };

  router.get("/samples", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({
      ok: true,
      data: campaignPipelineSamples.map((sample) => ({
        id: sample.id,
        name: sample.name,
        profileId: sample.profileId,
        description: sample.description,
        dependencies: sample.dependencies,
        composition: sample.composition,
        defaultTriggerType: sample.execution.triggerType,
      })),
    });
  });

  router.get("/samples/runs", context.guards.permission("campaign:list"), (req, res) => {
    const limit = Number(req.query.limit ?? 20);
    const sampleId = asString(req.query.sampleId);
    const executions = store.listSampleExecutions(limit, sampleId);
    res.json({ ok: true, data: executions });
  });

  router.get("/samples/:sampleId", context.guards.permission("campaign:list"), (req, res) => {
    const sampleId = String(req.params.sampleId ?? "").trim();
    const sample = resolveSample(sampleId);
    if (!sample) {
      res.status(404).json({ ok: false, error: "sample_not_found", message: "Campaign pipeline sample not found" });
      return;
    }
    res.json({
      ok: true,
      data: {
        id: sample.id,
        name: sample.name,
        profileId: sample.profileId,
        description: sample.description,
        dependencies: sample.dependencies,
        composition: sample.composition,
        integrations: sample.integrations,
        execution: sample.execution,
      },
    });
  });

  router.post("/samples/:sampleId/bootstrap", context.guards.permission("campaign:create"), (req, res) => {
    const sampleId = String(req.params.sampleId ?? "").trim();
    const sample = resolveSample(sampleId);
    if (!sample) {
      res.status(404).json({ ok: false, error: "sample_not_found", message: "Campaign pipeline sample not found" });
      return;
    }

    const result = bootstrapSample(sample, req.body?.integrations);
    res.status(result.statusCode).json(result.body);
  });

  router.post("/samples/:sampleId/run", context.guards.permission("campaign:update"), (req, res) => {
    const sampleId = String(req.params.sampleId ?? "").trim();
    const sample = resolveSample(sampleId);
    if (!sample) {
      res.status(404).json({ ok: false, error: "sample_not_found", message: "Campaign pipeline sample not found" });
      return;
    }

    const result = runSample(sample, req.body);
    res.status(result.statusCode).json(result.body);
  });

  router.get("/samples/presets", context.guards.permission("campaign:list"), (_req, res) => {
    const presets = (Object.keys(samplePresetToSampleId) as SamplePresetId[])
      .map((presetId) => {
        const sample = resolveSample(samplePresetToSampleId[presetId]);
        if (!sample) {
          return null;
        }
        return {
          presetId,
          sampleId: sample.id,
          name: sample.name,
          description: sample.description,
          dependencies: sample.dependencies,
          composition: sample.composition,
          defaultTriggerType: sample.execution.triggerType,
        };
      })
      .filter((value): value is NonNullable<typeof value> => Boolean(value));
    res.json({ ok: true, data: presets });
  });

  router.get("/samples/presets/:presetId", context.guards.permission("campaign:list"), (req, res) => {
    const resolved = resolvePresetSample(String(req.params.presetId ?? ""));
    if (!resolved) {
      res.status(404).json({ ok: false, error: "sample_preset_not_found", message: "Sample preset not found" });
      return;
    }
    res.json({
      ok: true,
      data: {
        presetId: resolved.presetId,
        sampleId: resolved.sample.id,
        name: resolved.sample.name,
        description: resolved.sample.description,
        dependencies: resolved.sample.dependencies,
        composition: resolved.sample.composition,
        integrations: resolved.sample.integrations,
        execution: resolved.sample.execution,
      },
    });
  });

  router.post("/samples/presets/:presetId/bootstrap", context.guards.permission("campaign:create"), (req, res) => {
    const resolved = resolvePresetSample(String(req.params.presetId ?? ""));
    if (!resolved) {
      res.status(404).json({ ok: false, error: "sample_preset_not_found", message: "Sample preset not found" });
      return;
    }
    const result = bootstrapSample(resolved.sample, req.body?.integrations);
    res.status(result.statusCode).json({
      ...(result.body as Record<string, unknown>),
      presetId: resolved.presetId,
    });
  });

  router.post("/samples/presets/:presetId/run", context.guards.permission("campaign:update"), (req, res) => {
    const resolved = resolvePresetSample(String(req.params.presetId ?? ""));
    if (!resolved) {
      res.status(404).json({ ok: false, error: "sample_preset_not_found", message: "Sample preset not found" });
      return;
    }
    const result = runSample(resolved.sample, req.body);
    res.status(result.statusCode).json({
      ...(result.body as Record<string, unknown>),
      presetId: resolved.presetId,
    });
  });

  router.post(
    "/samples/presets/:presetId/run-with-qa",
    context.guards.permission("campaign:update"),
    context.guards.permission("qa:generate"),
    (req, res) => {
      const resolved = resolvePresetSample(String(req.params.presetId ?? ""));
      if (!resolved) {
        res.status(404).json({ ok: false, error: "sample_preset_not_found", message: "Sample preset not found" });
        return;
      }
      if (!store.runWorkflowExecutionWithQa) {
        res.status(501).json({
          ok: false,
          error: "qa_sample_execution_not_supported",
          message: "Sample run with QA is not supported by this runtime store.",
        });
        return;
      }

      const payloadBody = asRecord(req.body) ?? {};
      const workflowResult = ensureSampleWorkflow(store, resolved.sample);
      if ("error" in workflowResult) {
        if (workflowResult.error === "profile_not_found") {
          res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
          return;
        }
        res.status(400).json({ ok: false, error: "name_required", message: "Workflow name is required" });
        return;
      }

      const integrationsConfig = mergeSampleIntegrations(resolved.sample.integrations, payloadBody.integrations);
      const integrations = store.updateWorkflowIntegrations(workflowResult.workflow.id, integrationsConfig);
      if ("error" in integrations) {
        res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
        return;
      }

      const triggerRaw = asString(payloadBody.triggerType)?.toLowerCase();
      const triggerType: CampaignWorkflowTriggerType =
        triggerRaw === "webhook" || triggerRaw === "cron" || triggerRaw === "manual"
          ? triggerRaw
          : resolved.sample.execution.triggerType;
      const payloadOverrides = asRecord(payloadBody.payload);
      const payloadInput =
        payloadOverrides
          ? {
              ...resolved.sample.execution.payload,
              ...payloadOverrides,
            }
          : resolved.sample.execution.payload;
      const payload: Record<string, unknown> = {
        ...payloadInput,
        source: asString(payloadInput.source) ?? "sample-pack",
        sampleId: resolved.sample.id,
      };

      const qaPrompt = asString(payloadBody.qaPrompt)?.trim() || undefined;
      const qaSelectedTypesRaw = Array.isArray(payloadBody.qaSelectedTestTypes)
        ? payloadBody.qaSelectedTestTypes
        : [];
      const qaSelectedTypes = qaSelectedTypesRaw
        .map((value) => String(value ?? "").trim())
        .filter(
          (value): value is "ui_functional" | "visual_regression" | "accessibility" | "integration_e2e" | "security" =>
            value === "ui_functional" ||
            value === "visual_regression" ||
            value === "accessibility" ||
            value === "integration_e2e" ||
            value === "security",
        );

      const result = store.runWorkflowExecutionWithQa({
        workflowId: workflowResult.workflow.id,
        triggerType,
        payload,
        requestedByUserId: getActorId(req),
        qa: {
          prompt: qaPrompt,
          selectedTestTypes: qaSelectedTypes.length > 0 ? qaSelectedTypes : undefined,
          scopePluginIds: resolved.sample.composition.pluginRefs,
          scopeRoutes: [
            "/plugin/campaign-pipelines/samples/presets/:presetId/run-with-qa",
            "/plugin/campaign-pipelines/samples/presets/:presetId/run",
          ],
        },
      });
      if ("error" in result) {
        if (result.error === "qa_generation_unavailable") {
          res.status(503).json({
            ok: false,
            error: "qa_generation_unavailable",
            message: "QA generation storage is unavailable in this runtime.",
          });
          return;
        }
        res.status(404).json({ ok: false, error: "workflow_not_found", message: "Campaign workflow not found" });
        return;
      }

      res.status(202).json({
        ok: true,
        presetId: resolved.presetId,
        data: {
          sampleId: resolved.sample.id,
          workflow: workflowResult.workflow,
          integrations,
          composition: resolved.sample.composition,
          execution: result.execution,
          qa: result.qa,
        },
      });
    },
  );
};
