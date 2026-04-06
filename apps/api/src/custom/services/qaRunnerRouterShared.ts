import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";

export type QaRunnerRouterService = any;

export interface QaRunnerRouteDeps {
  router: Router;
  context: ApiPluginContext;
  service: QaRunnerRouterService;
  aiEnabled: boolean;
  playwrightUiEnabled: boolean;
}

export const getActorId = (req: unknown): string => {
  const authUser = (req as { authUser?: { id?: unknown } }).authUser;
  return typeof authUser?.id === "string" && authUser.id.trim() ? authUser.id : "system";
};
