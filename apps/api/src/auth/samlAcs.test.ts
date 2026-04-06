import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveSamlAcsIdentity } from "./samlAcs";

test("resolveSamlAcsIdentity uses proxy headers first", async () => {
  const result = await resolveSamlAcsIdentity({
    canUseProxyHeaders: true,
    canUseSignedValidation: false,
    canUseUnsignedAssertion: false,
    rawAssertion: "",
    roleAttributeNames: ["roles"],
    proxyHeaders: {
      email: " PROXY@EXAMPLE.COM ",
      name: " Proxy User ",
      role: "admin, editor",
    },
    validateSignedAssertion: async () => null,
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.email, "proxy@example.com");
    assert.equal(result.name, "Proxy User");
    assert.deepEqual(result.roleHints, ["admin", "editor"]);
  }
});

test("resolveSamlAcsIdentity enforces missing assertion for signed mode", async () => {
  const result = await resolveSamlAcsIdentity({
    canUseProxyHeaders: false,
    canUseSignedValidation: true,
    canUseUnsignedAssertion: false,
    rawAssertion: "",
    roleAttributeNames: ["roles"],
    proxyHeaders: { email: "", name: "", role: "" },
    validateSignedAssertion: async () => null,
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.code, "missing_saml_response");
  }
});

test("resolveSamlAcsIdentity maps signed profile and role hints", async () => {
  const result = await resolveSamlAcsIdentity({
    canUseProxyHeaders: false,
    canUseSignedValidation: true,
    canUseUnsignedAssertion: false,
    rawAssertion: "signed",
    roleAttributeNames: ["roles"],
    proxyHeaders: { email: "", name: "", role: "" },
    validateSignedAssertion: async () => ({
      nameID: "fallback@example.com",
      email: "signed@example.com",
      name: "Signed User",
      roles: ["admin", "ops"],
    }),
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.email, "signed@example.com");
    assert.equal(result.name, "Signed");
    assert.deepEqual(result.roleHints, ["admin", "ops"]);
  }
});

test("resolveSamlAcsIdentity reports signed-validation and unsigned-decoding failures", async () => {
  const signedFailure = await resolveSamlAcsIdentity({
    canUseProxyHeaders: false,
    canUseSignedValidation: true,
    canUseUnsignedAssertion: false,
    rawAssertion: "signed",
    roleAttributeNames: ["roles"],
    proxyHeaders: { email: "", name: "", role: "" },
    validateSignedAssertion: async () => {
      throw new Error("invalid signature");
    },
  });

  assert.equal(signedFailure.ok, false);
  if (!signedFailure.ok) {
    assert.equal(signedFailure.code, "signed_validation_failed");
    assert.equal(signedFailure.message, "invalid signature");
  }

  const unsignedFailure = await resolveSamlAcsIdentity({
    canUseProxyHeaders: false,
    canUseSignedValidation: false,
    canUseUnsignedAssertion: true,
    rawAssertion: "%%%",
    roleAttributeNames: ["roles"],
    proxyHeaders: { email: "", name: "", role: "" },
    validateSignedAssertion: async () => null,
  });

  assert.equal(unsignedFailure.ok, false);
  if (!unsignedFailure.ok) {
    assert.equal(unsignedFailure.code, "unable_to_decode_assertion");
  }
});
