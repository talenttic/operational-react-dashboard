export const parseIdTokenPayload = (idToken: string): Record<string, unknown> | null => {
  const parts = idToken.split(".");
  if (parts.length < 2) {
    return null;
  }

  const payload = parts[1];
  if (!payload) {
    return null;
  }

  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const withPadding = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const json = Buffer.from(withPadding, "base64").toString("utf8");
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
};

export const decodeBase64Value = (encoded: string): string | null => {
  try {
    return Buffer.from(encoded, "base64").toString("utf8");
  } catch {
    return null;
  }
};

export const getXmlTagValue = (xml: string, tagName: string): string | null => {
  const pattern = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, "i");
  const match = xml.match(pattern);
  if (!match?.[1]) {
    return null;
  }
  return match[1].trim();
};

export const getSamlAttributeValue = (xml: string, names: string[]): string | null => {
  for (const name of names) {
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `<Attribute[^>]*Name\\s*=\\s*["']${escapedName}["'][^>]*>[\\s\\S]*?<AttributeValue[^>]*>([\\s\\S]*?)</AttributeValue>[\\s\\S]*?</Attribute>`,
      "i",
    );
    const match = xml.match(pattern);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
};

export const toStringList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => toStringList(item))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (value && typeof value === "object") {
    const maybeValue = (value as { value?: unknown }).value;
    return toStringList(maybeValue);
  }
  return [];
};

export const getSamlProfileValues = (profile: Record<string, unknown>, key: string): string[] => {
  return toStringList(profile[key]);
};

export const extractUnsignedSamlIdentity = (input: {
  encodedAssertion: string;
  roleAttributeNames: string[];
}) => {
  const xml = decodeBase64Value(input.encodedAssertion);
  if (!xml) {
    return {
      ok: false as const,
      reason: "unable_to_decode_assertion" as const,
      email: "",
      name: "",
      roleHints: [] as string[],
    };
  }

  const email =
    (
      getSamlAttributeValue(xml, [
        "email",
        "mail",
        "emailaddress",
        "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
      ]) ?? getXmlTagValue(xml, "NameID")
    )?.toLowerCase() ?? "";

  const name =
    getSamlAttributeValue(xml, [
      "name",
      "displayName",
      "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name",
    ]) ?? email;

  const roleHints: string[] = [];
  for (const attributeName of input.roleAttributeNames) {
    const value = getSamlAttributeValue(xml, [attributeName]);
    if (!value) {
      continue;
    }
    roleHints.push(
      ...value
        .split(/[,\s]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    );
  }

  return {
    ok: true as const,
    reason: null,
    email,
    name,
    roleHints,
  };
};
