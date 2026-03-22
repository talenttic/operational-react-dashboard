import type { AppUser } from "@shared";

interface OidcRoleResolutionOptions {
  adminEmails: string[];
  roleClaimKeys: string[];
  adminRoleValues: string[];
}

interface SamlRoleResolutionOptions {
  adminEmails: string[];
  adminRoleValues: string[];
}

const getValueByPath = (source: Record<string, unknown>, keyPath: string): unknown => {
  const segments = keyPath.split(".").filter(Boolean);
  let current: unknown = source;
  for (const segment of segments) {
    if (!current || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
};

const normalizeRoleValues = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => (typeof item === "string" ? item.split(/[,\s]+/) : []))
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,\s]+/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
};

export const resolveRoleFromOidcClaims = (
  claims: Record<string, unknown>,
  email: string,
  options: OidcRoleResolutionOptions,
): AppUser["role"] => {
  if (options.adminEmails.includes(email.toLowerCase())) {
    return "admin";
  }

  const oidcRoleValues = options.roleClaimKeys.flatMap((key) =>
    normalizeRoleValues(getValueByPath(claims, key)),
  );

  if (oidcRoleValues.some((value) => options.adminRoleValues.includes(value))) {
    return "admin";
  }

  return "user";
};

export const resolveRoleFromSamlIdentity = (
  email: string,
  roleHints: string[],
  options: SamlRoleResolutionOptions,
): AppUser["role"] => {
  if (options.adminEmails.includes(email.toLowerCase())) {
    return "admin";
  }

  const normalizedRoleHints = roleHints.map((value) => value.toLowerCase());
  if (normalizedRoleHints.some((value) => options.adminRoleValues.includes(value))) {
    return "admin";
  }

  return "user";
};
