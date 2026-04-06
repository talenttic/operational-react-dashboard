import { getSamlProfileValues } from "./ssoParsing";

export type SsoIdentity = {
  email: string;
  name: string;
};

export const resolveOidcIdentityFromClaims = (claims: Record<string, unknown>): SsoIdentity | null => {
  const email =
    typeof claims.email === "string"
      ? claims.email
      : typeof claims.preferred_username === "string"
        ? claims.preferred_username
        : typeof claims.sub === "string"
          ? claims.sub
          : "";

  if (!email) {
    return null;
  }

  const name =
    typeof claims.name === "string"
      ? claims.name
      : typeof claims.preferred_username === "string"
        ? claims.preferred_username
        : email;

  return {
    email,
    name,
  };
};

export const extractSamlProxyIdentity = (headers: {
  email?: string;
  name?: string;
  role?: string;
}) => {
  const email = (headers.email ?? "").trim().toLowerCase();
  const name = (headers.name ?? "").trim();
  const roleHints = (headers.role ?? "")
    .split(/[,\s]+/)
    .map((value) => value.trim())
    .filter(Boolean);

  return {
    email,
    name,
    roleHints,
  };
};

export const extractSamlSignedIdentity = (input: {
  profileRecord: Record<string, unknown>;
  nameId: string;
  roleAttributeNames: string[];
}) => {
  const email =
    (getSamlProfileValues(input.profileRecord, "email")[0] ??
      getSamlProfileValues(input.profileRecord, "mail")[0] ??
      getSamlProfileValues(input.profileRecord, "urn:oid:0.9.2342.19200300.100.1.3")[0] ??
      input.nameId)?.toLowerCase() ?? "";

  const name =
    getSamlProfileValues(input.profileRecord, "name")[0] ??
    getSamlProfileValues(input.profileRecord, "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name")[0] ??
    email;

  const roleHints: string[] = [];
  for (const attributeName of input.roleAttributeNames) {
    roleHints.push(...getSamlProfileValues(input.profileRecord, attributeName));
  }

  return {
    email,
    name,
    roleHints,
  };
};
