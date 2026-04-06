import { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { registerQaRunnerAiRoutes } from "./qaRunnerRoutesAi";
import { registerQaRunnerGenerationRoutes } from "./qaRunnerRoutesGeneration";
import { registerQaRunnerRunRoutes } from "./qaRunnerRoutesRuns";
import { registerQaRunnerSuiteRoutes } from "./qaRunnerRoutesSuites";
import type { QaRunnerRouterService } from "./qaRunnerRouterShared";

export const createQaRunnerRouter = (
  context: ApiPluginContext,
  aiEnabled: boolean,
  playwrightUiEnabled: boolean,
  service: QaRunnerRouterService,
) => {
  const router = Router();
  const deps = { router, context, service, aiEnabled, playwrightUiEnabled };

  registerQaRunnerSuiteRoutes(deps);
  registerQaRunnerRunRoutes(deps);
  registerQaRunnerGenerationRoutes(deps);
  registerQaRunnerAiRoutes(deps);

  return router;
};
