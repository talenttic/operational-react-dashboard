import assert from "node:assert/strict";
import { test } from "node:test";
import { readAllExportEventsFilters, readOwnerExportEventsLimit } from "./appLogExportQueries";

test("readOwnerExportEventsLimit returns parsed finite number and default fallback", () => {
  assert.equal(readOwnerExportEventsLimit({ limit: "75" }), 75);
  assert.equal(readOwnerExportEventsLimit({ limit: "bad" }), 50);
  assert.equal(readOwnerExportEventsLimit({}), 50);
});

test("readAllExportEventsFilters normalizes owner/format/date fields", () => {
  assert.deepEqual(
    readAllExportEventsFilters({
      limit: "120",
      owner: "admin@example.com",
      format: "csv",
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-02T00:00:00.000Z",
    }),
    {
      limit: 120,
      owner: "admin@example.com",
      format: "csv",
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-02T00:00:00.000Z",
    },
  );
});

test("readAllExportEventsFilters applies defaults and drops invalid values", () => {
  assert.deepEqual(
    readAllExportEventsFilters({
      limit: "NaN",
      owner: ["ops@example.com"],
      format: "xml",
      from: "not-a-date",
      to: "",
    }),
    {
      limit: 100,
      owner: "ops@example.com",
      format: undefined,
      from: undefined,
      to: undefined,
    },
  );
});
