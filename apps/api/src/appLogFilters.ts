import type { Request } from "express";
import { readQueryParam, toIsoDateString } from "./httpParams";

export interface AppLogQueryFilters {
  limit: number;
  level?: string;
  source?: string;
  direction?: string;
  method?: string;
  path?: string;
  actor?: string;
  query?: string;
  correlationId?: string;
  traceId?: string;
  from?: string;
  to?: string;
  statusMin?: number;
  statusMax?: number;
}

export const readAppLogFilters = (query: Request["query"]): AppLogQueryFilters => {
  const rawLimit = readQueryParam(query.limit);
  const parsedLimit = rawLimit ? Number(rawLimit) : undefined;
  const limit = typeof parsedLimit === "number" && Number.isFinite(parsedLimit) ? parsedLimit : 200;

  const rawStatusMin = readQueryParam(query.statusMin);
  const rawStatusMax = readQueryParam(query.statusMax);
  const parsedStatusMin = rawStatusMin ? Number(rawStatusMin) : undefined;
  const parsedStatusMax = rawStatusMax ? Number(rawStatusMax) : undefined;

  return {
    limit,
    level: readQueryParam(query.level),
    source: readQueryParam(query.source),
    direction: readQueryParam(query.direction),
    method: readQueryParam(query.method),
    path: readQueryParam(query.path),
    actor: readQueryParam(query.actor),
    query: readQueryParam(query.query),
    correlationId: readQueryParam(query.correlationId),
    traceId: readQueryParam(query.traceId),
    from: toIsoDateString(readQueryParam(query.from)),
    to: toIsoDateString(readQueryParam(query.to)),
    statusMin: Number.isFinite(parsedStatusMin) ? parsedStatusMin : undefined,
    statusMax: Number.isFinite(parsedStatusMax) ? parsedStatusMax : undefined,
  };
};

export const toFilterSnapshot = (filters: AppLogQueryFilters): Record<string, string> => {
  const snapshot: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null) {
      continue;
    }
    snapshot[key] = String(value);
  }
  return snapshot;
};
