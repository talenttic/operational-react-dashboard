import type { AppUser } from "@shared";
import type { Request, Response } from "express";
import type { AppLogEntry } from "./appLogs";
import type { AppLogQueryFilters } from "./appLogFilters";

export const handleAppLogExport = (input: {
  req: Request;
  res: Pick<Response, "setHeader" | "send">;
  user: AppUser | undefined;
  query: Request["query"];
  readAppLogFilters: (query: Request["query"]) => AppLogQueryFilters;
  readFormat: (query: Request["query"]) => "csv" | "json";
  listLogs: (filters: AppLogQueryFilters) => AppLogEntry[];
  toFilterSnapshot: (filters: AppLogQueryFilters) => Record<string, string>;
  recordExportEvent: (args: {
    ownerUserId: string;
    ownerEmail: string | null;
    format: "csv" | "json";
    filterSnapshot: Record<string, string>;
    rowCount: number;
  }) => void;
  writeAdminSuccess: (args: {
    req: Request;
    action: string;
    actor: AppUser;
    payload: unknown;
  }) => void;
  createExportResponse: (args: {
    format: "csv" | "json";
    timestamp: string;
    filters: AppLogQueryFilters;
    data: AppLogEntry[];
  }) => {
    contentType: string;
    disposition: string;
    body: string;
  };
  now?: Date;
}): void => {
  const filters = input.readAppLogFilters(input.query);
  const format = input.readFormat(input.query);
  const data = input.listLogs({ ...filters, limit: Math.max(filters.limit, 1000) });
  const timestamp = (input.now ?? new Date()).toISOString().replace(/[:.]/g, "-");

  if (input.user) {
    const filterSnapshot = input.toFilterSnapshot(filters);
    input.recordExportEvent({
      ownerUserId: input.user.id,
      ownerEmail: input.user.email,
      format,
      filterSnapshot,
      rowCount: data.length,
    });
    input.writeAdminSuccess({
      req: input.req,
      action: "admin.logging.export",
      actor: input.user,
      payload: {
        format,
        rowCount: data.length,
        filters: filterSnapshot,
      },
    });
  }

  const response = input.createExportResponse({
    format,
    timestamp,
    filters,
    data,
  });
  input.res.setHeader("Content-Type", response.contentType);
  input.res.setHeader("Content-Disposition", response.disposition);
  input.res.send(response.body);
};
