import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppLogSettings } from "./appLogs";
import {
  handleAppLogRetentionPreview,
  handleAppLogSettingsRead,
  handleAppLogSettingsUpdate,
} from "./appLogSettingsRoute";

const runtimeSettings: AppLogSettings = {
  retentionDays: 30,
  exportRetentionDays: 90,
  purgeIntervalMinutes: 60,
  purgeEnabled: false,
  redactionEnabled: true,
};

test("handleAppLogSettingsRead returns runtime settings payload", () => {
  let responseBody: unknown;
  handleAppLogSettingsRead({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    runtimeSettings,
  });

  assert.deepEqual(responseBody, {
    data: runtimeSettings,
  });
});

test("handleAppLogRetentionPreview validates retentionDays", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;

  handleAppLogRetentionPreview({
    res: {
      json: () => {
        throw new Error("unexpected json");
      },
    },
    query: {},
    runtimeSettings,
    readRetentionPreviewQuery: () => ({ retentionDays: 0, exportRetentionDays: 90 }),
    countOlderThan: () => 0,
    countExportEventsOlderThan: () => 0,
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 400,
    code: "logging_preview_retention_invalid",
    message: "retentionDays must be >= 1",
  });
});

test("handleAppLogRetentionPreview returns counts and timestamp when query is valid", () => {
  let responseBody: unknown;

  handleAppLogRetentionPreview({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    query: { retentionDays: "7", exportRetentionDays: "11" },
    runtimeSettings,
    readRetentionPreviewQuery: () => ({ retentionDays: 7, exportRetentionDays: 11 }),
    countOlderThan: () => 3,
    countExportEventsOlderThan: () => 5,
    sendError: () => {
      throw new Error("unexpected sendError");
    },
    nowIso: "2026-04-04T00:00:00.000Z",
  });

  assert.deepEqual(responseBody, {
    data: {
      retentionDays: 7,
      exportRetentionDays: 11,
      appLogsOlderThanRetention: 3,
      exportEventsOlderThanRetention: 5,
      evaluatedAt: "2026-04-04T00:00:00.000Z",
    },
  });
});

test("handleAppLogSettingsUpdate denies when config writes are disabled", () => {
  let failureAuditPayload: unknown;
  let sendDisabledCalls = 0;

  handleAppLogSettingsUpdate({
    req: {} as never,
    res: {
      json: () => {
        throw new Error("unexpected json");
      },
    },
    body: {},
    allowConfigWrites: false,
    enforceConfigWritesEnabled: (args) => {
      args.onDenied();
      args.sendConfigWritesDisabled();
      return false;
    },
    validateAppLogSettingsUpdateBody: () => {
      throw new Error("should not validate");
    },
    saveSettings: () => {
      throw new Error("should not save");
    },
    setRuntimeSettings: () => {
      throw new Error("should not set");
    },
    runRetentionPurge: () => {
      throw new Error("should not purge");
    },
    writeAdminSuccess: () => {
      throw new Error("should not write success");
    },
    writeAdminFailure: (args) => {
      failureAuditPayload = args;
    },
    sendConfigWritesDisabled: () => {
      sendDisabledCalls += 1;
    },
    sendError: () => {
      throw new Error("should not send error");
    },
  });

  assert.equal(sendDisabledCalls, 1);
  assert.deepEqual(failureAuditPayload, {
    req: {},
    action: "admin.logging.settings.update",
    payload: { reason: "config_writes_disabled" },
  });
});

test("handleAppLogSettingsUpdate forwards validation error", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;

  handleAppLogSettingsUpdate({
    req: {} as never,
    res: {
      json: () => {
        throw new Error("unexpected json");
      },
    },
    body: {},
    allowConfigWrites: true,
    enforceConfigWritesEnabled: () => true,
    validateAppLogSettingsUpdateBody: () => ({
      ok: false,
      status: 400,
      code: "logging_settings_retention_invalid",
      message: "retentionDays must be >= 1",
    }),
    saveSettings: () => {
      throw new Error("should not save");
    },
    setRuntimeSettings: () => {
      throw new Error("should not set");
    },
    runRetentionPurge: () => {
      throw new Error("should not purge");
    },
    writeAdminSuccess: () => {
      throw new Error("should not audit success");
    },
    writeAdminFailure: () => {
      throw new Error("should not audit failure");
    },
    sendConfigWritesDisabled: () => {
      throw new Error("should not send disabled");
    },
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 400,
    code: "logging_settings_retention_invalid",
    message: "retentionDays must be >= 1",
  });
});

test("handleAppLogSettingsUpdate saves settings, purges when enabled, and audits success", () => {
  let setRuntimeCalledWith: AppLogSettings | undefined;
  let purged = 0;
  let successAuditPayload: unknown;
  let responseBody: unknown;

  const nextSettings: AppLogSettings = {
    retentionDays: 14,
    exportRetentionDays: 30,
    purgeIntervalMinutes: 5,
    purgeEnabled: true,
    redactionEnabled: false,
  };

  handleAppLogSettingsUpdate({
    req: {} as never,
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    body: nextSettings,
    allowConfigWrites: true,
    enforceConfigWritesEnabled: () => true,
    validateAppLogSettingsUpdateBody: () => ({ ok: true, data: nextSettings }),
    saveSettings: (settings) => settings,
    setRuntimeSettings: (settings) => {
      setRuntimeCalledWith = settings;
    },
    runRetentionPurge: () => {
      purged += 1;
    },
    writeAdminSuccess: (args) => {
      successAuditPayload = args;
    },
    writeAdminFailure: () => {
      throw new Error("should not audit failure");
    },
    sendConfigWritesDisabled: () => {
      throw new Error("should not send disabled");
    },
    sendError: () => {
      throw new Error("should not send error");
    },
  });

  assert.deepEqual(setRuntimeCalledWith, nextSettings);
  assert.equal(purged, 1);
  assert.deepEqual(successAuditPayload, {
    req: {},
    action: "admin.logging.settings.update",
    payload: nextSettings,
  });
  assert.deepEqual(responseBody, {
    ok: true,
    data: nextSettings,
  });
});
