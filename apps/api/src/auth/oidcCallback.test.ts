import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchOidcDiscoveryDocument, resolveOidcCallbackIdentity } from "./oidcCallback";

type MockResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

const createFetch = (responses: MockResponse[]): typeof fetch => {
  let index = 0;
  return (async () => {
    const response = responses[index];
    index += 1;
    if (!response) {
      throw new Error("Unexpected fetch call");
    }
    return response as unknown as Response;
  }) as typeof fetch;
};

test("fetchOidcDiscoveryDocument validates required endpoints", async () => {
  const fetchOk = createFetch([
    {
      ok: true,
      status: 200,
      json: async () => ({
        authorization_endpoint: "https://idp.example/authorize",
        token_endpoint: "https://idp.example/token",
      }),
    },
  ]);

  const doc = await fetchOidcDiscoveryDocument("https://idp.example/.well-known/openid-configuration", fetchOk);
  assert.equal(doc.token_endpoint, "https://idp.example/token");

  const fetchInvalid = createFetch([
    {
      ok: true,
      status: 200,
      json: async () => ({ authorization_endpoint: "https://idp.example/authorize" }),
    },
  ]);

  await assert.rejects(
    fetchOidcDiscoveryDocument("https://idp.example/.well-known/openid-configuration", fetchInvalid),
  );
});

test("resolveOidcCallbackIdentity handles token exchange and nonce validation failures", async () => {
  const tokenExchangeFail = await resolveOidcCallbackIdentity({
    discoveryUrl: "https://idp.example/.well-known/openid-configuration",
    code: "code_1",
    redirectUri: "https://app.example/auth/oidc/callback",
    clientId: "client_1",
    clientSecret: "secret_1",
    pendingNonce: "nonce_ok",
    fetchImpl: createFetch([
      {
        ok: true,
        status: 200,
        json: async () => ({
          authorization_endpoint: "https://idp.example/authorize",
          token_endpoint: "https://idp.example/token",
        }),
      },
      {
        ok: false,
        status: 401,
        json: async () => ({}),
      },
    ]),
  });

  assert.equal(tokenExchangeFail.ok, false);
  if (!tokenExchangeFail.ok) {
    assert.equal(tokenExchangeFail.code, "token_exchange_failed");
    assert.equal(tokenExchangeFail.tokenStatus, 401);
  }

  const idTokenPayload = Buffer.from(JSON.stringify({ sub: "user_1", nonce: "nonce_wrong" }), "utf8").toString(
    "base64url",
  );
  const nonceFail = await resolveOidcCallbackIdentity({
    discoveryUrl: "https://idp.example/.well-known/openid-configuration",
    code: "code_2",
    redirectUri: "https://app.example/auth/oidc/callback",
    clientId: "client_1",
    clientSecret: "",
    pendingNonce: "nonce_ok",
    fetchImpl: createFetch([
      {
        ok: true,
        status: 200,
        json: async () => ({
          authorization_endpoint: "https://idp.example/authorize",
          token_endpoint: "https://idp.example/token",
        }),
      },
      {
        ok: true,
        status: 200,
        json: async () => ({ id_token: `header.${idTokenPayload}.sig` }),
      },
    ]),
  });

  assert.equal(nonceFail.ok, false);
  if (!nonceFail.ok) {
    assert.equal(nonceFail.code, "nonce_validation_failed");
  }
});

test("resolveOidcCallbackIdentity resolves identity and prefers userinfo claims", async () => {
  const idTokenPayload = Buffer.from(JSON.stringify({ sub: "fallback_sub", nonce: "nonce_ok" }), "utf8").toString(
    "base64url",
  );

  const result = await resolveOidcCallbackIdentity({
    discoveryUrl: "https://idp.example/.well-known/openid-configuration",
    code: "code_ok",
    redirectUri: "https://app.example/auth/oidc/callback",
    clientId: "client_1",
    clientSecret: "",
    pendingNonce: "nonce_ok",
    fetchImpl: createFetch([
      {
        ok: true,
        status: 200,
        json: async () => ({
          authorization_endpoint: "https://idp.example/authorize",
          token_endpoint: "https://idp.example/token",
          userinfo_endpoint: "https://idp.example/userinfo",
        }),
      },
      {
        ok: true,
        status: 200,
        json: async () => ({
          access_token: "access_1",
          id_token: `header.${idTokenPayload}.sig`,
        }),
      },
      {
        ok: true,
        status: 200,
        json: async () => ({ email: "userinfo@example.com", name: "User Info" }),
      },
    ]),
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.identity.email, "userinfo@example.com");
    assert.equal(result.identity.name, "User Info");
    assert.equal(result.claims.email, "userinfo@example.com");
  }
});
