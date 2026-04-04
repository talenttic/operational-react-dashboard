import type { Request, Response } from "express";
import type { AppLogEntry } from "./appLogs";
import type { AppLogQueryFilters } from "./appLogFilters";

export const handleAppLogList = (input: {
  res: Pick<Response, "json">;
  query: Request["query"];
  readAppLogFilters: (query: Request["query"]) => AppLogQueryFilters;
  listLogs: (filters: AppLogQueryFilters) => AppLogEntry[];
}): void => {
  const filters = input.readAppLogFilters(input.query);
  input.res.json({
    data: input.listLogs(filters),
  });
};
