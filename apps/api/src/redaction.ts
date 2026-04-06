const sensitiveKeyPattern =
  /(password|pass|secret|token|authorization|cookie|api[_-]?key|client[_-]?secret|private[_-]?key)/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const redactSensitiveData = (value: unknown, depth = 0): unknown => {
  if (depth > 6) {
    return "[redacted:depth-limit]";
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (!isRecord(value)) {
    return value;
  }

  const output: Record<string, unknown> = {};
  for (const [key, current] of Object.entries(value)) {
    if (sensitiveKeyPattern.test(key)) {
      output[key] = "[REDACTED]";
      continue;
    }
    output[key] = redactSensitiveData(current, depth + 1);
  }
  return output;
};
