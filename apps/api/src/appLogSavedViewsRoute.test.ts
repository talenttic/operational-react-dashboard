import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppLogSavedView } from "./appLogs";
import {
  handleSavedViewsCreate,
  handleSavedViewsDelete,
  handleSavedViewsList,
} from "./appLogSavedViewsRoute";

test("handleSavedViewsList sends unauthorized when auth user missing", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;

  handleSavedViewsList({
    res: {
      json: () => {
        throw new Error("should not respond");
      },
    },
    user: undefined,
    listSavedViews: () => [],
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 401,
    code: "auth_unauthorized",
    message: "Unauthorized",
  });
});

test("handleSavedViewsCreate validates name/filters and persists normalized payload", () => {
  const user = { id: "u-1", email: "ops@example.com" } as never;
  let createdWith:
    | {
        ownerUserId: string;
        name: string;
        filters: Record<string, string>;
      }
    | undefined;
  let statusCode: number | undefined;
  let responseBody: unknown;

  handleSavedViewsCreate({
    res: {
      status: (status) => {
        statusCode = status;
        return {
          json: (payload: unknown) => {
            responseBody = payload;
            return {} as never;
          },
        } as never;
      },
      json: () => {
        throw new Error("unexpected json call");
      },
    },
    user,
    body: {
      name: "  Errors in ingest  ",
      filters: { source: "api", blank: "", nope: 3, level: "error" },
    },
    createSavedView: (args) => {
      createdWith = args;
      return {
        id: "sv-1",
        ownerUserId: args.ownerUserId,
        name: args.name,
        filters: args.filters,
        createdAt: "2026-04-04T00:00:00.000Z",
        updatedAt: "2026-04-04T00:00:00.000Z",
      } satisfies AppLogSavedView;
    },
    sendError: () => {
      throw new Error("unexpected sendError");
    },
  });

  assert.deepEqual(createdWith, {
    ownerUserId: "u-1",
    name: "Errors in ingest",
    filters: { source: "api", blank: "", level: "error" },
  });
  assert.equal(statusCode, 201);
  assert.deepEqual(responseBody, {
    ok: true,
    data: {
      id: "sv-1",
      ownerUserId: "u-1",
      name: "Errors in ingest",
      filters: { source: "api", blank: "", level: "error" },
      createdAt: "2026-04-04T00:00:00.000Z",
      updatedAt: "2026-04-04T00:00:00.000Z",
    },
  });
});

test("handleSavedViewsCreate rejects invalid saved view payload", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;

  handleSavedViewsCreate({
    res: {
      status: () => {
        throw new Error("should not set status");
      },
      json: () => {
        throw new Error("should not respond");
      },
    },
    user: { id: "u-2" } as never,
    body: { name: "", filters: "bad" },
    createSavedView: () => {
      throw new Error("should not create");
    },
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 400,
    code: "logging_saved_view_name_invalid",
    message: "Saved view name is required and must be <= 80 characters",
  });
});

test("handleSavedViewsDelete validates id and removes by owner", () => {
  let removedArgs: { id: string; ownerUserId: string } | undefined;
  let responseBody: unknown;

  handleSavedViewsDelete({
    res: {
      json: (payload) => {
        responseBody = payload;
        return {} as never;
      },
    },
    user: { id: "u-3" } as never,
    idParam: " saved-view-1 ",
    deleteSavedView: (id, ownerUserId) => {
      removedArgs = { id, ownerUserId };
      return true;
    },
    sendError: () => {
      throw new Error("unexpected sendError");
    },
  });

  assert.deepEqual(removedArgs, { id: "saved-view-1", ownerUserId: "u-3" });
  assert.deepEqual(responseBody, { ok: true, id: "saved-view-1" });
});

test("handleSavedViewsDelete sends not-found when delete misses", () => {
  let errorPayload: { status: number; code: string; message: string } | undefined;

  handleSavedViewsDelete({
    res: {
      json: () => {
        throw new Error("should not respond");
      },
    },
    user: { id: "u-4" } as never,
    idParam: "sv-missing",
    deleteSavedView: () => false,
    sendError: (status, code, message) => {
      errorPayload = { status, code, message };
    },
  });

  assert.deepEqual(errorPayload, {
    status: 404,
    code: "logging_saved_view_not_found",
    message: "Saved view not found",
  });
});
