import type { AppUser } from "@shared";
import type { AppLogExportEvent, AppLogExportEventFilters } from "./appLogs";
import type { Response } from "express";

export const handleOwnerExportEventsList = (input: {
  res: Pick<Response, "json">;
  user: AppUser | undefined;
  query: Record<string, unknown>;
  listExportEvents: (ownerUserId: string, limit?: number) => AppLogExportEvent[];
  readOwnerExportEventsLimit: (query: Record<string, unknown>) => number | undefined;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  if (!input.user) {
    input.sendError(401, "auth_unauthorized", "Unauthorized");
    return;
  }

  input.res.json({
    data: input.listExportEvents(input.user.id, input.readOwnerExportEventsLimit(input.query)),
  });
};

export const handleAllExportEventsList = (input: {
  res: Pick<Response, "json">;
  query: Record<string, unknown>;
  listAllExportEvents: (filters: AppLogExportEventFilters) => AppLogExportEvent[];
  readAllExportEventsFilters: (query: Record<string, unknown>) => AppLogExportEventFilters;
}): void => {
  input.res.json({
    data: input.listAllExportEvents(input.readAllExportEventsFilters(input.query)),
  });
};
