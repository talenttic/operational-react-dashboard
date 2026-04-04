import type { AppLogSettings } from "./appLogs";
import type { Request, Response } from "express";

export const handleAppLogSettingsRead = (input: {
  res: Pick<Response, "json">;
  runtimeSettings: AppLogSettings;
}): void => {
  input.res.json({
    data: input.runtimeSettings,
  });
};

export const handleAppLogRetentionPreview = (input: {
  res: Pick<Response, "json">;
  query: Record<string, unknown>;
  runtimeSettings: Pick<AppLogSettings, "retentionDays" | "exportRetentionDays">;
  readRetentionPreviewQuery: (
    query: Record<string, unknown>,
    runtimeSettings: Pick<AppLogSettings, "retentionDays" | "exportRetentionDays">,
  ) => { retentionDays: number; exportRetentionDays: number };
  countOlderThan: (retentionDays: number) => number;
  countExportEventsOlderThan: (retentionDays: number) => number;
  sendError: (status: number, code: string, message: string) => void;
  nowIso?: string;
}): void => {
  const { retentionDays, exportRetentionDays } = input.readRetentionPreviewQuery(
    input.query,
    input.runtimeSettings,
  );

  if (!Number.isFinite(retentionDays) || retentionDays < 1) {
    input.sendError(400, "logging_preview_retention_invalid", "retentionDays must be >= 1");
    return;
  }
  if (!Number.isFinite(exportRetentionDays) || exportRetentionDays < 1) {
    input.sendError(
      400,
      "logging_preview_export_retention_invalid",
      "exportRetentionDays must be >= 1",
    );
    return;
  }

  input.res.json({
    data: {
      retentionDays,
      exportRetentionDays,
      appLogsOlderThanRetention: input.countOlderThan(retentionDays),
      exportEventsOlderThanRetention: input.countExportEventsOlderThan(exportRetentionDays),
      evaluatedAt: input.nowIso ?? new Date().toISOString(),
    },
  });
};

type SettingsUpdateValidationResult =
  | { ok: true; data: AppLogSettings }
  | { ok: false; status: number; code: string; message: string };

export const handleAppLogSettingsUpdate = (input: {
  req: Request;
  res: Pick<Response, "json">;
  body: unknown;
  allowConfigWrites: boolean;
  enforceConfigWritesEnabled: (args: {
    allowConfigWrites: boolean;
    onDenied: () => void;
    sendConfigWritesDisabled: () => void;
  }) => boolean;
  validateAppLogSettingsUpdateBody: (body: unknown) => SettingsUpdateValidationResult;
  saveSettings: (settings: AppLogSettings) => AppLogSettings;
  setRuntimeSettings: (settings: AppLogSettings) => void;
  runRetentionPurge: (force: boolean) => void;
  writeAdminSuccess: (args: { req: Request; action: string; payload?: unknown }) => void;
  writeAdminFailure: (args: { req: Request; action: string; payload?: unknown }) => void;
  sendConfigWritesDisabled: () => void;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  if (
    !input.enforceConfigWritesEnabled({
      allowConfigWrites: input.allowConfigWrites,
      onDenied: () => {
        input.writeAdminFailure({
          req: input.req,
          action: "admin.logging.settings.update",
          payload: { reason: "config_writes_disabled" },
        });
      },
      sendConfigWritesDisabled: input.sendConfigWritesDisabled,
    })
  ) {
    return;
  }

  const parsedSettings = input.validateAppLogSettingsUpdateBody(input.body);
  if (!parsedSettings.ok) {
    input.sendError(parsedSettings.status, parsedSettings.code, parsedSettings.message);
    return;
  }

  const savedSettings = input.saveSettings(parsedSettings.data);
  input.setRuntimeSettings(savedSettings);
  if (savedSettings.purgeEnabled) {
    input.runRetentionPurge(true);
  }

  input.writeAdminSuccess({
    req: input.req,
    action: "admin.logging.settings.update",
    payload: savedSettings,
  });

  input.res.json({ ok: true, data: savedSettings });
};
