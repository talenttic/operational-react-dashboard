export const buildLogDrilldownRows = (rows, target) => {
    if (!target || !target.value.trim()) {
        return [];
    }
    const value = target.value.trim();
    const filtered = rows.filter((row) => target.kind === "correlation" ? row.correlationId === value : row.traceId === value);
    return filtered.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
};
