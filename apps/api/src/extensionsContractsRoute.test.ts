import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildExtensionsContractsPayload,
  handleExtensionsContractsRead,
} from "./extensionsContractsRoute";

test("buildExtensionsContractsPayload returns stable contracts payload shape", () => {
  assert.deepEqual(
    buildExtensionsContractsPayload({
      extensionContractVersion: "2.0.0",
      minimumSupportedVersion: "1.9.0",
      deprecationWindowDays: 90,
    }),
    {
      extensionContractVersion: "2.0.0",
      minimumSupportedVersion: "1.9.0",
      deprecationWindowDays: 90,
      changelogPath: "CHANGELOG.md",
      upgradeGuidePath: "docs/upgrade-notes.md",
    },
  );
});

test("handleExtensionsContractsRead writes contracts payload", () => {
  let responseBody: unknown;
  handleExtensionsContractsRead({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    extensionContractVersion: "2.0.0",
    minimumSupportedVersion: "1.9.0",
    deprecationWindowDays: 90,
  });

  assert.deepEqual(responseBody, {
    extensionContractVersion: "2.0.0",
    minimumSupportedVersion: "1.9.0",
    deprecationWindowDays: 90,
    changelogPath: "CHANGELOG.md",
    upgradeGuidePath: "docs/upgrade-notes.md",
  });
});
