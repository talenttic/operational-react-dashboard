export const normalizeSavedViewFilters = (
  rawFilters: unknown,
): Record<string, string> | null => {
  if (typeof rawFilters !== "object" || rawFilters === null || Array.isArray(rawFilters)) {
    return null;
  }

  const normalizedFilters: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawFilters)) {
    if (typeof value === "string" && key.trim()) {
      normalizedFilters[key] = value;
    }
  }

  return normalizedFilters;
};
