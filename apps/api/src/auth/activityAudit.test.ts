import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppUser } from "@shared";
import type { Request } from "express";
import { createActivityAuditWriter } from "./activityAudit";

const user: AppUser = {
  id: "user_1",
  email: "user@example.com",
  name: "User One",
  role: "admin",
};

test("createActivityAuditWriter uses explicit actor and emits webhook payload", () => {
  const emitted: unknown[] = [];
  const writes: unknown[] = [];
  const writer = createActivityAuditWriter({
    activityAuditStore: {
      record: (input) => {
        writes.push(input);
        return {
          id: "activity_1",
          timestamp: "2026-01-01T00:00:00.000Z",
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
      },
    },
    getSourceIp: () => "127.0.0.1",
    emitWebhookEvent: (payload) => emitted.push(payload),
  });

  const req = {
    header: (name: string) => {
      if (name === "x-correlation-id") return "corr_1";
      if (name === "x-trace-id") return "trace_1";
      return undefined;
    },
    authUser: {
      ...user,
      id: "fallback_user",
      email: "fallback@example.com",
    },
  } as unknown as Request;

  writer(req, {
    category: "auth",
    action: "auth.login.direct",
    status: "success",
    actor: user,
    payload: { ok: true },
  });

  assert.equal(writes.length, 1);
  const write = writes[0] as { actor?: AppUser | null; sourceIp?: string };
  assert.equal(write.actor?.id, "user_1");
  assert.equal(write.sourceIp, "127.0.0.1");

  assert.equal(emitted.length, 1);
  const webhook = emitted[0] as { source: { correlationId: string; traceId: string }; actor: { id: string | null } };
  assert.equal(webhook.source.correlationId, "corr_1");
  assert.equal(webhook.source.traceId, "trace_1");
  assert.equal(webhook.actor.id, "user_1");
});

test("createActivityAuditWriter falls back to request auth user actor", () => {
  const writes: unknown[] = [];
  const writer = createActivityAuditWriter({
    activityAuditStore: {
      record: (input) => {
        writes.push(input);
        return {
          id: "activity_2",
          timestamp: "2026-01-01T00:00:00.000Z",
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
      },
    },
    getSourceIp: () => "127.0.0.1",
    emitWebhookEvent: () => undefined,
  });

  const req = {
    header: () => undefined,
    authUser: user,
  } as unknown as Request;

  writer(req, {
    category: "admin",
    action: "admin.config.read",
    status: "success",
  });

  const write = writes[0] as { actor?: AppUser | null };
  assert.equal(write.actor?.id, "user_1");
});
