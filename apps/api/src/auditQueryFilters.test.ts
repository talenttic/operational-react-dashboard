import assert from "node:assert/strict";
import { test } from "node:test";
import { readActivityAuditListFilters, readRbacAuditListFilters } from "./auditQueryFilters";

test("readRbacAuditListFilters normalizes list filters and valid dates", () => {
  assert.deepEqual(
    readRbacAuditListFilters({
      limit: "150",
      action: "rbac.permissions:update",
      actor: "admin@example.com",
      entity: "role",
      entityType: "role_binding",
      entityId: "rb_1",
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-02T00:00:00.000Z",
    }),
    {
      limit: 150,
      action: "rbac.permissions:update",
      actor: "admin@example.com",
      entity: "role",
      entityType: "role_binding",
      entityId: "rb_1",
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-02T00:00:00.000Z",
    },
  );
});

test("readRbacAuditListFilters applies default limit and drops invalid values", () => {
  assert.deepEqual(
    readRbacAuditListFilters({
      limit: "bad",
      action: " ",
      from: "invalid-date",
      to: "",
    }),
    {
      limit: 100,
      action: undefined,
      actor: undefined,
      entity: undefined,
      entityType: undefined,
      entityId: undefined,
      from: undefined,
      to: undefined,
    },
  );
});

test("readActivityAuditListFilters normalizes list filters and valid dates", () => {
  assert.deepEqual(
    readActivityAuditListFilters({
      limit: "60",
      category: "auth",
      action: "auth.login",
      status: "success",
      actor: "ops@example.com",
      from: "2026-02-01T00:00:00.000Z",
      to: "2026-02-02T00:00:00.000Z",
    }),
    {
      limit: 60,
      category: "auth",
      action: "auth.login",
      status: "success",
      actor: "ops@example.com",
      from: "2026-02-01T00:00:00.000Z",
      to: "2026-02-02T00:00:00.000Z",
    },
  );
});

test("readActivityAuditListFilters applies default limit and drops invalid values", () => {
  assert.deepEqual(
    readActivityAuditListFilters({
      limit: "NaN",
      category: " ",
      from: "not-a-date",
      to: [],
    }),
    {
      limit: 100,
      category: undefined,
      action: undefined,
      status: undefined,
      actor: undefined,
      from: undefined,
      to: undefined,
    },
  );
});
