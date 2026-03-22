import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { AppUser } from "@shared";

interface SessionRow {
  id: string;
  user_id: string;
  user_json: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
}

export interface AppSessionView {
  id: string;
  userId: string;
  user: AppUser;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokedReason: string | null;
}

export class SqliteSessionStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        user_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        revoked_at TEXT,
        revoked_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_app_sessions_user_id ON app_sessions (user_id);
      CREATE INDEX IF NOT EXISTS idx_app_sessions_expires_at ON app_sessions (expires_at);
    `);
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }

  createSession(user: AppUser, ttlMinutes: number): { token: string; expiresAt: number } {
    const token = crypto.randomUUID();
    const tokenHash = this.hashToken(token);
    const now = new Date();
    const expiresAt = now.getTime() + Math.max(1, ttlMinutes) * 60 * 1000;
    const expiresAtIso = new Date(expiresAt).toISOString();
    const nowIso = now.toISOString();

    this.db
      .prepare(
        `
          INSERT INTO app_sessions (id, user_id, token_hash, user_json, created_at, expires_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `sess_${crypto.randomUUID()}`,
        user.id,
        tokenHash,
        JSON.stringify(user),
        nowIso,
        expiresAtIso,
      );

    return { token, expiresAt };
  }

  getActiveSession(token: string): { user: AppUser; expiresAt: number } | null {
    const tokenHash = this.hashToken(token);
    const row = this.db
      .prepare(
        `
          SELECT user_json, expires_at
          FROM app_sessions
          WHERE token_hash = ?
            AND revoked_at IS NULL
          LIMIT 1
        `,
      )
      .get(tokenHash) as SessionRow | undefined;

    if (!row) {
      return null;
    }

    const expiresAt = new Date(row.expires_at).getTime();
    if (Number.isNaN(expiresAt) || Date.now() > expiresAt) {
      this.revokeSession(token, "expired");
      return null;
    }

    try {
      const user = JSON.parse(row.user_json) as AppUser;
      return { user, expiresAt };
    } catch {
      this.revokeSession(token, "invalid_session_payload");
      return null;
    }
  }

  revokeSession(token: string, reason = "logout"): number {
    const tokenHash = this.hashToken(token);
    const result = this.db
      .prepare(
        `
          UPDATE app_sessions
          SET revoked_at = ?, revoked_reason = ?
          WHERE token_hash = ?
            AND revoked_at IS NULL
        `,
      )
      .run(new Date().toISOString(), reason, tokenHash);
    return Number(result.changes ?? 0);
  }

  revokeUserSessions(userId: string, reason = "logout_all"): number {
    const result = this.db
      .prepare(
        `
          UPDATE app_sessions
          SET revoked_at = ?, revoked_reason = ?
          WHERE user_id = ?
            AND revoked_at IS NULL
        `,
      )
      .run(new Date().toISOString(), reason, userId);
    return Number(result.changes ?? 0);
  }

  listSessions(options?: {
    userId?: string;
    includeRevoked?: boolean;
    limit?: number;
  }): AppSessionView[] {
    const includeRevoked = options?.includeRevoked === true;
    const limit = Math.max(1, Math.min(500, options?.limit ?? 100));
    const userId = options?.userId;

    let rows: SessionRow[];
    if (userId) {
      rows = this.db
        .prepare(
          `
            SELECT id, user_id, user_json, created_at, expires_at, revoked_at, revoked_reason
            FROM app_sessions
            WHERE user_id = ?
              AND (? = 1 OR revoked_at IS NULL)
            ORDER BY created_at DESC
            LIMIT ?
          `,
        )
        .all(userId, includeRevoked ? 1 : 0, limit) as unknown as SessionRow[];
    } else {
      rows = this.db
        .prepare(
          `
            SELECT id, user_id, user_json, created_at, expires_at, revoked_at, revoked_reason
            FROM app_sessions
            WHERE (? = 1 OR revoked_at IS NULL)
            ORDER BY created_at DESC
            LIMIT ?
          `,
        )
        .all(includeRevoked ? 1 : 0, limit) as unknown as SessionRow[];
    }

    return rows.flatMap((row) => {
      try {
        const user = JSON.parse(row.user_json) as AppUser;
        return [
          {
            id: row.id,
            userId: row.user_id,
            user,
            createdAt: row.created_at,
            expiresAt: row.expires_at,
            revokedAt: row.revoked_at,
            revokedReason: row.revoked_reason,
          },
        ];
      } catch {
        return [];
      }
    });
  }

  findSessionById(id: string): AppSessionView | null {
    const row = this.db
      .prepare(
        `
          SELECT id, user_id, user_json, created_at, expires_at, revoked_at, revoked_reason
          FROM app_sessions
          WHERE id = ?
          LIMIT 1
        `,
      )
      .get(id) as SessionRow | undefined;

    if (!row) {
      return null;
    }

    try {
      const user = JSON.parse(row.user_json) as AppUser;
      return {
        id: row.id,
        userId: row.user_id,
        user,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        revokedReason: row.revoked_reason,
      };
    } catch {
      return null;
    }
  }

  revokeSessionById(id: string, reason = "admin_revoke"): number {
    const result = this.db
      .prepare(
        `
          UPDATE app_sessions
          SET revoked_at = ?, revoked_reason = ?
          WHERE id = ?
            AND revoked_at IS NULL
        `,
      )
      .run(new Date().toISOString(), reason, id);
    return Number(result.changes ?? 0);
  }

  getSessionIdForToken(token: string): string | null {
    const tokenHash = this.hashToken(token);
    const row = this.db
      .prepare(
        `
          SELECT id
          FROM app_sessions
          WHERE token_hash = ?
            AND revoked_at IS NULL
          LIMIT 1
        `,
      )
      .get(tokenHash) as { id: string } | undefined;
    return row?.id ?? null;
  }
}
