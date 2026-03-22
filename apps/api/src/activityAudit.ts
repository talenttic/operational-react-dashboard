import { DatabaseSync } from "node:sqlite";
import type { AppUser } from "@shared";

export type ActivityAuditCategory = "auth" | "admin";
export type ActivityAuditStatus = "success" | "failure";

export interface ActivityAuditLog {
  id: string;
  timestamp: string;
  category: ActivityAuditCategory;
  action: string;
  status: ActivityAuditStatus;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRole: AppUser["role"] | null;
  targetUserId: string | null;
  targetEmail: string | null;
  sourceIp: string;
  payload: unknown;
}

export interface ActivityAuditListFilters {
  limit?: number;
  category?: string;
  action?: string;
  status?: string;
  actor?: string;
  from?: string;
  to?: string;
}

export class SqliteActivityAuditStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS activity_audit_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        category TEXT NOT NULL,
        action TEXT NOT NULL,
        status TEXT NOT NULL,
        actor_user_id TEXT,
        actor_email TEXT,
        actor_role TEXT,
        target_user_id TEXT,
        target_email TEXT,
        source_ip TEXT NOT NULL,
        payload TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_activity_audit_logs_timestamp
        ON activity_audit_logs(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_activity_audit_logs_category_action
        ON activity_audit_logs(category, action);
    `);
  }

  record(input: {
    category: ActivityAuditCategory;
    action: string;
    status: ActivityAuditStatus;
    actor?: AppUser | null;
    targetUserId?: string | null;
    targetEmail?: string | null;
    sourceIp?: string;
    payload?: unknown;
    timestamp?: string;
  }): ActivityAuditLog {
    const timestamp = input.timestamp ?? new Date().toISOString();
    const row: ActivityAuditLog = {
      id: `activity_${crypto.randomUUID()}`,
      timestamp,
      category: input.category,
      action: input.action,
      status: input.status,
      actorUserId: input.actor?.id ?? null,
      actorEmail: input.actor?.email ?? null,
      actorRole: input.actor?.role ?? null,
      targetUserId: input.targetUserId ?? null,
      targetEmail: input.targetEmail ?? null,
      sourceIp: input.sourceIp ?? "",
      payload: input.payload ?? {},
    };

    this.db
      .prepare(
        `
          INSERT INTO activity_audit_logs (
            id,
            timestamp,
            category,
            action,
            status,
            actor_user_id,
            actor_email,
            actor_role,
            target_user_id,
            target_email,
            source_ip,
            payload
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        row.id,
        row.timestamp,
        row.category,
        row.action,
        row.status,
        row.actorUserId,
        row.actorEmail,
        row.actorRole,
        row.targetUserId,
        row.targetEmail,
        row.sourceIp,
        JSON.stringify(row.payload),
      );

    return row;
  }

  list(filters: ActivityAuditListFilters = {}): ActivityAuditLog[] {
    const normalizedLimit = Math.max(1, Math.min(filters.limit ?? 100, 500));
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.category?.trim()) {
      conditions.push("category = ?");
      params.push(filters.category.trim());
    }
    if (filters.action?.trim()) {
      conditions.push("action LIKE ?");
      params.push(`%${filters.action.trim()}%`);
    }
    if (filters.status?.trim()) {
      conditions.push("status = ?");
      params.push(filters.status.trim());
    }
    if (filters.actor?.trim()) {
      conditions.push("(actor_email LIKE ? OR actor_user_id LIKE ?)");
      const actorPattern = `%${filters.actor.trim()}%`;
      params.push(actorPattern, actorPattern);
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
            category,
            action,
            status,
            actor_user_id AS actorUserId,
            actor_email AS actorEmail,
            actor_role AS actorRole,
            target_user_id AS targetUserId,
            target_email AS targetEmail,
            source_ip AS sourceIp,
            payload
          FROM activity_audit_logs
          ${whereClause}
          ORDER BY timestamp DESC
          LIMIT ?
        `,
      )
      .all(...params, normalizedLimit) as Array<
        Omit<ActivityAuditLog, "payload" | "category" | "status"> & {
          category: string;
          status: string;
          payload: string;
        }
      >;

    return rows.map((row) => ({
      ...row,
      category: row.category === "admin" ? "admin" : "auth",
      status: row.status === "failure" ? "failure" : "success",
      payload: (() => {
        try {
          return JSON.parse(row.payload) as unknown;
        } catch {
          return row.payload;
        }
      })(),
    }));
  }

  purgeOlderThan(retentionDays: number): number {
    const safeRetentionDays = Math.max(1, Math.floor(retentionDays));
    const cutoff = new Date(Date.now() - safeRetentionDays * 24 * 60 * 60 * 1000).toISOString();
    const result = this.db
      .prepare(
        `
          DELETE FROM activity_audit_logs
          WHERE timestamp < ?
        `,
      )
      .run(cutoff);
    return Number(result.changes ?? 0);
  }
}
