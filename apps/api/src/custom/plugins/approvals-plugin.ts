import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

const buildApprovalsPluginRouter = (context: ApiPluginContext) => {
  const router = Router();

  router.get("/status", context.requirePermission("workflows:list"), (_req, res) => {
    res.json({
      plugin: "approvals",
      ok: true,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
};

export const approvalsPluginApiPlugin: ApiPluginDefinition = {
  id: "custom-plugin-approvals",
  mountPath: "/plugin/approvals",
  register: (app, context) => {
    app.use("/plugin/approvals", buildApprovalsPluginRouter(context));
  },
};
