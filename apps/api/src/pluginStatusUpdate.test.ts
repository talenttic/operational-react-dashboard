import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePluginStatusUpdateInput, validatePluginStatusTransition } from "./pluginStatusUpdate";

test("parsePluginStatusUpdateInput validates plugin id and status", () => {
  assert.deepEqual(parsePluginStatusUpdateInput(" custom-webhooks ", "active"), {
    ok: true,
    pluginId: "custom-webhooks",
    status: "active",
  });

  assert.deepEqual(parsePluginStatusUpdateInput("", "active"), {
    ok: false,
    status: 400,
    code: "plugin_id_invalid",
    message: "Plugin id is required",
  });

  assert.deepEqual(parsePluginStatusUpdateInput("custom-webhooks", "paused"), {
    ok: false,
    status: 400,
    code: "plugin_status_invalid",
    message: "Plugin status must be active or inactive",
  });
});

test("validatePluginStatusTransition blocks required plugin deactivation", () => {
  assert.deepEqual(
    validatePluginStatusTransition({
      pluginId: "core-dashboard",
      status: "inactive",
      existingStatuses: {},
      requiredPluginIds: ["core-dashboard"],
      pluginDependencyMap: {},
    }),
    {
      ok: false,
      status: 409,
      code: "plugin_status_required",
      message: 'Plugin "core-dashboard" is required and cannot be deactivated',
      reason: "plugin_required",
    },
  );
});

test("validatePluginStatusTransition blocks activation with inactive dependencies", () => {
  assert.deepEqual(
    validatePluginStatusTransition({
      pluginId: "custom-notifications",
      status: "active",
      existingStatuses: {
        "custom-webhooks": "inactive",
      },
      requiredPluginIds: ["core-dashboard"],
      pluginDependencyMap: {
        "custom-notifications": ["custom-webhooks"],
      },
    }),
    {
      ok: false,
      status: 409,
      code: "plugin_dependency_inactive",
      message:
        'Cannot activate "custom-notifications" while dependencies are inactive: custom-webhooks',
      reason: "dependencies_inactive",
      inactiveDependencies: ["custom-webhooks"],
    },
  );
});

test("validatePluginStatusTransition blocks deactivation with active dependents", () => {
  assert.deepEqual(
    validatePluginStatusTransition({
      pluginId: "integration-hub",
      status: "inactive",
      existingStatuses: {
        "ai-workflow-orchestrator": "active",
      },
      requiredPluginIds: ["core-dashboard"],
      pluginDependencyMap: {
        "ai-workflow-orchestrator": ["integration-hub"],
      },
    }),
    {
      ok: false,
      status: 409,
      code: "plugin_dependency_required_by_active",
      message:
        'Cannot deactivate "integration-hub" while active plugins depend on it: ai-workflow-orchestrator',
      reason: "active_dependents",
      activeDependents: ["ai-workflow-orchestrator"],
    },
  );
});

test("validatePluginStatusTransition returns merged statuses when transition is valid", () => {
  assert.deepEqual(
    validatePluginStatusTransition({
      pluginId: "custom-webhooks",
      status: "inactive",
      existingStatuses: {
        "custom-notifications": "inactive",
      },
      requiredPluginIds: ["core-dashboard"],
      pluginDependencyMap: {
        "custom-notifications": ["custom-webhooks"],
      },
    }),
    {
      ok: true,
      updatedStatuses: {
        "custom-notifications": "inactive",
        "custom-webhooks": "inactive",
      },
    },
  );
});
