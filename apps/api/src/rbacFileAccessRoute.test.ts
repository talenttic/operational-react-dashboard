import assert from "node:assert/strict";
import { test } from "node:test";
import { handleRbacFileAccessList, handleRbacFileAccessUpsert } from "./rbacFileAccessRoute";

test("handleRbacFileAccessList forwards optional filePath query", () => {
  let observedFilePath: string | undefined;
  let responseBody: unknown;

  handleRbacFileAccessList({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    query: { filePath: "/tmp/report.csv" },
    listFilePermissions: (filePath) => {
      observedFilePath = filePath;
      return [];
    },
  });

  assert.equal(observedFilePath, "/tmp/report.csv");
  assert.deepEqual(responseBody, { data: [] });
});

test("handleRbacFileAccessUpsert validates required fields", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;

  handleRbacFileAccessUpsert({
    req: {} as never,
    res: {
      json: () => {
        throw new Error("should not respond");
      },
    },
    body: { filePath: " ", subjectType: "role", subjectId: "", permission: "" },
    upsertFilePermission: () => {
      throw new Error("should not upsert");
    },
    writeRbacAudit: () => {
      throw new Error("should not audit");
    },
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 400,
    code: "rbac_file_grant_required_fields",
    message: "filePath, subjectType, subjectId, permission are required",
  });
});

test("handleRbacFileAccessUpsert saves grant, audits, and returns payload", () => {
  let upsertPayload: unknown;
  let auditPayload: unknown;
  let responseBody: unknown;

  handleRbacFileAccessUpsert({
    req: {} as never,
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    body: {
      filePath: " /tmp/report.csv ",
      subjectType: "role",
      subjectId: " role_admin ",
      permission: " read ",
    },
    upsertFilePermission: (payload) => {
      upsertPayload = payload;
      return { id: "fg-1", ...payload };
    },
    writeRbacAudit: (_req, event) => {
      auditPayload = event;
    },
    sendError: () => {
      throw new Error("should not send error");
    },
  });

  assert.deepEqual(upsertPayload, {
    filePath: "/tmp/report.csv",
    subjectType: "role",
    subjectId: "role_admin",
    permission: "read",
  });
  assert.deepEqual(auditPayload, {
    action: "rbac.file_grant.upsert",
    entityType: "file_permission",
    entityId: "fg-1",
    payload: {
      grant: {
        id: "fg-1",
        filePath: "/tmp/report.csv",
        subjectType: "role",
        subjectId: "role_admin",
        permission: "read",
      },
    },
  });
  assert.deepEqual(responseBody, {
    data: {
      id: "fg-1",
      filePath: "/tmp/report.csv",
      subjectType: "role",
      subjectId: "role_admin",
      permission: "read",
    },
  });
});
