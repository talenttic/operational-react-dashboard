interface DrilldownLogRow {
  id: string;
  timestamp: string;
  correlationId?: string;
  traceId?: string;
}

export type LogDrilldownTarget =
  | { kind: "correlation"; value: string }
  | { kind: "trace"; value: string };

export const buildLogDrilldownRows = <T extends DrilldownLogRow>(
  rows: T[],
  target: LogDrilldownTarget | null,
): T[] => {
  if (!target || !target.value.trim()) {
    return [];
  }

  const value = target.value.trim();
  const filtered = rows.filter((row) =>
    target.kind === "correlation" ? row.correlationId === value : row.traceId === value,
  );

  return filtered.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
};
