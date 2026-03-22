import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { SqliteAuditStore } from "./audit";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("purgeOlderThan removes stale audit entries and keeps recent ones", () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "audit-store-test-"));
  tempDirs.push(tempDir);
  const sqlitePath = path.join(tempDir, "audit.sqlite");
  const store = new SqliteAuditStore(sqlitePath);

  const actor = {
    id: "user_1",
    email: "admin@test.local",
    name: "Admin",
    role: "admin" as const,
  };

  const oldTimestamp = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString();
  const recentTimestamp = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();

  store.record({
    actor,
    action: "rbac.role.create",
    entityType: "role",
    entityId: "role_old",
    payload: { marker: "old" },
    timestamp: oldTimestamp,
  });

  store.record({
    actor,
    action: "rbac.role.update",
    entityType: "role",
    entityId: "role_recent",
    payload: { marker: "recent" },
    timestamp: recentTimestamp,
  });

  const removed = store.purgeOlderThan(90);
  assert.equal(removed, 1);

  const remaining = store.list({ limit: 20 });
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0]?.entityId, "role_recent");
});

