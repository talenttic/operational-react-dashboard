import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppUser } from "@shared";
import type { Request } from "express";
import { createRbacAuditWriter } from "./rbacAuditWriter";

const user: AppUser = {
  id: "user_1",
  email: "admin@example.com",
  name: "Admin User",
  role: "admin",
};

test("createRbacAuditWriter records audit event for authenticated requests", () => {
  const records: Array<{ action: string; sourceIp: string; actorId: string }> = [];
  const writeRbacAudit = createRbacAuditWriter({
    recordAudit: (event) => {
      records.push({ action: event.action, sourceIp: event.sourceIp, actorId: event.actor.id });
    },
    getSourceIp: () => "10.0.0.5",
  });

  writeRbacAudit(
    { authUser: user } as unknown as Request,
    {
      action: "rbac.role.create",
      entityType: "role",
      entityId: "role_1",
      payload: { name: "Operator" },
    },
  );

  assert.deepEqual(records, [
    {
      action: "rbac.role.create",
      sourceIp: "10.0.0.5",
      actorId: "user_1",
    },
  ]);
});

test("createRbacAuditWriter skips audit event when request has no authenticated user", () => {
  let called = false;
  const writeRbacAudit = createRbacAuditWriter({
    recordAudit: () => {
      called = true;
    },
    getSourceIp: () => "10.0.0.5",
  });

  writeRbacAudit(
    {} as Request,
    {
      action: "rbac.role.create",
      entityType: "role",
      entityId: "role_1",
      payload: {},
    },
  );

  assert.equal(called, false);
});
