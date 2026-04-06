import assert from "node:assert/strict";
import { test } from "node:test";
import { readAppLogFilters, toFilterSnapshot } from "./appLogFilters";

test("readAppLogFilters parses and normalizes query inputs", () => {
  const filters = readAppLogFilters({
    limit: "50",
    level: " info ",
    source: "api",
    statusMin: "400",
    statusMax: "599",
    from: "2026-04-04",
    to: "2026-04-05",
  });

  assert.equal(filters.limit, 50);
  assert.equal(filters.level, "info");
  assert.equal(filters.source, "api");
  assert.equal(filters.statusMin, 400);
  assert.equal(filters.statusMax, 599);
  assert.equal(filters.from, "2026-04-04T00:00:00.000Z");
  assert.equal(filters.to, "2026-04-05T00:00:00.000Z");
});

test("readAppLogFilters falls back on invalid numeric/date values", () => {
  const filters = readAppLogFilters({
    limit: "invalid",
    statusMin: "bad",
    statusMax: "nan",
    from: "not-a-date",
    to: "",
  });

  assert.equal(filters.limit, 200);
  assert.equal(filters.statusMin, undefined);
  assert.equal(filters.statusMax, undefined);
  assert.equal(filters.from, undefined);
  assert.equal(filters.to, undefined);
});

test("toFilterSnapshot stringifies defined values only", () => {
  const snapshot = toFilterSnapshot({
    limit: 100,
    level: "warn",
    statusMin: 400,
    statusMax: undefined,
  });

  assert.deepEqual(snapshot, {
    limit: "100",
    level: "warn",
    statusMin: "400",
  });
});
