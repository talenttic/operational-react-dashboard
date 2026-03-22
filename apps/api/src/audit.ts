import { DatabaseSync } from "node:sqlite";
import type { AppUser } from "@shared";

export interface RbacAuditLog {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: AppUser["role"];
  action: string;
  entityType: string;
  entityId: string;
  payload: unknown;
  sourceIp: string;
}

export interface RbacAuditListFilters {
  limit?: number;
  action?: string;
  actor?: string;
  entity?: string;
  entityType?: string;
  entityId?: string;
  from?: string;
  to?: string;
}

export class SqliteAuditStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rbac_audit_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        actor_user_id TEXT NOT NULL,
        actor_email TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        source_ip TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_rbac_audit_logs_timestamp
        ON rbac_audit_logs(timestamp DESC);
    `);
  }

  record(input: {
    actor: AppUser;
    action: string;
    entityType: string;
    entityId: string;
    payload: unknown;
    sourceIp?: string;
    timestamp?: string;
  }): RbacAuditLog {
    const timestamp = input.timestamp ?? new Date().toISOString();
    const row: RbacAuditLog = {
      id: `audit_${crypto.randomUUID()}`,
      timestamp,
      actorUserId: input.actor.id,
      actorEmail: input.actor.email,
      actorRole: input.actor.role,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      payload: input.payload,
      sourceIp: input.sourceIp ?? "",
    };

    this.db
      .prepare(
        `
          INSERT INTO rbac_audit_logs (
            id,
            timestamp,
            actor_user_id,
            actor_email,
            actor_role,
            action,
            entity_type,
            entity_id,
            payload,
            source_ip
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        row.id,
        row.timestamp,
        row.actorUserId,
        row.actorEmail,
        row.actorRole,
        row.action,
        row.entityType,
        row.entityId,
        JSON.stringify(row.payload ?? {}),
        row.sourceIp,
      );

    return row;
  }

  list(filters: RbacAuditListFilters = {}): RbacAuditLog[] {
    const normalizedLimit = Math.max(1, Math.min(filters.limit ?? 100, 500));
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.action?.trim()) {
      conditions.push("action LIKE ?");
      params.push(`%${filters.action.trim()}%`);
    }

    if (filters.actor?.trim()) {
      conditions.push("(actor_email LIKE ? OR actor_user_id LIKE ?)");
      const pattern = `%${filters.actor.trim()}%`;
      params.push(pattern, pattern);
    }

    if (filters.entity?.trim()) {
      conditions.push("(entity_type LIKE ? OR entity_id LIKE ?)");
      const pattern = `%${filters.entity.trim()}%`;
      params.push(pattern, pattern);
    }

    if (filters.entityType?.trim()) {
      conditions.push("entity_type LIKE ?");
      params.push(`%${filters.entityType.trim()}%`);
    }

    if (filters.entityId?.trim()) {
      conditions.push("entity_id LIKE ?");
      params.push(`%${filters.entityId.trim()}%`);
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
            actor_user_id AS actorUserId,
            actor_email AS actorEmail,
            actor_role AS actorRole,
            action,
            entity_type AS entityType,
            entity_id AS entityId,
            payload,
            source_ip AS sourceIp
          FROM rbac_audit_logs
          ${whereClause}
          ORDER BY timestamp DESC
          LIMIT ?
        `,
      )
      .all(...params, normalizedLimit) as Array<Omit<RbacAuditLog, "payload"> & { payload: string }>;

    return rows.map((row) => ({
      ...row,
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
    const normalizedDays = Number.isFinite(retentionDays) ? Math.max(0, retentionDays) : 90;
    const cutoff = new Date(Date.now() - normalizedDays * 24 * 60 * 60 * 1000).toISOString();
    const result = this.db
      .prepare("DELETE FROM rbac_audit_logs WHERE timestamp < ?")
      .run(cutoff);
    return Number(result.changes);
  }
}
