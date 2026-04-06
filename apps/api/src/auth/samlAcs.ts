import { extractSamlProxyIdentity, extractSamlSignedIdentity } from "./ssoIdentity";
import { extractUnsignedSamlIdentity } from "./ssoParsing";

export type ResolveSamlAcsIdentityResult =
  | {
      ok: true;
      email: string;
      name: string;
      roleHints: string[];
    }
  | {
      ok: false;
      code: "missing_saml_response" | "signed_validation_failed" | "unable_to_decode_assertion" | "missing_email_claim";
      message?: string;
    };

export const resolveSamlAcsIdentity = async (input: {
  canUseProxyHeaders: boolean;
  canUseSignedValidation: boolean;
  canUseUnsignedAssertion: boolean;
  rawAssertion: string;
  roleAttributeNames: string[];
  proxyHeaders: {
    email: string;
    name: string;
    role: string;
  };
  validateSignedAssertion: (rawAssertion: string) => Promise<unknown>;
}): Promise<ResolveSamlAcsIdentityResult> => {
  let email = "";
  let name = "";
  const roleHints: string[] = [];

  if (input.canUseProxyHeaders) {
    const proxyIdentity = extractSamlProxyIdentity({
      email: input.proxyHeaders.email,
      name: input.proxyHeaders.name,
      role: input.proxyHeaders.role,
    });
    email = proxyIdentity.email;
    name = proxyIdentity.name;
    roleHints.push(...proxyIdentity.roleHints);
  }

  if (!email && input.canUseSignedValidation) {
    if (!input.rawAssertion) {
      return {
        ok: false,
        code: "missing_saml_response",
      };
    }

    try {
      const profile = await input.validateSignedAssertion(input.rawAssertion);
      if (profile && typeof profile === "object") {
        const profileRecord = profile as Record<string, unknown>;
        const signedIdentity = extractSamlSignedIdentity({
          profileRecord,
          nameId: typeof profileRecord.nameID === "string" ? profileRecord.nameID : "",
          roleAttributeNames: input.roleAttributeNames,
        });
        email = signedIdentity.email;
        name = signedIdentity.name;
        roleHints.push(...signedIdentity.roleHints);
      }
    } catch (error) {
      return {
        ok: false,
        code: "signed_validation_failed",
        message: error instanceof Error ? error.message : "Signed SAML validation failed",
      };
    }
  }

  if (!email && input.canUseUnsignedAssertion) {
    const unsignedIdentity = extractUnsignedSamlIdentity({
      encodedAssertion: input.rawAssertion,
      roleAttributeNames: input.roleAttributeNames,
    });
    if (!unsignedIdentity.ok) {
      return {
        ok: false,
        code: "unable_to_decode_assertion",
      };
    }

    email = unsignedIdentity.email;
    name = unsignedIdentity.name;
    roleHints.push(...unsignedIdentity.roleHints);
  }

  if (!email) {
    return {
      ok: false,
      code: "missing_email_claim",
    };
  }

  return {
    ok: true,
    email,
    name,
    roleHints,
  };
};
