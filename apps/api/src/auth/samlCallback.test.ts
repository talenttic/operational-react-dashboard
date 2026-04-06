import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consumeSamlRelayState,
  registerSamlRelayState,
  validateSignedSamlResponse,
} from "./samlCallback";

test("registerSamlRelayState stores current relay and prunes expired entries", () => {
  const states = new Map<string, { createdAt: number }>();
  states.set("stale", { createdAt: 100 });

  registerSamlRelayState({
    states,
    relayState: "fresh",
    nowMs: 1000,
    ttlMs: 500,
  });

  assert.equal(states.has("stale"), false);
  assert.equal(states.has("fresh"), true);
});

test("consumeSamlRelayState validates and deletes relay state", () => {
  const states = new Map<string, { createdAt: number }>();
  states.set("relay_1", { createdAt: 1000 });

  assert.equal(
    consumeSamlRelayState({
      states,
      relayState: "relay_1",
    }),
    true,
  );
  assert.equal(states.has("relay_1"), false);
  assert.equal(
    consumeSamlRelayState({
      states,
      relayState: "relay_1",
    }),
    false,
  );
});

test("validateSignedSamlResponse builds saml validator options and returns profile", async () => {
  let capturedOptions: Record<string, unknown> = {};
  const profile = { email: "user@example.com" };
  const resolved = await validateSignedSamlResponse({
    rawAssertion: "assertion_payload",
    runtimeEntityId: "entity_1",
    config: {
      idpCert: "cert",
      callbackUrl: "https://app.example/auth/saml/acs",
      audience: "",
      idpIssuer: "",
      acceptedClockSkewMs: 1000,
      maxAssertionAgeMs: 2000,
    },
    createSaml: (options) => {
      capturedOptions = options as unknown as Record<string, unknown>;
      return {
        validatePostResponseAsync: async (payload) => {
          assert.equal(payload.SAMLResponse, "assertion_payload");
          return { profile };
        },
      };
    },
  });

  assert.deepEqual(resolved, profile);
  assert.equal(capturedOptions.issuer, "entity_1");
  assert.equal(capturedOptions.audience, "entity_1");
});

test("validateSignedSamlResponse requires cert + runtime entity id", async () => {
  await assert.rejects(
    validateSignedSamlResponse({
      rawAssertion: "assertion_payload",
      runtimeEntityId: "",
      config: {
        idpCert: "",
        callbackUrl: "https://app.example/auth/saml/acs",
        audience: "",
        idpIssuer: "",
        acceptedClockSkewMs: 1000,
        maxAssertionAgeMs: 2000,
      },
    }),
  );
});
