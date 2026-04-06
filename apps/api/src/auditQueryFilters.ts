import type { ActivityAuditListFilters } from "./activityAudit";
import type { RbacAuditListFilters } from "./audit";
import { readQueryParam, toIsoDateString } from "./httpParams";

const toFiniteNumber = (value: string | undefined): number | undefined => {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const readRbacAuditListFilters = (query: Record<string, unknown>): RbacAuditListFilters => {
  return {
    limit: toFiniteNumber(readQueryParam(query.limit)) ?? 100,
    action: readQueryParam(query.action),
    actor: readQueryParam(query.actor),
    entity: readQueryParam(query.entity),
    entityType: readQueryParam(query.entityType),
    entityId: readQueryParam(query.entityId),
    from: toIsoDateString(readQueryParam(query.from)),
    to: toIsoDateString(readQueryParam(query.to)),
  };
};

export const readActivityAuditListFilters = (
  query: Record<string, unknown>,
): ActivityAuditListFilters => {
  return {
    limit: toFiniteNumber(readQueryParam(query.limit)) ?? 100,
    category: readQueryParam(query.category),
    action: readQueryParam(query.action),
    status: readQueryParam(query.status),
    actor: readQueryParam(query.actor),
    from: toIsoDateString(readQueryParam(query.from)),
    to: toIsoDateString(readQueryParam(query.to)),
  };
};
