import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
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
