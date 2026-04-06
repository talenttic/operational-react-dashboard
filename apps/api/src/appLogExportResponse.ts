import type { AppLogEntry } from "./appLogs";
import type { AppLogQueryFilters } from "./appLogFilters";

const csvHeader = [
  "timestamp",
  "level",
  "direction",
  "source",
  "method",
  "path",
  "statusCode",
  "actorEmail",
  "actorUserId",
  "correlationId",
  "traceId",
  "message",
  "payload",
];

export const createAppLogExportResponse = (input: {
  format: "csv" | "json";
  timestamp: string;
  filters: AppLogQueryFilters;
  data: AppLogEntry[];
  escapeCsvValue: (value: unknown) => string;
  nowIso?: string;
}) => {
  if (input.format === "csv") {
    const rows = input.data.map((entry) =>
      [
        entry.timestamp,
        entry.level,
        entry.direction,
        entry.source,
        entry.method,
        entry.path,
        entry.statusCode ?? "",
        entry.actorEmail ?? "",
        entry.actorUserId ?? "",
        entry.correlationId,
        entry.traceId,
        entry.message,
        entry.payload,
      ]
        .map((value) => input.escapeCsvValue(value))
        .join(","),
    );
    return {
      contentType: "text/csv; charset=utf-8",
      disposition: `attachment; filename="app-logs-${input.timestamp}.csv"`,
      body: [csvHeader.join(","), ...rows].join("\n"),
    };
  }

  const payload = {
    exportedAt: input.nowIso ?? new Date().toISOString(),
    format: "json" as const,
    count: input.data.length,
    filters: input.filters,
    data: input.data,
  };
  return {
    contentType: "application/json; charset=utf-8",
    disposition: `attachment; filename="app-logs-${input.timestamp}.json"`,
    body: JSON.stringify(payload, null, 2),
  };
};
