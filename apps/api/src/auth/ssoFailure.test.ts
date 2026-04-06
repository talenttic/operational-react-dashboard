import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resolveOidcCallbackFailure,
  resolveSamlCallbackFailure,
} from "./ssoFailure";

test("resolveOidcCallbackFailure maps token exchange and callback exception failures", () => {
  const tokenFail = resolveOidcCallbackFailure({
    code: "token_exchange_failed",
    tokenStatus: 401,
  });
  assert.equal(tokenFail.audit.reason, "token_exchange_failed");
  assert.deepEqual(tokenFail.audit.details, { status: 401 });
  assert.equal(tokenFail.redirectMessage, "Token exchange failed (401)");

  const callbackFail = resolveOidcCallbackFailure({
    code: "callback_exception",
    message: "OIDC callback failed hard",
  });
  assert.equal(callbackFail.audit.reason, "callback_exception");
  assert.equal(callbackFail.redirectMessage, "OIDC callback failed hard");
});

test("resolveOidcCallbackFailure maps state/claim failures", () => {
  const stateFail = resolveOidcCallbackFailure({
    code: "invalid_or_expired_state",
  });
  assert.equal(stateFail.audit.reason, "invalid_or_expired_state");
  assert.equal(stateFail.redirectMessage, "Invalid or expired OIDC state");

  const claimFail = resolveOidcCallbackFailure({
    code: "missing_email_claim",
  });
  assert.equal(claimFail.audit.reason, "missing_email_claim");
  assert.equal(claimFail.redirectMessage, "OIDC claim mapping failed: missing email/sub");
});

test("resolveSamlCallbackFailure maps signed-validation and relay failures", () => {
  const signedFail = resolveSamlCallbackFailure({
    code: "signed_validation_failed",
    message: "invalid signature",
  });
  assert.equal(signedFail.audit.reason, "signed_validation_failed");
  assert.deepEqual(signedFail.audit.details, { message: "invalid signature" });
  assert.equal(signedFail.redirectMessage, "invalid signature");

  const relayFail = resolveSamlCallbackFailure({
    code: "invalid_or_expired_relay_state",
  });
  assert.equal(relayFail.audit.reason, "invalid_or_expired_relay_state");
  assert.equal(relayFail.redirectMessage, "Invalid or expired SAML RelayState");
});
