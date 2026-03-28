import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLogDrilldownRows, type LogDrilldownTarget } from "./logsDrilldown";

interface TestRow {
  id: string;
  timestamp: string;
  correlationId?: string;
  traceId?: string;
}

const rows: TestRow[] = [
  {
    id: "1",
    timestamp: "2026-03-28T10:00:00.000Z",
    correlationId: "corr-1",
    traceId: "trace-1",
  },
  {
    id: "2",
    timestamp: "2026-03-28T10:10:00.000Z",
    correlationId: "corr-1",
    traceId: "trace-2",
  },
  {
    id: "3",
    timestamp: "2026-03-28T10:05:00.000Z",
    correlationId: "corr-2",
    traceId: "trace-1",
  },
];

test("buildLogDrilldownRows returns empty when no target", () => {
  assert.deepEqual(buildLogDrilldownRows(rows, null), []);
});

test("buildLogDrilldownRows filters by correlation and sorts newest first", () => {
  const target: LogDrilldownTarget = { kind: "correlation", value: "corr-1" };
  const filtered = buildLogDrilldownRows(rows, target);
  assert.deepEqual(
    filtered.map((row) => row.id),
    ["2", "1"],
  );
});

test("buildLogDrilldownRows filters by trace and trims target value", () => {
  const target: LogDrilldownTarget = { kind: "trace", value: " trace-1 " };
  const filtered = buildLogDrilldownRows(rows, target);
  assert.deepEqual(
    filtered.map((row) => row.id),
    ["3", "1"],
  );
});
