import assert from "node:assert/strict";
import { test } from "node:test";
import {
  asAuthType,
  asLifecycle,
  asNonEmpty,
  asProvider,
  asSortKey,
  normalizeProviderError,
  PROVIDER_CAPABILITIES,
  toCanonicalApi,
  toCanonicalOperation,
  withCapabilities,
} from "../services/apiGatewayManagerHelpers";

test("capability matrix exposes expected flags per provider", () => {
  const azure = withCapabilities({
    id: "apigw_1",
    name: "Azure",
    provider: "azure-apim",
    baseUrl: "https://example.azure-api.net",
    authType: "bearer",
    status: "healthy",
    lastTestedAt: null,
    lastTestMessage: null,
    createdAt: "2026-04-05T00:00:00.000Z",
    updatedAt: "2026-04-05T00:00:00.000Z",
  });
  assert.equal(azure.capabilities.provider, "azure-apim");
  assert.equal(azure.capabilities.supports.publish, true);
  assert.equal(azure.capabilities.supports.routeTest, true);

  const kong = PROVIDER_CAPABILITIES.kong;
  assert.equal(kong.provider, "kong");
  assert.equal(kong.supports.productPlans, false);
  assert.equal(kong.supports.deployments, false);
});

test("normalizeProviderError maps common provider failures", () => {
  assert.equal(normalizeProviderError(new Error("Request timeout after 2s")), "provider_timeout");
  assert.equal(normalizeProviderError("RATE LIMIT exceeded"), "provider_rate_limited");
  assert.equal(normalizeProviderError("Unauthorized access"), "provider_auth_failed");
  assert.equal(normalizeProviderError("Invalid payload format"), "provider_payload_invalid");
  assert.equal(normalizeProviderError("unknown error"), "provider_unavailable");
});

test("request parsing helpers normalize inputs", () => {
  assert.equal(asProvider("azure-apim"), "azure-apim");
  assert.equal(asProvider("invalid"), null);

  assert.equal(asAuthType("api_key"), "api_key");
  assert.equal(asAuthType("token"), null);

  assert.equal(asLifecycle("draft"), "draft");
  assert.equal(asLifecycle("bad"), null);

  assert.equal(asNonEmpty("  ok  "), "ok");
  assert.equal(asNonEmpty("   "), null);

  assert.equal(asSortKey("name"), "name");
  assert.equal(asSortKey("unknown"), "updatedAt");
});

test("canonical mapping preserves ids and exposes providerNativeId", () => {
  const canonical = toCanonicalApi({
    id: "apigw_api_1",
    providerProfileId: "apigw_profile_1",
    name: "Orders",
    path: "/orders",
    version: "v1",
    lifecycle: "draft",
    openapiTitle: "Orders API",
    openapiVersion: "1.0.0",
    createdAt: "2026-04-05T00:00:00.000Z",
    updatedAt: "2026-04-05T00:00:00.000Z",
  });
  assert.equal(canonical.id, "apigw_api_1");
  assert.equal(canonical.providerNativeId, "apigw_api_1");
  assert.equal(canonical.metadata?.revision, "v1");

  const operation = toCanonicalOperation("apigw_api_1", { path: "/orders", methods: ["GET", "POST"] });
  assert.equal(operation.apiId, "apigw_api_1");
  assert.equal(operation.providerNativeId, "/orders:GET,POST");
  assert.ok(operation.id.startsWith("op_"));
});
