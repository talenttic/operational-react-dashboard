import assert from "node:assert/strict";
import { test } from "node:test";
import { handleActivityAuditList, handleRbacAuditList } from "./auditListRoute";

test("handleRbacAuditList parses filters and returns audit entries", () => {
  let observedFilters: unknown;
  let responseBody: unknown;

  handleRbacAuditList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    query: { action: "rbac.role.create" } as never,
    readRbacAuditListFilters: () => ({ limit: 100, action: "rbac.role.create" }),
    listRbacAudit: (filters) => {
      observedFilters = filters;
      return [];
    },
  });

  assert.deepEqual(observedFilters, { limit: 100, action: "rbac.role.create" });
  assert.deepEqual(responseBody, { data: [] });
});

test("handleActivityAuditList parses filters and returns activity entries", () => {
  let observedFilters: unknown;
  let responseBody: unknown;

  handleActivityAuditList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    query: { category: "admin" } as never,
    readActivityAuditListFilters: () => ({ limit: 100, category: "admin" }),
    listActivityAudit: (filters) => {
      observedFilters = filters;
      return [];
    },
  });

  assert.deepEqual(observedFilters, { limit: 100, category: "admin" });
  assert.deepEqual(responseBody, { data: [] });
});
