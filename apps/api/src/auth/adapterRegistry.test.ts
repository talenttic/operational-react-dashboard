import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import type { RuntimePublicConfig } from "@shared";
import { createAuthAdapterRegistry } from "./adapterRegistry";

const createRuntimeConfig = (): RuntimePublicConfig =>
  ({
    authProviders: {
      direct: { enabled: true },
      oidc: { enabled: true },
      saml: { enabled: true },
    },
    discovery: {
      allowClientSessionCreation: false,
      aiAssistEnabled: false,
      verificationCodeLength: 6,
      verificationMaxAttempts: 5,
      verificationLockMinutes: 10,
      customGuardrailPrompts: [],
      customGuardrailRules: [],
    },
  }) as RuntimePublicConfig;

test("createAuthAdapterRegistry delegates each provider handler", async () => {
  const calls: string[] = [];
  const registry = createAuthAdapterRegistry({
    handleDirectLogin: () => {
      calls.push("direct");
    },
    handleOidcStart: () => {
      calls.push("oidc:start");
    },
    handleOidcCallback: () => {
      calls.push("oidc:callback");
    },
    handleSamlStart: () => {
      calls.push("saml:start");
    },
    handleSamlAcs: () => {
      calls.push("saml:callback");
    },
  });

  const req = {} as Request;
  const res = {} as Response;
  const runtimeConfig = createRuntimeConfig();

  await registry.direct.login?.({ req, res, runtimeConfig });
  await registry.oidc.startSso?.({ req, res, runtimeConfig });
  await registry.oidc.callback?.({ req, res, runtimeConfig });
  await registry.saml.startSso?.({ req, res, runtimeConfig });
  await registry.saml.callback?.({ req, res, runtimeConfig });

  assert.deepEqual(calls, [
    "direct",
    "oidc:start",
    "oidc:callback",
    "saml:start",
    "saml:callback",
  ]);
});
