import { DatabaseSync } from "node:sqlite";

export type AppLogLevel = "debug" | "info" | "warn" | "error";
export type AppLogDirection = "in" | "out" | "internal";

export interface AppLogEntry {
  id: string;
  timestamp: string;
  level: AppLogLevel;
  direction: AppLogDirection;
  source: string;
  path: string;
  method: string;
  statusCode: number | null;
  correlationId: string;
  traceId: string;
  actorUserId: string | null;
  actorEmail: string | null;
  message: string;
  payload: unknown;
}

export interface AppLogListFilters {
  limit?: number;
  level?: string;
  source?: string;
  direction?: string;
  method?: string;
  path?: string;
  actor?: string;
  query?: string;
  correlationId?: string;
  traceId?: string;
  statusMin?: number;
  statusMax?: number;
  from?: string;
  to?: string;
}

export interface AppLogSettings {
  retentionDays: number;
  exportRetentionDays: number;
  purgeIntervalMinutes: number;
  purgeEnabled: boolean;
  redactionEnabled: boolean;
}

export interface AppLogSavedView {
  id: string;
  ownerUserId: string;
  name: string;
  filters: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface AppLogExportEvent {
  id: string;
  ownerUserId: string;
  ownerEmail: string | null;
  format: "csv" | "json";
  filterSnapshot: Record<string, string>;
  rowCount: number;
  createdAt: string;
}

export interface AppLogExportEventFilters {
  owner?: string;
  format?: "csv" | "json";
  from?: string;
  to?: string;
  limit?: number;
}

export class SqliteAppLogStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        level TEXT NOT NULL,
        direction TEXT NOT NULL,
        source TEXT NOT NULL,
        path TEXT NOT NULL,
        method TEXT NOT NULL,
        status_code INTEGER,
        correlation_id TEXT NOT NULL,
        trace_id TEXT NOT NULL,
        actor_user_id TEXT,
        actor_email TEXT,
        message TEXT NOT NULL,
        payload TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_app_logs_timestamp ON app_logs(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_app_logs_level ON app_logs(level);
      CREATE INDEX IF NOT EXISTS idx_app_logs_path_method ON app_logs(path, method);
      CREATE INDEX IF NOT EXISTS idx_app_logs_correlation_id ON app_logs(correlation_id);
      CREATE INDEX IF NOT EXISTS idx_app_logs_trace_id ON app_logs(trace_id);
      CREATE INDEX IF NOT EXISTS idx_app_logs_actor_email ON app_logs(actor_email);

      CREATE TABLE IF NOT EXISTS app_log_settings (
        id TEXT PRIMARY KEY,
        retention_days INTEGER NOT NULL,
        export_retention_days INTEGER NOT NULL DEFAULT 90,
        purge_interval_minutes INTEGER NOT NULL,
        purge_enabled INTEGER NOT NULL,
        redaction_enabled INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS log_saved_views (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        filters TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_log_saved_views_owner ON log_saved_views(owner_user_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS log_export_events (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        owner_email TEXT,
        format TEXT NOT NULL,
        filter_snapshot TEXT NOT NULL,
        row_count INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_log_export_events_owner ON log_export_events(owner_user_id, created_at DESC);
    `);

    try {
      this.db.exec(`
        ALTER TABLE app_log_settings ADD COLUMN export_retention_days INTEGER NOT NULL DEFAULT 90;
      `);
    } catch {
      // Column already exists on upgraded databases.
    }
  }

  record(input: Omit<AppLogEntry, "id">): AppLogEntry {
    const entry: AppLogEntry = {
      id: `log_${crypto.randomUUID()}`,
      ...input,
    };

    this.db
      .prepare(
        `
          INSERT INTO app_logs (
            id, timestamp, level, direction, source, path, method, status_code,
            correlation_id, trace_id, actor_user_id, actor_email, message, payload
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        entry.id,
        entry.timestamp,
        entry.level,
        entry.direction,
        entry.source,
        entry.path,
        entry.method,
        entry.statusCode,
        entry.correlationId,
        entry.traceId,
        entry.actorUserId,
        entry.actorEmail,
        entry.message,
        JSON.stringify(entry.payload ?? {}),
      );

    return entry;
  }

  list(filters: AppLogListFilters = {}): AppLogEntry[] {
    const normalizedLimit = Math.max(1, Math.min(filters.limit ?? 200, 1000));
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.level?.trim()) {
      conditions.push("level = ?");
      params.push(filters.level.trim());
    }
    if (filters.source?.trim()) {
      conditions.push("source = ?");
      params.push(filters.source.trim());
    }
    if (filters.direction?.trim()) {
      conditions.push("direction = ?");
      params.push(filters.direction.trim());
    }
    if (filters.method?.trim()) {
      conditions.push("method = ?");
      params.push(filters.method.trim().toUpperCase());
    }
    if (filters.path?.trim()) {
      conditions.push("path LIKE ?");
      params.push(`%${filters.path.trim()}%`);
    }
    if (filters.actor?.trim()) {
      conditions.push("(actor_email LIKE ? OR actor_user_id LIKE ?)");
      const actorPattern = `%${filters.actor.trim()}%`;
      params.push(actorPattern, actorPattern);
    }
    if (filters.query?.trim()) {
      conditions.push("(message LIKE ? OR payload LIKE ?)");
      const queryPattern = `%${filters.query.trim()}%`;
      params.push(queryPattern, queryPattern);
    }
    if (filters.correlationId?.trim()) {
      conditions.push("correlation_id = ?");
      params.push(filters.correlationId.trim());
    }
    if (filters.traceId?.trim()) {
      conditions.push("trace_id = ?");
      params.push(filters.traceId.trim());
    }
    if (Number.isFinite(filters.statusMin)) {
      conditions.push("COALESCE(status_code, 0) >= ?");
      params.push(Number(filters.statusMin));
    }
    if (Number.isFinite(filters.statusMax)) {
      conditions.push("COALESCE(status_code, 0) <= ?");
      params.push(Number(filters.statusMax));
    }
    if (filters.from?.trim()) {
      conditions.push("timestamp >= ?");
      params.push(filters.from.trim());
    }
    if (filters.to?.trim()) {
      conditions.push("timestamp <= ?");
      params.push(filters.to.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            timestamp,
            level,
            direction,
            source,
            path,
            method,
            status_code AS statusCode,
            correlation_id AS correlationId,
            trace_id AS traceId,
            actor_user_id AS actorUserId,
            actor_email AS actorEmail,
            message,
            payload
          FROM app_logs
          ${whereClause}
          ORDER BY timestamp DESC
          LIMIT ?
        `,
      )
      .all(...params, normalizedLimit) as Array<
        Omit<AppLogEntry, "payload" | "level" | "direction"> & {
          level: string;
          direction: string;
          payload: string;
        }
      >;

    return rows.map((row) => ({
      ...row,
      level:
        row.level === "debug" || row.level === "warn" || row.level === "error" ? row.level : "info",
      direction: row.direction === "in" || row.direction === "internal" ? row.direction : "out",
      payload: (() => {
        try {
          return JSON.parse(row.payload) as unknown;
        } catch {
          return row.payload;
        }
      })(),
    }));
  }

  readSettings(defaults: AppLogSettings): AppLogSettings {
    const row = this.db
      .prepare(
        `
          SELECT
            retention_days AS retentionDays,
            export_retention_days AS exportRetentionDays,
            purge_interval_minutes AS purgeIntervalMinutes,
            purge_enabled AS purgeEnabled,
            redaction_enabled AS redactionEnabled
          FROM app_log_settings
          WHERE id = 'default'
        `,
      )
      .get() as
      | {
          retentionDays: number;
          exportRetentionDays: number;
          purgeIntervalMinutes: number;
          purgeEnabled: number;
          redactionEnabled: number;
        }
      | undefined;

    if (!row) {
      return {
        retentionDays: Math.max(1, Math.floor(defaults.retentionDays)),
        exportRetentionDays: Math.max(1, Math.floor(defaults.exportRetentionDays)),
        purgeIntervalMinutes: Math.max(1, Math.floor(defaults.purgeIntervalMinutes)),
        purgeEnabled: Boolean(defaults.purgeEnabled),
        redactionEnabled: Boolean(defaults.redactionEnabled),
      };
    }

    return {
      retentionDays: Math.max(1, Math.floor(Number(row.retentionDays) || defaults.retentionDays)),
      exportRetentionDays: Math.max(
        1,
        Math.floor(Number(row.exportRetentionDays) || defaults.exportRetentionDays),
      ),
      purgeIntervalMinutes: Math.max(
        1,
        Math.floor(Number(row.purgeIntervalMinutes) || defaults.purgeIntervalMinutes),
      ),
      purgeEnabled: row.purgeEnabled === 1,
      redactionEnabled: row.redactionEnabled === 1,
    };
  }

  saveSettings(input: AppLogSettings): AppLogSettings {
    const normalized: AppLogSettings = {
      retentionDays: Math.max(1, Math.floor(input.retentionDays)),
      exportRetentionDays: Math.max(1, Math.floor(input.exportRetentionDays)),
      purgeIntervalMinutes: Math.max(1, Math.floor(input.purgeIntervalMinutes)),
      purgeEnabled: Boolean(input.purgeEnabled),
      redactionEnabled: Boolean(input.redactionEnabled),
    };

    this.db
      .prepare(
        `
          INSERT INTO app_log_settings (
            id, retention_days, export_retention_days, purge_interval_minutes, purge_enabled, redaction_enabled, updated_at
          ) VALUES ('default', ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            retention_days = excluded.retention_days,
            export_retention_days = excluded.export_retention_days,
            purge_interval_minutes = excluded.purge_interval_minutes,
            purge_enabled = excluded.purge_enabled,
            redaction_enabled = excluded.redaction_enabled,
            updated_at = excluded.updated_at
        `,
      )
      .run(
        normalized.retentionDays,
        normalized.exportRetentionDays,
        normalized.purgeIntervalMinutes,
        normalized.purgeEnabled ? 1 : 0,
        normalized.redactionEnabled ? 1 : 0,
        new Date().toISOString(),
      );

    return normalized;
  }

  purgeOlderThan(retentionDays: number): number {
    const safeRetentionDays = Math.max(1, Math.floor(retentionDays));
    const cutoff = new Date(Date.now() - safeRetentionDays * 24 * 60 * 60 * 1000).toISOString();
    const result = this.db.prepare("DELETE FROM app_logs WHERE timestamp < ?").run(cutoff);
    return Number(result.changes ?? 0);
  }

  countOlderThan(retentionDays: number): number {
    const safeRetentionDays = Math.max(1, Math.floor(retentionDays));
    const cutoff = new Date(Date.now() - safeRetentionDays * 24 * 60 * 60 * 1000).toISOString();
    const row = this.db
      .prepare("SELECT COUNT(1) AS total FROM app_logs WHERE timestamp < ?")
      .get(cutoff) as { total?: number } | undefined;
    return Number(row?.total ?? 0);
  }

  purgeExportEventsOlderThan(retentionDays: number): number {
    const safeRetentionDays = Math.max(1, Math.floor(retentionDays));
    const cutoff = new Date(Date.now() - safeRetentionDays * 24 * 60 * 60 * 1000).toISOString();
    const result = this.db
      .prepare("DELETE FROM log_export_events WHERE created_at < ?")
      .run(cutoff);
    return Number(result.changes ?? 0);
  }

  countExportEventsOlderThan(retentionDays: number): number {
    const safeRetentionDays = Math.max(1, Math.floor(retentionDays));
    const cutoff = new Date(Date.now() - safeRetentionDays * 24 * 60 * 60 * 1000).toISOString();
    const row = this.db
      .prepare("SELECT COUNT(1) AS total FROM log_export_events WHERE created_at < ?")
      .get(cutoff) as { total?: number } | undefined;
    return Number(row?.total ?? 0);
  }

  listSavedViews(ownerUserId: string, limit = 100): AppLogSavedView[] {
    const normalizedLimit = Math.max(1, Math.min(Math.floor(limit), 200));
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            owner_user_id AS ownerUserId,
            name,
            filters,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM log_saved_views
          WHERE owner_user_id = ?
          ORDER BY updated_at DESC
          LIMIT ?
        `,
      )
      .all(ownerUserId, normalizedLimit) as Array<
        Omit<AppLogSavedView, "filters"> & {
          filters: string;
        }
      >;

    return rows.map((row) => ({
      ...row,
      filters: (() => {
        try {
          const parsed = JSON.parse(row.filters) as unknown;
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return {};
          }
          const output: Record<string, string> = {};
          for (const [key, value] of Object.entries(parsed)) {
            if (typeof value === "string") {
              output[key] = value;
            }
          }
          return output;
        } catch {
          return {};
        }
      })(),
    }));
  }

  createSavedView(input: {
    ownerUserId: string;
    name: string;
    filters: Record<string, string>;
  }): AppLogSavedView {
    const now = new Date().toISOString();
    const entry: AppLogSavedView = {
      id: `view_${crypto.randomUUID()}`,
      ownerUserId: input.ownerUserId,
      name: input.name.trim(),
      filters: input.filters,
      createdAt: now,
      updatedAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO log_saved_views (id, owner_user_id, name, filters, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        entry.id,
        entry.ownerUserId,
        entry.name,
        JSON.stringify(entry.filters),
        entry.createdAt,
        entry.updatedAt,
      );

    return entry;
  }

  deleteSavedView(id: string, ownerUserId: string): boolean {
    const result = this.db
      .prepare("DELETE FROM log_saved_views WHERE id = ? AND owner_user_id = ?")
      .run(id, ownerUserId);
    return Number(result.changes ?? 0) > 0;
  }

  recordExportEvent(input: {
    ownerUserId: string;
    ownerEmail: string | null;
    format: "csv" | "json";
    filterSnapshot: Record<string, string>;
    rowCount: number;
  }): AppLogExportEvent {
    const event: AppLogExportEvent = {
      id: `export_${crypto.randomUUID()}`,
      ownerUserId: input.ownerUserId,
      ownerEmail: input.ownerEmail,
      format: input.format,
      filterSnapshot: input.filterSnapshot,
      rowCount: Math.max(0, Math.floor(input.rowCount)),
      createdAt: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
          INSERT INTO log_export_events (
            id, owner_user_id, owner_email, format, filter_snapshot, row_count, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        event.id,
        event.ownerUserId,
        event.ownerEmail,
        event.format,
        JSON.stringify(event.filterSnapshot),
        event.rowCount,
        event.createdAt,
      );

    return event;
  }

  listExportEvents(ownerUserId: string, limit = 50): AppLogExportEvent[] {
    const normalizedLimit = Math.max(1, Math.min(Math.floor(limit), 200));
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            owner_user_id AS ownerUserId,
            owner_email AS ownerEmail,
            format,
            filter_snapshot AS filterSnapshot,
            row_count AS rowCount,
            created_at AS createdAt
          FROM log_export_events
          WHERE owner_user_id = ?
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(ownerUserId, normalizedLimit) as Array<
        Omit<AppLogExportEvent, "filterSnapshot" | "format"> & {
          filterSnapshot: string;
          format: string;
        }
      >;

    return rows.map((row) => ({
      ...row,
      format: row.format === "csv" ? "csv" : "json",
      filterSnapshot: (() => {
        try {
          const parsed = JSON.parse(row.filterSnapshot) as unknown;
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return {};
          }
          const output: Record<string, string> = {};
          for (const [key, value] of Object.entries(parsed)) {
            if (typeof value === "string") {
              output[key] = value;
            }
          }
          return output;
        } catch {
          return {};
        }
      })(),
    }));
  }

  listAllExportEvents(filters: AppLogExportEventFilters = {}): AppLogExportEvent[] {
    const normalizedLimit = Math.max(1, Math.min(Math.floor(filters.limit ?? 100), 500));
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.owner?.trim()) {
      const pattern = `%${filters.owner.trim()}%`;
      conditions.push("(owner_user_id LIKE ? OR owner_email LIKE ?)");
      params.push(pattern, pattern);
    }
    if (filters.format === "csv" || filters.format === "json") {
      conditions.push("format = ?");
      params.push(filters.format);
    }
    if (filters.from?.trim()) {
      conditions.push("created_at >= ?");
      params.push(filters.from.trim());
    }
    if (filters.to?.trim()) {
      conditions.push("created_at <= ?");
      params.push(filters.to.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            owner_user_id AS ownerUserId,
            owner_email AS ownerEmail,
            format,
            filter_snapshot AS filterSnapshot,
            row_count AS rowCount,
            created_at AS createdAt
          FROM log_export_events
          ${whereClause}
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(...params, normalizedLimit) as Array<
        Omit<AppLogExportEvent, "filterSnapshot" | "format"> & {
          filterSnapshot: string;
          format: string;
        }
      >;

    return rows.map((row) => ({
      ...row,
      format: row.format === "csv" ? "csv" : "json",
      filterSnapshot: (() => {
        try {
          const parsed = JSON.parse(row.filterSnapshot) as unknown;
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return {};
          }
          const output: Record<string, string> = {};
          for (const [key, value] of Object.entries(parsed)) {
            if (typeof value === "string") {
              output[key] = value;
            }
          }
          return output;
        } catch {
          return {};
        }
      })(),
    }));
  }
}
