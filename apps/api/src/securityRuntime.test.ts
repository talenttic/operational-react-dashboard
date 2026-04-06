import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeCsrfBypassTokens,
  createAllowedRequestOriginChecker,
  isLocalDevOrigin,
  resolveAllowedWebOrigin,
} from "./securityRuntime";

test("analyzeCsrfBypassTokens reports enablement and weak token count", () => {
  const analysis = analyzeCsrfBypassTokens([
    "short-token",
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "abcdefghijklmnopqrstuvwxyz123456",
  ]);
  assert.equal(analysis.enabled, true);
  assert.equal(analysis.tokenCount, 3);
  assert.equal(analysis.weakCount, 2);
});

test("resolveAllowedWebOrigin normalizes to origin and falls back for invalid URL", () => {
  assert.equal(resolveAllowedWebOrigin("https://app.example.com/login"), "https://app.example.com");
  assert.equal(resolveAllowedWebOrigin("not-a-url"), "not-a-url");
});

test("isLocalDevOrigin validates localhost and local loopback only", () => {
  assert.equal(isLocalDevOrigin("http://localhost:4173"), true);
  assert.equal(isLocalDevOrigin("https://127.0.0.1:3000"), true);
  assert.equal(isLocalDevOrigin("https://example.com"), false);
});

test("createAllowedRequestOriginChecker allows configured origin and local dev in non-prod", () => {
  const nonProd = createAllowedRequestOriginChecker({
    allowedWebOrigin: "https://app.example.com",
    nodeEnv: "development",
  });
  assert.equal(nonProd("https://app.example.com"), true);
  assert.equal(nonProd("http://localhost:4173"), true);
  assert.equal(nonProd("https://other.example.com"), false);

  const prod = createAllowedRequestOriginChecker({
    allowedWebOrigin: "https://app.example.com",
    nodeEnv: "production",
  });
  assert.equal(prod("http://localhost:4173"), false);
});
