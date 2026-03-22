import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

const buildIncidentCenterRouter = (context: ApiPluginContext) => {
  const router = Router();

  router.get("/health", context.guards.permission("workflows:list"), (_req, res) => {
    res.json({
      module: "incident-center",
      ok: true,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
};

export const incidentCenterApiPlugin: ApiPluginDefinition = {
  id: "custom-incident-center",
  mountPath: "/plugin/incident-center",
  register: (app, context) => {
    app.use("/plugin/incident-center", buildIncidentCenterRouter(context));
  },
};
