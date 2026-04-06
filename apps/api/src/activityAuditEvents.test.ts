import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActivityAuditInput } from "./auth/activityAudit";
import { writeAdminFailureActivityAudit, writeAdminSuccessActivityAudit } from "./activityAuditEvents";

test("writeAdminSuccessActivityAudit writes fixed admin success envelope", () => {
  const calls: Array<{ action: string; event: ActivityAuditInput }> = [];
  writeAdminSuccessActivityAudit({
    req: {} as never,
    writeActivityAudit: (_req, event) => {
      calls.push({ action: event.action, event });
    },
    action: "admin.config.read",
    payload: { profile: "default" },
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]?.event, {
    category: "admin",
    action: "admin.config.read",
    status: "success",
    payload: { profile: "default" },
    actor: undefined,
    targetUserId: undefined,
    targetEmail: undefined,
  });
});

test("writeAdminSuccessActivityAudit forwards optional actor and target fields", () => {
  const calls: ActivityAuditInput[] = [];
  writeAdminSuccessActivityAudit({
    req: {} as never,
    writeActivityAudit: (_req, event) => {
      calls.push(event);
    },
    action: "admin.logging.export",
    actor: {
      id: "u_1",
      email: "admin@example.com",
      role: "admin",
      name: "Admin",
    },
    targetUserId: "u_2",
    targetEmail: "user@example.com",
  });

  assert.equal(calls[0]?.status, "success");
  assert.equal(calls[0]?.category, "admin");
  assert.equal(calls[0]?.actor?.id, "u_1");
  assert.equal(calls[0]?.targetUserId, "u_2");
  assert.equal(calls[0]?.targetEmail, "user@example.com");
});

test("writeAdminFailureActivityAudit writes fixed admin failure envelope", () => {
  const calls: Array<{ action: string; event: ActivityAuditInput }> = [];
  writeAdminFailureActivityAudit({
    req: {} as never,
    writeActivityAudit: (_req, event) => {
      calls.push({ action: event.action, event });
    },
    action: "admin.config.update",
    payload: { reason: "config_writes_disabled" },
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]?.event, {
    category: "admin",
    action: "admin.config.update",
    status: "failure",
    payload: { reason: "config_writes_disabled" },
    actor: undefined,
    targetUserId: undefined,
    targetEmail: undefined,
  });
});
