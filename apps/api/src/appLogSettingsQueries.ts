import type { AppLogSettings } from "./appLogs";
import { readQueryParam } from "./httpParams";

export const readRetentionPreviewQuery = (
  query: Record<string, unknown>,
  runtimeSettings: Pick<AppLogSettings, "retentionDays" | "exportRetentionDays">,
): {
  retentionDays: number;
  exportRetentionDays: number;
} => {
  return {
    retentionDays: Number(readQueryParam(query.retentionDays) ?? runtimeSettings.retentionDays),
    exportRetentionDays: Number(
      readQueryParam(query.exportRetentionDays) ?? runtimeSettings.exportRetentionDays,
    ),
  };
};
