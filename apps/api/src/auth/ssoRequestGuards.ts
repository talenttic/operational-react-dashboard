export type ParsedOidcCallbackParams = {
  state: string;
  code: string;
  error: string;
};

export const parseOidcCallbackParams = (query: Record<string, unknown>): ParsedOidcCallbackParams => {
  return {
    state: typeof query.state === "string" ? query.state : "",
    code: typeof query.code === "string" ? query.code : "",
    error: typeof query.error === "string" ? query.error : "",
  };
};

export const hasOidcCallbackCoreParams = (params: ParsedOidcCallbackParams): boolean => {
  return Boolean(params.state && params.code);
};

export type SamlAcsMode = {
  canUseProxyHeaders: boolean;
  canUseUnsignedAssertion: boolean;
  canUseSignedValidation: boolean;
  hasValidationMode: boolean;
};

export const resolveSamlAcsMode = (input: {
  trustProxyAssertion: boolean;
  allowUnsignedAssertion: boolean;
  idpCert: string;
}): SamlAcsMode => {
  const canUseProxyHeaders = input.trustProxyAssertion;
  const canUseUnsignedAssertion = input.allowUnsignedAssertion;
  const canUseSignedValidation = Boolean(input.idpCert);
  return {
    canUseProxyHeaders,
    canUseUnsignedAssertion,
    canUseSignedValidation,
    hasValidationMode: canUseProxyHeaders || canUseUnsignedAssertion || canUseSignedValidation,
  };
};

export const parseSamlAcsPayload = (body: unknown): {
  rawAssertion: string;
  relayState: string;
} => {
  const asRecord = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  return {
    rawAssertion: typeof asRecord.SAMLResponse === "string" ? asRecord.SAMLResponse : "",
    relayState: typeof asRecord.RelayState === "string" ? asRecord.RelayState : "",
  };
};
