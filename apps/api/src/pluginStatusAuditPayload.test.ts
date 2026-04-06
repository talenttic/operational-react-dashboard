import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPluginStatusTransitionFailureAuditPayload } from "./pluginStatusAuditPayload";

test("buildPluginStatusTransitionFailureAuditPayload includes inactive dependencies when present", () => {
  const payload = buildPluginStatusTransitionFailureAuditPayload({
    profile: "default",
    pluginId: "custom-notifications",
    pluginStatus: "active",
    transition: {
      ok: false,
      status: 409,
      code: "plugin_dependency_inactive",
      message: "Cannot activate",
      reason: "dependencies_inactive",
      inactiveDependencies: ["custom-webhooks"],
    },
  });

  assert.deepEqual(payload, {
    profile: "default",
    pluginId: "custom-notifications",
    pluginStatus: "active",
    reason: "dependencies_inactive",
    inactiveDependencies: ["custom-webhooks"],
  });
});

test("buildPluginStatusTransitionFailureAuditPayload includes active dependents when present", () => {
  const payload = buildPluginStatusTransitionFailureAuditPayload({
    profile: "default",
    pluginId: "integration-hub",
    pluginStatus: "inactive",
    transition: {
      ok: false,
      status: 409,
      code: "plugin_dependency_required_by_active",
      message: "Cannot deactivate",
      reason: "active_dependents",
      activeDependents: ["ai-workflow-orchestrator"],
    },
  });

  assert.deepEqual(payload, {
    profile: "default",
    pluginId: "integration-hub",
    pluginStatus: "inactive",
    reason: "active_dependents",
    activeDependents: ["ai-workflow-orchestrator"],
  });
});

test("buildPluginStatusTransitionFailureAuditPayload returns base payload for required plugin failure", () => {
  const payload = buildPluginStatusTransitionFailureAuditPayload({
    profile: "default",
    pluginId: "core-dashboard",
    pluginStatus: "inactive",
    transition: {
      ok: false,
      status: 409,
      code: "plugin_status_required",
      message: "required",
      reason: "plugin_required",
    },
  });

  assert.deepEqual(payload, {
    profile: "default",
    pluginId: "core-dashboard",
    pluginStatus: "inactive",
    reason: "plugin_required",
  });
});
