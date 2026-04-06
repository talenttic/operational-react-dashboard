import type { AppLogExportEventFilters } from "./appLogs";
import { readQueryParam, toIsoDateString } from "./httpParams";

const toFiniteNumber = (value: string | undefined): number | undefined => {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const readOwnerExportEventsLimit = (query: Record<string, unknown>): number => {
  return toFiniteNumber(readQueryParam(query.limit)) ?? 50;
};

export const readAllExportEventsFilters = (
  query: Record<string, unknown>,
): AppLogExportEventFilters => {
  const formatParam = readQueryParam(query.format);
  return {
    limit: toFiniteNumber(readQueryParam(query.limit)) ?? 100,
    owner: readQueryParam(query.owner),
    format: formatParam === "csv" || formatParam === "json" ? formatParam : undefined,
    from: toIsoDateString(readQueryParam(query.from)),
    to: toIsoDateString(readQueryParam(query.to)),
  };
};
