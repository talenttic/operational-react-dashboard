import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasOidcCallbackCoreParams,
  parseOidcCallbackParams,
  parseSamlAcsPayload,
  resolveSamlAcsMode,
} from "./ssoRequestGuards";

test("parseOidcCallbackParams normalizes callback query payload", () => {
  const parsed = parseOidcCallbackParams({
    state: "state_1",
    code: "code_1",
    error: "access_denied",
  });
  assert.equal(parsed.state, "state_1");
  assert.equal(parsed.code, "code_1");
  assert.equal(parsed.error, "access_denied");
  assert.equal(hasOidcCallbackCoreParams(parsed), true);

  const missing = parseOidcCallbackParams({});
  assert.equal(hasOidcCallbackCoreParams(missing), false);
});

test("resolveSamlAcsMode computes allowed validation paths", () => {
  const mode = resolveSamlAcsMode({
    trustProxyAssertion: false,
    allowUnsignedAssertion: true,
    idpCert: "",
  });
  assert.equal(mode.canUseProxyHeaders, false);
  assert.equal(mode.canUseUnsignedAssertion, true);
  assert.equal(mode.canUseSignedValidation, false);
  assert.equal(mode.hasValidationMode, true);
});

test("parseSamlAcsPayload reads assertion and relay state safely", () => {
  const parsed = parseSamlAcsPayload({
    SAMLResponse: "assertion_payload",
    RelayState: "relay_1",
  });
  assert.equal(parsed.rawAssertion, "assertion_payload");
  assert.equal(parsed.relayState, "relay_1");

  const empty = parseSamlAcsPayload(null);
  assert.equal(empty.rawAssertion, "");
  assert.equal(empty.relayState, "");
});
