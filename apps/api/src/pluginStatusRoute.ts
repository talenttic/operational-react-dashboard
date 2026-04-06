import type { PluginStatus } from "@shared";
import type { Request, Response } from "express";
import { buildPluginStatusTransitionFailureAuditPayload } from "./pluginStatusAuditPayload";
import {
  buildPluginStatusUpdateResponse,
  buildPluginStatusUpdateSuccessAuditPayload,
} from "./pluginStatusResponses";
import { parsePluginStatusUpdateInput, validatePluginStatusTransition } from "./pluginStatusUpdate";

export const handlePluginStatusUpdate = (input: {
  req: Request;
  res: Pick<Response, "json">;
  profile: string;
  pluginIdParam: unknown;
  statusValue: unknown;
  readPluginStatuses: (profile: string) => Record<string, PluginStatus>;
  savePluginStatuses: (profile: string, statuses: Record<string, PluginStatus>) => void;
  requiredPluginIds: readonly string[];
  pluginDependencyMap: Record<string, string[]>;
  sendError: (status: number, code: string, message: string) => void;
  writeAdminSuccess: (args: { req: Request; action: string; payload?: unknown }) => void;
  writeAdminFailure: (args: { req: Request; action: string; payload?: unknown }) => void;
}): void => {
  const parsedUpdate = parsePluginStatusUpdateInput(input.pluginIdParam, input.statusValue);
  if (!parsedUpdate.ok) {
    input.sendError(parsedUpdate.status, parsedUpdate.code, parsedUpdate.message);
    return;
  }
  const { pluginId, status } = parsedUpdate;

  const existing = input.readPluginStatuses(input.profile);
  const transition = validatePluginStatusTransition({
    pluginId,
    status,
    existingStatuses: existing,
    requiredPluginIds: input.requiredPluginIds,
    pluginDependencyMap: input.pluginDependencyMap,
  });
  if (!transition.ok) {
    input.writeAdminFailure({
      req: input.req,
      action: "admin.plugins.status.update",
      payload: buildPluginStatusTransitionFailureAuditPayload({
        profile: input.profile,
        pluginId,
        pluginStatus: status,
        transition,
      }),
    });
    input.sendError(transition.status, transition.code, transition.message);
    return;
  }

  input.savePluginStatuses(input.profile, transition.updatedStatuses);
  input.writeAdminSuccess({
    req: input.req,
    action: "admin.plugins.status.update",
    payload: buildPluginStatusUpdateSuccessAuditPayload({
      profile: input.profile,
      pluginId,
      pluginStatus: status,
    }),
  });
  input.res.json(
    buildPluginStatusUpdateResponse({
      profile: input.profile,
      statuses: transition.updatedStatuses,
    }),
  );
};
