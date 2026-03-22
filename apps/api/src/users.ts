import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { AppUser } from "@shared";

interface DirectUserRow {
  id: string;
  email: string;
  name: string;
  role: AppUser["role"];
  password_hash: string | null;
  password_salt: string | null;
}

const normalizeEmail = (value: string) => value.trim().toLowerCase();

const hashPassword = (password: string, salt: string): string => {
  return scryptSync(password, salt, 64).toString("base64");
};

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
