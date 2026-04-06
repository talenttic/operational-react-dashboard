import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { RuntimeConfigPatch } from "@shared";
import { DEFAULT_CONFIG_PROFILE } from "./runtimeConfig";

export interface ConfigStore {
  readPatch: (profile: string) => RuntimeConfigPatch | null;
  savePatch: (profile: string, patch: RuntimeConfigPatch) => void;
  readPluginStatuses: (profile: string) => Record<string, "active" | "inactive">;
  savePluginStatuses: (
    profile: string,
    statuses: Record<string, "active" | "inactive">,
  ) => void;
}

const CONFIG_KEY_LEGACY = "runtime_config_patch";
const CONFIG_KEY_PREFIX = "runtime_config_patch:";
const PLUGIN_STATUS_KEY_PREFIX = "plugin_status:";

export const sanitizePluginStatusMap = (
  value: unknown,
): Record<string, "active" | "inactive"> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const output: Record<string, "active" | "inactive"> = {};
  for (const [pluginId, status] of Object.entries(value)) {
    if (!pluginId.trim()) {
      continue;
    }
    if (status === "active" || status === "inactive") {
      output[pluginId] = status;
    }
  }
  return output;
};

export class SqliteConfigStore implements ConfigStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  private getConfigKey(profile: string): string {
    return `${CONFIG_KEY_PREFIX}${profile}`;
  }

  private getPluginStatusKey(profile: string): string {
    return `${PLUGIN_STATUS_KEY_PREFIX}${profile}`;
  }

  readPatch(profile: string): RuntimeConfigPatch | null {
    const profileKey = this.getConfigKey(profile);
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(profileKey) as { value: string } | undefined;

    if (row) {
      try {
        return JSON.parse(row.value) as RuntimeConfigPatch;
      } catch {
        return null;
      }
    }

    if (profile !== DEFAULT_CONFIG_PROFILE) {
      return null;
    }

    const legacyRow = this.db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(CONFIG_KEY_LEGACY) as { value: string } | undefined;

    if (!legacyRow) {
      return null;
    }

    try {
      return JSON.parse(legacyRow.value) as RuntimeConfigPatch;
    } catch {
      return null;
    }
  }

  savePatch(profile: string, patch: RuntimeConfigPatch): void {
    const key = this.getConfigKey(profile);
    this.db
      .prepare(
        `
          INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
      )
      .run(key, JSON.stringify(patch), new Date().toISOString());
  }

  readPluginStatuses(profile: string): Record<string, "active" | "inactive"> {
    const key = this.getPluginStatusKey(profile);
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(key) as { value: string } | undefined;

    if (!row) {
      return {};
    }

    try {
      return sanitizePluginStatusMap(JSON.parse(row.value));
    } catch {
      return {};
    }
  }

  savePluginStatuses(profile: string, statuses: Record<string, "active" | "inactive">): void {
    const key = this.getPluginStatusKey(profile);
    this.db
      .prepare(
        `
          INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
      )
      .run(key, JSON.stringify(statuses), new Date().toISOString());
  }
}
