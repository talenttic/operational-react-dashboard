import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { DEFAULT_CONFIG_PROFILE } from "./runtimeConfig";
import { SqliteConfigStore, sanitizePluginStatusMap } from "./configStore";

test("sanitizePluginStatusMap keeps only active/inactive entries with non-empty keys", () => {
  assert.deepEqual(
    sanitizePluginStatusMap({
      pluginA: "active",
      pluginB: "inactive",
      pluginC: "paused",
      " ": "active",
    }),
    {
      pluginA: "active",
      pluginB: "inactive",
    },
  );
  assert.deepEqual(sanitizePluginStatusMap(null), {});
});

test("SqliteConfigStore reads/writes patch and falls back to legacy key for default profile", () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "config-store-"));
  const dbPath = path.join(tmp, "app.sqlite");
  try {
    const store = new SqliteConfigStore(dbPath);
    store.savePatch(DEFAULT_CONFIG_PROFILE, { dbConfigEnabled: true });
    assert.deepEqual(store.readPatch(DEFAULT_CONFIG_PROFILE), { dbConfigEnabled: true });

    const legacyDb = new DatabaseSync(dbPath);
    legacyDb
      .prepare(
        `
          INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
      )
      .run("runtime_config_patch", JSON.stringify({ dbConfigEnabled: false }), new Date().toISOString());

    const otherStore = new SqliteConfigStore(path.join(tmp, "legacy.sqlite"));
    const otherDb = new DatabaseSync(path.join(tmp, "legacy.sqlite"));
    otherDb.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    otherDb
      .prepare(
        `
          INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
      )
      .run("runtime_config_patch", JSON.stringify({ dbConfigEnabled: false }), new Date().toISOString());
    assert.deepEqual(otherStore.readPatch(DEFAULT_CONFIG_PROFILE), { dbConfigEnabled: false });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("SqliteConfigStore reads and sanitizes plugin statuses", () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "config-store-status-"));
  const dbPath = path.join(tmp, "app.sqlite");
  try {
    const store = new SqliteConfigStore(dbPath);
    store.savePluginStatuses("default", {
      logs: "active",
      qa: "inactive",
    });
    assert.deepEqual(store.readPluginStatuses("default"), {
      logs: "active",
      qa: "inactive",
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
