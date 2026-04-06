import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPluginStatusListResponse,
  buildPluginStatusUpdateResponse,
  buildPluginStatusUpdateSuccessAuditPayload,
} from "./pluginStatusResponses";

test("buildPluginStatusUpdateSuccessAuditPayload returns stable audit payload shape", () => {
  assert.deepEqual(
    buildPluginStatusUpdateSuccessAuditPayload({
      profile: "staging",
      pluginId: "custom-webhooks",
      pluginStatus: "inactive",
    }),
    {
      profile: "staging",
      pluginId: "custom-webhooks",
      pluginStatus: "inactive",
    },
  );
});

test("buildPluginStatusUpdateResponse returns stable route response shape", () => {
  assert.deepEqual(
    buildPluginStatusUpdateResponse({
      profile: "default",
      statuses: {
        "custom-webhooks": "inactive",
        "custom-notifications": "active",
      },
    }),
    {
      ok: true,
      profile: "default",
      statuses: {
        "custom-webhooks": "inactive",
        "custom-notifications": "active",
      },
    },
  );
});

test("buildPluginStatusListResponse returns stable list response shape", () => {
  assert.deepEqual(
    buildPluginStatusListResponse({
      profile: "staging",
      statuses: {
        "core-dashboard": "active",
      },
    }),
    {
      profile: "staging",
      statuses: {
        "core-dashboard": "active",
      },
    },
  );
});
