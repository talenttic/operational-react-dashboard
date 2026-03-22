import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

interface AutomationJob {
  id: string;
  name: string;
  schedule: string;
  enabled: boolean;
  lastRunAt?: string;
  lastStatus: "idle" | "success" | "failed";
}

interface RunJobInput {
  dryRun?: boolean;
}

const isRunJobInput = (value: unknown): value is RunJobInput => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if ("dryRun" in record && typeof record.dryRun !== "boolean") {
    return false;
  }
  return true;
};

const jobs: AutomationJob[] = [
  {
    id: "sync-accounts",
    name: "Sync Accounts",
    schedule: "0 */6 * * *",
    enabled: true,
    lastStatus: "idle",
  },
  {
    id: "daily-health-check",
    name: "Daily Health Check",
    schedule: "0 2 * * *",
    enabled: true,
    lastStatus: "idle",
  },
  {
    id: "cleanup-logs",
    name: "Cleanup Logs",
    schedule: "0 3 * * 0",
    enabled: false,
    lastStatus: "idle",
  },
];

const buildAutomationsRouter = (context: ApiPluginContext) => {
  const router = Router();

  router.get("/jobs", context.guards.permission("workflows:list"), (_req, res) => {
    res.json({ data: jobs });
  });

  router.post(
    "/jobs/:id/run",
    context.guards.permission("workflows:create"),
    context.validateBody(isRunJobInput, {
      code: "automation_run_payload_invalid",
      message: "Invalid run payload. Expected optional boolean field 'dryRun'.",
    }),
    (req, res) => {
    const jobId = String(req.params.id ?? "").trim();
    const job = jobs.find((item) => item.id === jobId);

    if (!job) {
      res.status(404).json({ error: "Automation job not found" });
      return;
    }

    const payload = (req.body ?? {}) as RunJobInput;
    const dryRun = payload.dryRun === true;
    const now = new Date().toISOString();
    const succeeded = Math.random() > 0.15;

    if (!dryRun) {
      job.lastRunAt = now;
      job.lastStatus = succeeded ? "success" : "failed";
    }

    res.json({
      ok: true,
      data: {
        jobId: job.id,
        runId: crypto.randomUUID(),
        executedAt: now,
        status: dryRun ? "success" : job.lastStatus,
        dryRun,
      },
    });
    },
  );

  return router;
};

export const automationsApiPlugin: ApiPluginDefinition = {
  id: "custom-automations",
  mountPath: "/plugin/automations",
  register: (app, context) => {
    app.use("/plugin/automations", buildAutomationsRouter(context));
  },
};
