export type OidcCallbackFailureCode =
  | "provider_error"
  | "missing_state_or_code"
  | "invalid_or_expired_state"
  | "incomplete_runtime_config"
  | "token_exchange_failed"
  | "nonce_validation_failed"
  | "missing_email_claim"
  | "callback_exception";

export const resolveOidcCallbackFailure = (input: {
  code: OidcCallbackFailureCode;
  providerError?: string;
  tokenStatus?: number;
  message?: string;
}) => {
  switch (input.code) {
    case "provider_error":
      return {
        audit: {
          reason: "provider_error",
          details: { error: input.providerError ?? "" },
        },
        redirectMessage: input.providerError ?? "OIDC provider error",
      };
    case "missing_state_or_code":
      return {
        audit: { reason: "missing_state_or_code" },
        redirectMessage: "Missing OIDC callback state/code",
      };
    case "invalid_or_expired_state":
      return {
        audit: { reason: "invalid_or_expired_state" },
        redirectMessage: "Invalid or expired OIDC state",
      };
    case "incomplete_runtime_config":
      return {
        audit: { reason: "incomplete_runtime_config" },
        redirectMessage: "OIDC runtime configuration is incomplete",
      };
    case "token_exchange_failed":
      return {
        audit: {
          reason: "token_exchange_failed",
          details: { status: input.tokenStatus ?? 0 },
        },
        redirectMessage: `Token exchange failed (${input.tokenStatus ?? 0})`,
      };
    case "nonce_validation_failed":
      return {
        audit: { reason: "nonce_validation_failed" },
        redirectMessage: "OIDC nonce validation failed",
      };
    case "missing_email_claim":
      return {
        audit: { reason: "missing_email_claim" },
        redirectMessage: "OIDC claim mapping failed: missing email/sub",
      };
    case "callback_exception":
      return {
        audit: {
          reason: "callback_exception",
          details: { message: input.message ?? "OIDC callback failed" },
        },
        redirectMessage: input.message ?? "OIDC callback failed",
      };
  }
};

export type SamlCallbackFailureCode =
  | "invalid_or_expired_relay_state"
  | "missing_saml_response"
  | "signed_validation_failed"
  | "unable_to_decode_assertion"
  | "missing_email_claim";

export const resolveSamlCallbackFailure = (input: {
  code: SamlCallbackFailureCode;
  message?: string;
}) => {
  switch (input.code) {
    case "invalid_or_expired_relay_state":
      return {
        audit: { reason: "invalid_or_expired_relay_state" },
        redirectMessage: "Invalid or expired SAML RelayState",
      };
    case "missing_saml_response":
      return {
        audit: { reason: "missing_saml_response" },
        redirectMessage: "Missing SAMLResponse payload",
      };
    case "signed_validation_failed":
      return {
        audit: {
          reason: "signed_validation_failed",
          details: { message: input.message ?? "Signed SAML validation failed" },
        },
        redirectMessage: input.message ?? "Signed SAML validation failed",
      };
    case "unable_to_decode_assertion":
      return {
        audit: { reason: "unable_to_decode_assertion" },
        redirectMessage: "Unable to decode SAMLResponse",
      };
    case "missing_email_claim":
      return {
        audit: { reason: "missing_email_claim" },
        redirectMessage: "SAML claim mapping failed: missing email/NameID",
      };
  }
};
