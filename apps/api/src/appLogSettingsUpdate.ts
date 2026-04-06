export interface AppLogSettingsUpdateInput {
  retentionDays: number;
  exportRetentionDays: number;
  purgeIntervalMinutes: number;
  purgeEnabled: boolean;
  redactionEnabled: boolean;
}

type ValidationError = {
  ok: false;
  status: 400;
  code:
    | "logging_settings_retention_invalid"
    | "logging_settings_export_retention_invalid"
    | "logging_settings_purge_interval_invalid"
    | "logging_settings_flags_invalid";
  message: string;
};

type ValidationSuccess = {
  ok: true;
  data: AppLogSettingsUpdateInput;
};

export const validateAppLogSettingsUpdateBody = (
  body: unknown,
): ValidationSuccess | ValidationError => {
  const payload = (body ?? {}) as Record<string, unknown>;
  const retentionDays = Number(payload.retentionDays);
  const exportRetentionDays = Number(payload.exportRetentionDays);
  const purgeIntervalMinutes = Number(payload.purgeIntervalMinutes);
  const purgeEnabled = payload.purgeEnabled;
  const redactionEnabled = payload.redactionEnabled;

  if (!Number.isFinite(retentionDays) || retentionDays < 1) {
    return {
      ok: false,
      status: 400,
      code: "logging_settings_retention_invalid",
      message: "retentionDays must be >= 1",
    };
  }

  if (!Number.isFinite(exportRetentionDays) || exportRetentionDays < 1) {
    return {
      ok: false,
      status: 400,
      code: "logging_settings_export_retention_invalid",
      message: "exportRetentionDays must be >= 1",
    };
  }

  if (!Number.isFinite(purgeIntervalMinutes) || purgeIntervalMinutes < 1) {
    return {
      ok: false,
      status: 400,
      code: "logging_settings_purge_interval_invalid",
      message: "purgeIntervalMinutes must be >= 1",
    };
  }

  if (typeof purgeEnabled !== "boolean" || typeof redactionEnabled !== "boolean") {
    return {
      ok: false,
      status: 400,
      code: "logging_settings_flags_invalid",
      message: "purgeEnabled and redactionEnabled must be boolean values",
    };
  }

  return {
    ok: true,
    data: {
      retentionDays,
      exportRetentionDays,
      purgeIntervalMinutes,
      purgeEnabled,
      redactionEnabled,
    },
  };
};
