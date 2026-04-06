import assert from "node:assert/strict";
import { test } from "node:test";
import { readRetentionPreviewQuery } from "./appLogSettingsQueries";

const runtimeSettings = {
  retentionDays: 30,
  exportRetentionDays: 90,
};

test("readRetentionPreviewQuery uses query overrides when provided", () => {
  assert.deepEqual(
    readRetentionPreviewQuery(
      {
        retentionDays: "45",
        exportRetentionDays: "120",
      },
      runtimeSettings,
    ),
    {
      retentionDays: 45,
      exportRetentionDays: 120,
    },
  );
});

test("readRetentionPreviewQuery falls back to runtime defaults when query is absent", () => {
  assert.deepEqual(readRetentionPreviewQuery({}, runtimeSettings), runtimeSettings);
});

test("readRetentionPreviewQuery preserves invalid numeric conversion for route validation", () => {
  const parsed = readRetentionPreviewQuery(
    {
      retentionDays: "bad",
      exportRetentionDays: "also-bad",
    },
    runtimeSettings,
  );
  assert.equal(Number.isNaN(parsed.retentionDays), true);
  assert.equal(Number.isNaN(parsed.exportRetentionDays), true);
});
