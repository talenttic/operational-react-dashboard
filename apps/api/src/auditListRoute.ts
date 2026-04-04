import type { ActivityAuditListFilters, ActivityAuditLog } from "./activityAudit";
import type { Request, Response } from "express";
import type { RbacAuditListFilters, RbacAuditLog } from "./audit";

export const handleRbacAuditList = (input: {
  res: Pick<Response, "json">;
  query: Request["query"];
  readRbacAuditListFilters: (query: Record<string, unknown>) => RbacAuditListFilters;
  listRbacAudit: (filters: RbacAuditListFilters) => RbacAuditLog[];
}): void => {
  input.res.json({
    data: input.listRbacAudit(
      input.readRbacAuditListFilters(input.query as unknown as Record<string, unknown>),
    ),
  });
};

export const handleActivityAuditList = (input: {
  res: Pick<Response, "json">;
  query: Request["query"];
  readActivityAuditListFilters: (query: Record<string, unknown>) => ActivityAuditListFilters;
  listActivityAudit: (filters: ActivityAuditListFilters) => ActivityAuditLog[];
}): void => {
  input.res.json({
    data: input.listActivityAudit(
      input.readActivityAuditListFilters(input.query as unknown as Record<string, unknown>),
    ),
  });
};
