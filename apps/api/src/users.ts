import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { AppUser } from "@shared";

interface DirectUserRow {
  id: string;
  email: string;
  name: string;
  role: AppUser["role"];
  password_hash: string | null;
  password_salt: string | null;
  auth_source?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface PasswordResetRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  used_at?: string | null;
  created_at?: string;
}

const normalizeEmail = (value: string) => value.trim().toLowerCase();

const hashPassword = (password: string, salt: string): string => {
  return scryptSync(password, salt, 64).toString("base64");
};

const hashResetToken = (token: string): string => createHash("sha256").update(token).digest("hex");

const safeStringEquals = (left: string, right: string): boolean => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
};

export class SqliteUserStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('admin', 'user')),
        password_hash TEXT,
        password_salt TEXT,
        auth_source TEXT NOT NULL DEFAULT 'direct',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS password_resets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES app_users(id)
      );
    `);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_password_resets_user_id ON password_resets(user_id);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_password_resets_token_hash ON password_resets(token_hash);`);
  }

  listUsers(options?: { search?: string; limit?: number; offset?: number }) {
    const limit = Math.max(1, Math.min(200, options?.limit ?? 50));
    const offset = Math.max(0, options?.offset ?? 0);
    const search = options?.search?.trim().toLowerCase() ?? "";
    const pattern = `%${search}%`;

    const rows = this.db
      .prepare(
        `
          SELECT id, email, name, role, auth_source, created_at, updated_at
          FROM app_users
          WHERE (? = '' OR LOWER(email) LIKE ? OR LOWER(name) LIKE ?)
          ORDER BY created_at DESC
          LIMIT ? OFFSET ?
        `,
      )
      .all(search, pattern, pattern, limit, offset) as Array<{
        id: string;
        email: string;
        name: string;
        role: AppUser["role"];
        auth_source: string;
        created_at: string;
        updated_at: string;
      }>;

    const totalRow = this.db
      .prepare(
        `
          SELECT COUNT(1) AS total
          FROM app_users
          WHERE (? = '' OR LOWER(email) LIKE ? OR LOWER(name) LIKE ?)
        `,
      )
      .get(search, pattern, pattern) as { total: number } | undefined;

    return {
      users: rows.map((row) => ({
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        authSource: row.auth_source,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      total: Number(totalRow?.total ?? 0),
      limit,
      offset,
    };
  }

  getUserById(id: string) {
    const row = this.db
      .prepare(
        `
          SELECT id, email, name, role, auth_source, created_at, updated_at
          FROM app_users
          WHERE id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          email: string;
          name: string;
          role: AppUser["role"];
          auth_source: string;
          created_at: string;
          updated_at: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      authSource: row.auth_source,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createDirectUser(input: {
    email: string;
    password: string;
    name: string;
    role: AppUser["role"];
  }): AppUser {
    const email = normalizeEmail(input.email);
    const now = new Date().toISOString();
    const existing = this.db
      .prepare("SELECT id FROM app_users WHERE email = ?")
      .get(email) as { id: string } | undefined;

    if (existing) {
      throw new Error("user_exists");
    }

    const id = `user_${crypto.randomUUID()}`;
    const salt = randomBytes(16).toString("hex");
    const passwordHash = hashPassword(input.password, salt);

    this.db
      .prepare(
        `
          INSERT INTO app_users (id, email, name, role, password_hash, password_salt, auth_source, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'direct', ?, ?)
        `,
      )
      .run(id, email, input.name, input.role, passwordHash, salt, now, now);

    return { id, email, name: input.name, role: input.role };
  }

  updateUserById(
    id: string,
    input: { name?: string; role?: AppUser["role"]; password?: string },
  ) {
    const row = this.db
      .prepare("SELECT id, auth_source FROM app_users WHERE id = ?")
      .get(id) as { id: string; auth_source: string } | undefined;

    if (!row) {
      return null;
    }

    if (input.password && row.auth_source !== "direct") {
      throw new Error("password_not_allowed");
    }

    const now = new Date().toISOString();
    const name = input.name;
    const role = input.role;

    if (input.password) {
      const salt = randomBytes(16).toString("hex");
      const passwordHash = hashPassword(input.password, salt);
      this.db
        .prepare(
          `
            UPDATE app_users
            SET name = COALESCE(?, name),
                role = COALESCE(?, role),
                password_hash = ?,
                password_salt = ?,
                updated_at = ?
            WHERE id = ?
          `,
        )
        .run(name ?? null, role ?? null, passwordHash, salt, now, id);
    } else {
      this.db
        .prepare(
          `
            UPDATE app_users
            SET name = COALESCE(?, name),
                role = COALESCE(?, role),
                updated_at = ?
            WHERE id = ?
          `,
        )
        .run(name ?? null, role ?? null, now, id);
    }

    return this.getUserById(id);
  }

  deleteUserById(id: string): boolean {
    this.db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(id);
    const result = this.db.prepare("DELETE FROM app_users WHERE id = ?").run(id);
    return Number(result.changes ?? 0) > 0;
  }

  createPasswordResetToken(userId: string, ttlMinutes = 60) {
    const userRow = this.db
      .prepare("SELECT id, email, auth_source FROM app_users WHERE id = ?")
      .get(userId) as { id: string; email: string; auth_source: string } | undefined;

    if (!userRow) {
      return null;
    }
    if (userRow.auth_source !== "direct") {
      throw new Error("password_not_allowed");
    }

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000).toISOString();
    const id = `pwd_${crypto.randomUUID()}`;

    this.db
      .prepare(
        `
          INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
          VALUES (?, ?, ?, ?, NULL, ?)
        `,
      )
      .run(id, userRow.id, tokenHash, expiresAt, now.toISOString());

    return {
      token,
      expiresAt,
      user: { id: userRow.id, email: userRow.email, authSource: userRow.auth_source },
    };
  }

  consumePasswordResetToken(token: string, newPassword: string) {
    const tokenHash = hashResetToken(token);
    const row = this.db
      .prepare(
        `
          SELECT id, user_id, expires_at, used_at
          FROM password_resets
          WHERE token_hash = ?
        `,
      )
      .get(tokenHash) as PasswordResetRow | undefined;

    if (!row) {
      throw new Error("token_invalid");
    }
    if (row.used_at) {
      throw new Error("token_used");
    }
    const expiresAt = new Date(row.expires_at).getTime();
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new Error("token_expired");
    }

    const updated = this.updateUserById(row.user_id, { password: newPassword });
    if (!updated) {
      throw new Error("user_not_found");
    }

    this.db
      .prepare("UPDATE password_resets SET used_at = ? WHERE id = ?")
      .run(new Date().toISOString(), row.id);

    return updated;
  }

  upsertDirectUser(input: {
    email: string;
    password: string;
    name: string;
    role: AppUser["role"];
  }): AppUser {
    const email = normalizeEmail(input.email);
    const now = new Date().toISOString();
    const existing = this.db
      .prepare("SELECT id FROM app_users WHERE email = ?")
      .get(email) as { id: string } | undefined;

    const id = existing?.id ?? `user_${crypto.randomUUID()}`;
    const salt = randomBytes(16).toString("hex");
    const passwordHash = hashPassword(input.password, salt);

    this.db
      .prepare(
        `
          INSERT INTO app_users (id, email, name, role, password_hash, password_salt, auth_source, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'direct', ?, ?)
          ON CONFLICT(email) DO UPDATE SET
            name = excluded.name,
            role = excluded.role,
            password_hash = excluded.password_hash,
            password_salt = excluded.password_salt,
            auth_source = 'direct',
            updated_at = excluded.updated_at
        `,
      )
      .run(id, email, input.name, input.role, passwordHash, salt, now, now);

    return { id, email, name: input.name, role: input.role };
  }

  authenticateDirect(emailInput: string, password: string): AppUser | null {
    const email = normalizeEmail(emailInput);
    const row = this.db
      .prepare(
        "SELECT id, email, name, role, password_hash, password_salt FROM app_users WHERE email = ?",
      )
      .get(email) as DirectUserRow | undefined;

    if (!row || !row.password_hash || !row.password_salt) {
      return null;
    }

    const candidateHash = hashPassword(password, row.password_salt);
    if (!safeStringEquals(candidateHash, row.password_hash)) {
      return null;
    }

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
    };
  }

  upsertSsoUser(input: {
    email: string;
    name: string;
    role: AppUser["role"];
    provider: "oidc" | "saml";
  }): AppUser {
    const email = normalizeEmail(input.email);
    const now = new Date().toISOString();
    const existing = this.db
      .prepare("SELECT id FROM app_users WHERE email = ?")
      .get(email) as { id: string } | undefined;
    const id = existing?.id ?? `user_${crypto.randomUUID()}`;

    this.db
      .prepare(
        `
          INSERT INTO app_users (id, email, name, role, auth_source, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(email) DO UPDATE SET
            name = excluded.name,
            role = excluded.role,
            auth_source = excluded.auth_source,
            updated_at = excluded.updated_at
        `,
      )
      .run(id, email, input.name, input.role, input.provider, now, now);

    return { id, email, name: input.name, role: input.role };
  }
}
