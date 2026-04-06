import assert from "node:assert/strict";
import { test } from "node:test";
import { handlePluginStatusUpdate } from "./pluginStatusRoute";

test("handlePluginStatusUpdate sends parse validation errors", () => {
  const calls: { error?: unknown } = {};
  handlePluginStatusUpdate({
    req: {} as never,
    res: { json: () => ({}) as never },
    profile: "default",
    pluginIdParam: "",
    statusValue: "active",
    readPluginStatuses: () => ({}),
    savePluginStatuses: () => {},
    requiredPluginIds: ["core-dashboard"],
    pluginDependencyMap: {},
    sendError: (status, code, message) => {
      calls.error = { status, code, message };
    },
    writeAdminSuccess: () => {},
    writeAdminFailure: () => {},
  });

  assert.deepEqual(calls.error, {
    status: 400,
    code: "plugin_id_invalid",
    message: "Plugin id is required",
  });
});

test("handlePluginStatusUpdate audits transition failures and sends conflict error", () => {
  const calls: { failure?: unknown; error?: unknown } = {};
  handlePluginStatusUpdate({
    req: {} as never,
    res: { json: () => ({}) as never },
    profile: "default",
    pluginIdParam: "custom-notifications",
    statusValue: "active",
    readPluginStatuses: () => ({ "custom-webhooks": "inactive" }),
    savePluginStatuses: () => {},
    requiredPluginIds: ["core-dashboard"],
    pluginDependencyMap: {
      "custom-notifications": ["custom-webhooks"],
    },
    sendError: (status, code, message) => {
      calls.error = { status, code, message };
    },
    writeAdminSuccess: () => {},
    writeAdminFailure: ({ action, payload }) => {
      calls.failure = { action, payload };
    },
  });

  assert.deepEqual(calls.error, {
    status: 409,
    code: "plugin_dependency_inactive",
    message: 'Cannot activate "custom-notifications" while dependencies are inactive: custom-webhooks',
  });
  assert.deepEqual(calls.failure, {
    action: "admin.plugins.status.update",
    payload: {
      profile: "default",
      pluginId: "custom-notifications",
      pluginStatus: "active",
      reason: "dependencies_inactive",
      inactiveDependencies: ["custom-webhooks"],
    },
  });
});

test("handlePluginStatusUpdate saves statuses, audits success, and returns response", () => {
  const calls: { saved?: unknown; success?: unknown; response?: unknown } = {};
  handlePluginStatusUpdate({
    req: {} as never,
    res: {
      json: (payload) => {
        calls.response = payload;
        return {} as never;
      },
    },
    profile: "default",
    pluginIdParam: "custom-webhooks",
    statusValue: "inactive",
    readPluginStatuses: () => ({ "custom-notifications": "inactive" }),
    savePluginStatuses: (profile, statuses) => {
      calls.saved = { profile, statuses };
    },
    requiredPluginIds: ["core-dashboard"],
    pluginDependencyMap: {
      "custom-notifications": ["custom-webhooks"],
    },
    sendError: () => {},
    writeAdminSuccess: ({ action, payload }) => {
      calls.success = { action, payload };
    },
    writeAdminFailure: () => {},
  });

  assert.deepEqual(calls.saved, {
    profile: "default",
    statuses: {
      "custom-notifications": "inactive",
      "custom-webhooks": "inactive",
    },
  });
  assert.deepEqual(calls.success, {
    action: "admin.plugins.status.update",
    payload: {
      profile: "default",
      pluginId: "custom-webhooks",
      pluginStatus: "inactive",
    },
  });
  assert.deepEqual(calls.response, {
    ok: true,
    profile: "default",
    statuses: {
      "custom-notifications": "inactive",
      "custom-webhooks": "inactive",
    },
  });
});
