export const generateQaId = (): string =>
  `qa_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;

export const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

export const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const asString = (value: unknown): string => (typeof value === "string" ? value : "");

export const asPriority = (value: unknown): "low" | "medium" | "high" | "critical" => {
  if (value === "low" || value === "medium" || value === "high" || value === "critical") {
    return value;
  }
  return "medium";
};

export const asTestType = (
  value: unknown,
): "ui_functional" | "visual_regression" | "accessibility" | "integration_e2e" | "security" | null => {
  if (
    value === "ui_functional" ||
    value === "visual_regression" ||
    value === "accessibility" ||
    value === "integration_e2e" ||
    value === "security"
  ) {
    return value;
  }
  return null;
};

export const asRiskLevel = (value: unknown): "low" | "medium" | "high" => {
  if (value === "low" || value === "medium" || value === "high") {
    return value;
  }
  return "medium";
};

export const parseJsonRecord = (value: string): Record<string, unknown> => {
  try {
    const parsed = JSON.parse(value) as unknown;
    return asRecord(parsed) ?? {};
  } catch {
    return {};
  }
};

export const parseJsonStringArray = (value: string): string[] => {
  try {
    const parsed = JSON.parse(value) as unknown;
    return asArray(parsed)
      .map((item) => asString(item).trim())
      .filter(Boolean);
  } catch {
    return [];
  }
};

export const parseJsonEvidence = (value: string): Array<{ type: string; label: string; ref: string }> => {
  try {
    const parsed = JSON.parse(value) as unknown;
    return asArray(parsed)
      .map((item) => asRecord(item))
      .filter((item): item is Record<string, unknown> => Boolean(item))
      .map((item) => ({
        type: asString(item.type).trim(),
        label: asString(item.label).trim(),
        ref: asString(item.ref).trim(),
      }))
      .filter((item) => Boolean(item.type) && Boolean(item.label) && Boolean(item.ref));
  } catch {
    return [];
  }
};
