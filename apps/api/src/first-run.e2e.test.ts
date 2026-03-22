import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import {
  isAuthMeResponse,
  isAuthPermissionsResponse,
  isLoginSuccessResponse,
  isRuntimeAdminConfig,
  isRuntimeConfigExportPayload,
  isRuntimePublicConfig,
} from "@shared";

let server: Server;
let baseUrl = "";
let tempDir = "";

const assertContract = <T>(
  value: unknown,
  guard: (input: unknown) => input is T,
  message: string,
): T => {
  assert.equal(guard(value), true, message);
  return value as T;
};

const loginDirect = async (email: string, password: string): Promise<string> => {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email,
      password,
    }),
  });
  assert.equal(response.status, 200);
  const payload = assertContract(
    (await response.json()) as unknown,
    isLoginSuccessResponse,
    "login response contract mismatch",
  );
  return payload.token;
};

before(async () => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), "enterprise-api-e2e-"));
  process.env.PORT = "0";
  process.env.ENABLE_DB_CONFIG = "true";
  process.env.ALLOW_CONFIG_WRITES = "true";
  process.env.CONFIG_PROFILE = "default";
  process.env.CONFIG_PROFILES = "default,staging";
  process.env.RATE_LIMIT_ENABLED = "false";
  process.env.AUTH_PROVIDERS = "direct,oidc,saml";
  process.env.DATABASE_PROVIDER = "sqlite";
  process.env.SQLITE_PATH = path.join(tempDir, "e2e.sqlite");
  process.env.DIRECT_AUTH_EMAIL = "admin@first-run.local";
  process.env.DIRECT_AUTH_PASSWORD = "first-run-pass-123";
  process.env.DIRECT_AUTH_NAME = "First Run Admin";
  process.env.DIRECT_AUTH_ROLE = "admin";

  const api = await import("./index");
  server = api.app.listen(0);
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  server.close();
  await once(server, "close");
  rmSync(tempDir, { recursive: true, force: true });
});

test("e2e first-run flow bootstraps admin and exposes healthy runtime contracts", async () => {
  const healthResponse = await fetch(`${baseUrl}/health`);
  assert.equal(healthResponse.status, 200);
  const healthJson = (await healthResponse.json()) as { ok?: boolean };
  assert.equal(healthJson.ok, true);

  const token = await loginDirect("admin@first-run.local", "first-run-pass-123");

  const meResponse = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(meResponse.status, 200);
  const meJson = assertContract((await meResponse.json()) as unknown, isAuthMeResponse, "auth/me contract mismatch");
  assert.equal(meJson.user.role, "admin");

  const permissionsResponse = await fetch(`${baseUrl}/auth/permissions`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(permissionsResponse.status, 200);
  const permissionsJson = assertContract(
    (await permissionsResponse.json()) as unknown,
    isAuthPermissionsResponse,
    "auth/permissions contract mismatch",
  );
  assert.ok(
    permissionsJson.permissions.includes("*") ||
      permissionsJson.permissions.includes("settings:update"),
  );

  const publicConfigResponse = await fetch(`${baseUrl}/config/public?profile=default`);
  assert.equal(publicConfigResponse.status, 200);
  const publicConfig = assertContract(
    (await publicConfigResponse.json()) as unknown,
    isRuntimePublicConfig,
    "config/public contract mismatch",
  );
  assert.equal(publicConfig.activeConfigProfile, "default");
});

test("e2e admin setup flow updates runtime config and migrates profile config", async () => {
  const token = await loginDirect("admin@first-run.local", "first-run-pass-123");

  const adminConfigResponse = await fetch(`${baseUrl}/config/admin?profile=default`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(adminConfigResponse.status, 200);
  assertContract(
    (await adminConfigResponse.json()) as unknown,
    isRuntimeAdminConfig,
    "config/admin contract mismatch",
  );

  const updateResponse = await fetch(`${baseUrl}/config/admin?profile=default`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      dbConfigEnabled: true,
      branding: {
        appName: "First Run Ops",
      },
      authProviders: {
        saml: {
          enabled: false,
        },
      },
    }),
  });
  assert.equal(updateResponse.status, 200);

  const updatedPublicResponse = await fetch(`${baseUrl}/config/public?profile=default`);
  assert.equal(updatedPublicResponse.status, 200);
  const updatedPublic = assertContract(
    (await updatedPublicResponse.json()) as unknown,
    isRuntimePublicConfig,
    "updated config/public contract mismatch",
  );
  assert.equal(updatedPublic.branding.appName, "First Run Ops");
  assert.equal(updatedPublic.authProviders.saml.enabled, false);
  assert.equal(updatedPublic.source, "db");

  const exportResponse = await fetch(`${baseUrl}/config/admin/export?profile=default`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(exportResponse.status, 200);
  const exportedPayload = assertContract(
    (await exportResponse.json()) as unknown,
    isRuntimeConfigExportPayload,
    "config export contract mismatch",
  );

  const importResponse = await fetch(`${baseUrl}/config/admin/import?profile=staging`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(exportedPayload),
  });
  assert.equal(importResponse.status, 200);

  const stagingExportResponse = await fetch(`${baseUrl}/config/admin/export?profile=staging`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(stagingExportResponse.status, 200);
  const stagingExport = assertContract(
    (await stagingExportResponse.json()) as unknown,
    isRuntimeConfigExportPayload,
    "staging export contract mismatch",
  );
  assert.equal(stagingExport.patch.branding?.appName, "First Run Ops");
});
