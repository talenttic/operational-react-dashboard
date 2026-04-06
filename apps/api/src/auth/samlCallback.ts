import { SAML } from "@node-saml/node-saml";

export type SamlPendingStateStore = Map<string, { createdAt: number }>;

export const registerSamlRelayState = (input: {
  states: SamlPendingStateStore;
  relayState: string;
  nowMs: number;
  ttlMs: number;
}) => {
  input.states.set(input.relayState, { createdAt: input.nowMs });
  for (const [key, value] of input.states.entries()) {
    if (input.nowMs - value.createdAt > input.ttlMs) {
      input.states.delete(key);
    }
  }
};

export const consumeSamlRelayState = (input: {
  states: SamlPendingStateStore;
  relayState: string;
}): boolean => {
  const pending = input.states.get(input.relayState);
  if (!pending) {
    return false;
  }
  input.states.delete(input.relayState);
  return true;
};

export type SamlSignedValidationConfig = {
  idpCert: string;
  callbackUrl: string;
  audience: string;
  idpIssuer: string;
  acceptedClockSkewMs: number;
  maxAssertionAgeMs: number;
};

export const validateSignedSamlResponse = async (input: {
  rawAssertion: string;
  runtimeEntityId: string;
  config: SamlSignedValidationConfig;
  createSaml?: (options: ConstructorParameters<typeof SAML>[0]) => {
    validatePostResponseAsync: (payload: { SAMLResponse: string }) => Promise<{ profile?: unknown }>;
  };
}) => {
  if (!input.config.idpCert || !input.runtimeEntityId) {
    throw new Error("SAML signature validation is not fully configured");
  }

  const createSaml = input.createSaml ?? ((options) => new SAML(options));
  const saml = createSaml({
    idpCert: input.config.idpCert,
    issuer: input.runtimeEntityId,
    callbackUrl: input.config.callbackUrl,
    audience: input.config.audience || input.runtimeEntityId,
    idpIssuer: input.config.idpIssuer || undefined,
    acceptedClockSkewMs: input.config.acceptedClockSkewMs,
    maxAssertionAgeMs: input.config.maxAssertionAgeMs,
    wantAssertionsSigned: true,
    wantAuthnResponseSigned: false,
  });

  const result = await saml.validatePostResponseAsync({
    SAMLResponse: input.rawAssertion,
  });

  return result.profile;
};
