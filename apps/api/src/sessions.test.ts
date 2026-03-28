import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import type { AppUser } from "@shared";
import { SqliteSessionStore } from "./sessions";

const tempDir = mkdtempSync(path.join(os.tmpdir(), "enterprise-sessions-test-"));
const sqlitePath = path.join(tempDir, "sessions.sqlite");

after(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const makeUser = (id: string): AppUser => ({
  id,
  email: `${id}@example.local`,
  name: `User ${id}`,
  role: "user",
});

test("session store creates and resolves active sessions", () => {
  const store = new SqliteSessionStore(sqlitePath);
  const session = store.createSession(makeUser("u1"), 10);
  assert.ok(session.token);

  const resolved = store.getActiveSession(session.token);
  assert.ok(resolved);
  assert.equal(resolved?.user.id, "u1");
});

test("session store revokes a single session token", () => {
  const store = new SqliteSessionStore(sqlitePath);
  const session = store.createSession(makeUser("u2"), 10);
  const revoked = store.revokeSession(session.token, "test_revoke");
  assert.equal(revoked, 1);

  const resolved = store.getActiveSession(session.token);
  assert.equal(resolved, null);
});

test("session store revokes all active sessions for a user", () => {
  const store = new SqliteSessionStore(sqlitePath);
  const one = store.createSession(makeUser("u3"), 10);
  const two = store.createSession(makeUser("u3"), 10);

  const revoked = store.revokeUserSessions("u3", "logout_all");
  assert.equal(revoked >= 2, true);

  assert.equal(store.getActiveSession(one.token), null);
  assert.equal(store.getActiveSession(two.token), null);
});

test("session store auto-prunes undecryptable session rows", () => {
  const store = new SqliteSessionStore(sqlitePath);
  const db = new DatabaseSync(sqlitePath);
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  db.prepare(
    `
      INSERT INTO app_sessions (id, user_id, token_hash, user_json, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
  ).run("sess_corrupt_row", "u_bad", "hash_bad", "not-valid-base64-payload", now, future);

  const sessions = store.listSessions({ includeRevoked: true, limit: 500 });
  assert.equal(sessions.some((session) => session.id === "sess_corrupt_row"), false);

  const remaining = db
    .prepare("SELECT COUNT(1) AS total FROM app_sessions WHERE id = ?")
    .get("sess_corrupt_row") as { total: number } | undefined;
  assert.equal(Number(remaining?.total ?? 0), 0);
});
