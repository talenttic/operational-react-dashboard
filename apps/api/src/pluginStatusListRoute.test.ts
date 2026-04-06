import assert from "node:assert/strict";
import { test } from "node:test";
import { handlePluginStatusList } from "./pluginStatusListRoute";

test("handlePluginStatusList resolves profile and returns list response", () => {
  let responseBody: unknown;
  handlePluginStatusList({
    req: {} as never,
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    rawProfile: " Staging ",
    getRequestedConfigProfile: (profile) => String(profile).trim().toLowerCase(),
    readPluginStatuses: () => ({
      "core-dashboard": "active",
      "custom-webhooks": "inactive",
    }),
  });

  assert.deepEqual(responseBody, {
    profile: "staging",
    statuses: {
      "core-dashboard": "active",
      "custom-webhooks": "inactive",
    },
  });
});
