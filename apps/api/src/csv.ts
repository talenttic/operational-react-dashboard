export const escapeCsvValue = (value: unknown): string => {
  const stringValue =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : JSON.stringify(value);
  const escaped = stringValue.replace(/"/g, "\"\"");
  return `"${escaped}"`;
};
