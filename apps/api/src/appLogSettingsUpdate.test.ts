import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAppLogSettingsUpdateBody } from "./appLogSettingsUpdate";

test("validateAppLogSettingsUpdateBody returns normalized settings for valid payload", () => {
  const result = validateAppLogSettingsUpdateBody({
    retentionDays: "45",
    exportRetentionDays: 60,
    purgeIntervalMinutes: "30",
    purgeEnabled: true,
    redactionEnabled: false,
  });

  assert.deepEqual(result, {
    ok: true,
    data: {
      retentionDays: 45,
      exportRetentionDays: 60,
      purgeIntervalMinutes: 30,
      purgeEnabled: true,
      redactionEnabled: false,
    },
  });
});

test("validateAppLogSettingsUpdateBody returns retention validation error first", () => {
  const result = validateAppLogSettingsUpdateBody({
    retentionDays: 0,
    exportRetentionDays: 60,
    purgeIntervalMinutes: 30,
    purgeEnabled: true,
    redactionEnabled: false,
  });

  assert.deepEqual(result, {
    ok: false,
    status: 400,
    code: "logging_settings_retention_invalid",
    message: "retentionDays must be >= 1",
  });
});

test("validateAppLogSettingsUpdateBody returns export retention validation error", () => {
  const result = validateAppLogSettingsUpdateBody({
    retentionDays: 45,
    exportRetentionDays: "bad",
    purgeIntervalMinutes: 30,
    purgeEnabled: true,
    redactionEnabled: false,
  });

  assert.deepEqual(result, {
    ok: false,
    status: 400,
    code: "logging_settings_export_retention_invalid",
    message: "exportRetentionDays must be >= 1",
  });
});

test("validateAppLogSettingsUpdateBody returns purge interval validation error", () => {
  const result = validateAppLogSettingsUpdateBody({
    retentionDays: 45,
    exportRetentionDays: 60,
    purgeIntervalMinutes: 0,
    purgeEnabled: true,
    redactionEnabled: false,
  });

  assert.deepEqual(result, {
    ok: false,
    status: 400,
    code: "logging_settings_purge_interval_invalid",
    message: "purgeIntervalMinutes must be >= 1",
  });
});

test("validateAppLogSettingsUpdateBody returns boolean flag validation error", () => {
  const result = validateAppLogSettingsUpdateBody({
    retentionDays: 45,
    exportRetentionDays: 60,
    purgeIntervalMinutes: 30,
    purgeEnabled: "true",
    redactionEnabled: false,
  });

  assert.deepEqual(result, {
    ok: false,
    status: 400,
    code: "logging_settings_flags_invalid",
    message: "purgeEnabled and redactionEnabled must be boolean values",
  });
});
