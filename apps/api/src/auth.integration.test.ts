import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { DatabaseSync } from "node:sqlite";
import mysql from "mysql2/promise";
import { Client as PgClient } from "pg";
import { SqliteUserStore } from "./users";
import { SqliteRbacStore } from "./rbac";
import {
  isAuthMeResponse,
  isAuthPermissionsResponse,
  isExtensionContractsResponse,
  isRuntimeAdminConfig,
  isRuntimePublicConfig,
} from "@shared";

let server: Server;
let baseUrl = "";
let tempDir = "";
let originalFetch: typeof globalThis.fetch;
let sqlitePath = "";

const asJson = async <T>(response: Response): Promise<T> => {
  return (await response.json()) as T;
};

const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const isSafeIdentifier = (value: string): boolean => SAFE_IDENTIFIER_PATTERN.test(value);

before(async () => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), "enterprise-api-test-"));
  originalFetch = globalThis.fetch;
  process.env.PORT = "0";
  process.env.ENABLE_DB_CONFIG = "false";
  sqlitePath = path.join(tempDir, "test.sqlite");
  process.env.SQLITE_PATH = sqlitePath;
  process.env.AUTH_PROVIDERS = "direct,oidc,saml";
  process.env.DIRECT_AUTH_EMAIL = "admin@test.local";
  process.env.DIRECT_AUTH_PASSWORD = "test-pass-123";
  process.env.DIRECT_AUTH_NAME = "Test Admin";
  process.env.DIRECT_AUTH_ROLE = "admin";
  process.env.OIDC_DISCOVERY_URL = "https://oidc.example.com/.well-known/openid-configuration";
  process.env.OIDC_CLIENT_ID = "test-client-id";
  process.env.OIDC_CLIENT_SECRET = "test-client-secret";
  process.env.OIDC_REDIRECT_URI = "http://localhost:3001/auth/oidc/callback";
  process.env.OIDC_SCOPES = "openid profile email";
  process.env.OIDC_POST_LOGIN_REDIRECT_URL = "http://localhost:5173/login";
  process.env.CONFIG_PROFILE = "default";
  process.env.CONFIG_PROFILES = "default,staging,production";
  process.env.RATE_LIMIT_ENABLED = "false";
  process.env.SESSION_CSRF_BYPASS_TOKENS = "trusted-internal-token";
  process.env.SAML_ENTRY_POINT = "https://idp.example.com/sso";
  process.env.SAML_ENTITY_ID = "urn:test:sp";
  process.env.SAML_TRUST_PROXY_ASSERTION = "false";
  process.env.SAML_ALLOW_UNSIGNED_ASSERTION = "false";
  process.env.SAML_IDP_CERT = "";
  process.env.SAML_IDP_CERT_PATH = "";

  const api = await import("./index");
  server = api.app.listen(0);
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;

  const userStore = new SqliteUserStore(sqlitePath);
  userStore.upsertDirectUser({
    email: "operator@test.local",
    password: "operator-pass-123",
    name: "Test Operator",
    role: "user",
  });
});

after(async () => {
  globalThis.fetch = originalFetch;
  server.close();
  await once(server, "close");
  rmSync(tempDir, { recursive: true, force: true });
});

test("direct login succeeds with bootstrap credentials", async () => {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "test-pass-123",
    }),
  });

  assert.equal(response.status, 200);
  const json = await asJson<{ token: string; user: { email: string; role: string } }>(response);
  assert.ok(json.token);
  assert.equal(json.user.email, "admin@test.local");
  assert.equal(json.user.role, "admin");
});

test("direct login fails with invalid password", async () => {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "wrong-password",
    }),
  });

  assert.equal(response.status, 401);
});

test("logout all sessions invalidates other active tokens", async () => {
  const loginOne = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "test-pass-123",
    }),
  });
  const tokenOne = (await asJson<{ token: string }>(loginOne)).token;

  const loginTwo = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "test-pass-123",
    }),
  });
  const tokenTwo = (await asJson<{ token: string }>(loginTwo)).token;

  const logout = await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenOne}`,
    },
    body: JSON.stringify({ allSessions: true }),
  });
  assert.equal(logout.status, 200);

  const meWithTokenTwo = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${tokenTwo}` },
  });
  assert.equal(meWithTokenTwo.status, 401);
});

test("logout current session keeps other active sessions valid", async () => {
  const loginOne = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "test-pass-123",
    }),
  });
  const tokenOne = (await asJson<{ token: string }>(loginOne)).token;

  const loginTwo = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "test-pass-123",
    }),
  });
  const tokenTwo = (await asJson<{ token: string }>(loginTwo)).token;

  const logoutCurrent = await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenOne}`,
    },
    body: JSON.stringify({ allSessions: false }),
  });
  assert.equal(logoutCurrent.status, 200);

  const meWithTokenOne = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${tokenOne}` },
  });
  assert.equal(meWithTokenOne.status, 401);

  const meWithTokenTwo = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${tokenTwo}` },
  });
  assert.equal(meWithTokenTwo.status, 200);
});

test("cookie-authenticated unsafe requests require csrf token header", async () => {
  const login = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "test-pass-123",
    }),
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie") ?? "";
  const sessionMatch = setCookie.match(/enterprise_session=([^;]+)/);
  const csrfMatch = setCookie.match(/enterprise_csrf=([^;]+)/);
  assert.ok(sessionMatch?.[1]);
  assert.ok(csrfMatch?.[1]);
  const csrfCookieSection = setCookie.match(/enterprise_csrf=[^,]+/i)?.[0] ?? "";
  assert.doesNotMatch(csrfCookieSection, /httponly/i);
  const cookieHeader = `enterprise_session=${sessionMatch[1]}; enterprise_csrf=${csrfMatch[1]}`;
  const csrfToken = decodeURIComponent(csrfMatch[1]);

  const withoutCsrf = await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: cookieHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ allSessions: false }),
  });
  assert.equal(withoutCsrf.status, 403);

  const withCsrf = await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: cookieHeader,
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify({ allSessions: false }),
  });
  assert.equal(withCsrf.status, 200);
});

test("csrf bypass token allows trusted cookie-authenticated write requests and is audited", async () => {
  const auditToken = await loginDirect("admin@test.local", "test-pass-123");

  const login = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "test-pass-123",
    }),
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie") ?? "";
  const sessionMatch = setCookie.match(/enterprise_session=([^;]+)/);
  const csrfMatch = setCookie.match(/enterprise_csrf=([^;]+)/);
  assert.ok(sessionMatch?.[1]);
  assert.ok(csrfMatch?.[1]);
  const cookieHeader = `enterprise_session=${sessionMatch[1]}; enterprise_csrf=${csrfMatch[1]}`;

  const bypassed = await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: cookieHeader,
      "Content-Type": "application/json",
      "x-csrf-bypass-token": "trusted-internal-token",
    },
    body: JSON.stringify({ allSessions: false }),
  });
  assert.equal(bypassed.status, 200);

  const auditResponse = await fetch(`${baseUrl}/rbac/audit?limit=100`, {
    headers: {
      Authorization: `Bearer ${auditToken}`,
    },
  });
  assert.equal(auditResponse.status, 200);
  const auditJson = await asJson<{
    data: Array<{
      action: string;
      entityType: string;
      payload: { reason?: string };
    }>;
  }>(auditResponse);
  assert.ok(
    auditJson.data.some(
      (entry) =>
        entry.action === "security.csrf.bypass" &&
        entry.entityType === "request" &&
        entry.payload?.reason === "trusted_bypass_token",
    ),
  );
});

test("saml start fails when no ACS validation mode is configured", async () => {
  const response = await fetch(`${baseUrl}/auth/sso/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: "saml" }),
  });

  assert.equal(response.status, 400);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /SAML ACS mode is not configured/i);
});

test("oidc callback redirects with error when state/code are missing", async () => {
  const response = await fetch(`${baseUrl}/auth/oidc/callback`, {
    redirect: "manual",
  });

  assert.equal(response.status, 302);
  const location = response.headers.get("location");
  assert.ok(location);
  assert.match(location, /ssoError=Missing\+OIDC\+callback\+state%2Fcode/i);
});

test("oidc callback completes login flow with mocked IdP", async () => {
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    if (requestUrl === "https://oidc.example.com/.well-known/openid-configuration") {
      return new Response(
        JSON.stringify({
          authorization_endpoint: "https://oidc.example.com/oauth2/authorize",
          token_endpoint: "https://oidc.example.com/oauth2/token",
          userinfo_endpoint: "https://oidc.example.com/oauth2/userinfo",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (requestUrl === "https://oidc.example.com/oauth2/token") {
      const body = typeof init?.body === "string" ? init.body : "";
      assert.match(body, /grant_type=authorization_code/);
      assert.match(body, /code=test-auth-code/);
      return new Response(
        JSON.stringify({
          access_token: "test-access-token",
          id_token: "header.payload.signature",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (requestUrl === "https://oidc.example.com/oauth2/userinfo") {
      return new Response(
        JSON.stringify({
          email: "oidc-admin@test.local",
          name: "OIDC Admin",
          role: "admin",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return originalFetch(input as RequestInfo, init);
  };

  const start = await fetch(`${baseUrl}/auth/sso/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: "oidc" }),
  });
  assert.equal(start.status, 200);
  const startJson = await asJson<{ redirectUrl: string }>(start);
  const redirectUrl = new URL(startJson.redirectUrl);
  const state = redirectUrl.searchParams.get("state");
  assert.ok(state);

  const callback = await fetch(
    `${baseUrl}/auth/oidc/callback?state=${encodeURIComponent(state)}&code=test-auth-code`,
    {
      redirect: "manual",
    },
  );
  assert.equal(callback.status, 302);
  const location = callback.headers.get("location");
  assert.ok(location);

  const resultUrl = new URL(location);
  const ssoUser = resultUrl.searchParams.get("ssoUser");
  assert.ok(ssoUser);
  assert.match(String(callback.headers.get("set-cookie")), /enterprise_session=/);

  const parsedUser = JSON.parse(Buffer.from(ssoUser, "base64url").toString("utf8")) as {
    email: string;
    role: string;
    name: string;
  };
  assert.equal(parsedUser.email, "oidc-admin@test.local");
  assert.equal(parsedUser.role, "admin");
  assert.equal(parsedUser.name, "OIDC Admin");

  globalThis.fetch = originalFetch;
});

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
  return (await asJson<{ token: string }>(response)).token;
};

const withSqlite = <T>(run: (db: DatabaseSync) => T): T => {
  const db = new DatabaseSync(sqlitePath);
  try {
    return run(db);
  } finally {
    db.close();
  }
};

test("rbac roles endpoint denies non-admin user", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const response = await fetch(`${baseUrl}/rbac/roles`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });

  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: rbac\.roles:list/i);
});

test("rbac roles endpoint allows admin user", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const response = await fetch(`${baseUrl}/rbac/roles`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });

  assert.equal(response.status, 200);
  const json = await asJson<{ data: Array<{ id: string; name: string }> }>(response);
  assert.ok(Array.isArray(json.data));
  assert.ok(json.data.length > 0);
});

test("rbac file access endpoint denies non-admin user", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const response = await fetch(`${baseUrl}/rbac/files/access`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });

  assert.equal(response.status, 403);
});

test("logs endpoint denies unauthenticated request", async () => {
  const response = await fetch(`${baseUrl}/logs`);
  assert.equal(response.status, 401);
});

test("logs endpoint allows authenticated user with logs:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/logs`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{ data: unknown[] }>(response);
  assert.ok(Array.isArray(json.data));
});

test("log export endpoint returns csv attachment for logs:list user", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/logging/export?format=csv&limit=20`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 200);
  const contentType = response.headers.get("content-type") ?? "";
  const disposition = response.headers.get("content-disposition") ?? "";
  assert.match(contentType, /text\/csv/i);
  assert.match(disposition, /attachment/i);
  const body = await response.text();
  assert.match(body, /timestamp,level,direction,source,method,path/i);
});

test("log export endpoint returns json attachment for logs:list user", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/logging/export?format=json&limit=20`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 200);
  const contentType = response.headers.get("content-type") ?? "";
  assert.match(contentType, /application\/json/i);
  const json = await asJson<{ format: string; data: unknown[] }>(response);
  assert.equal(json.format, "json");
  assert.ok(Array.isArray(json.data));
});

test("log export history endpoint lists export events for current user", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  await fetch(`${baseUrl}/plugin/logging/export?format=csv&limit=10`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  await fetch(`${baseUrl}/plugin/logging/export?format=json&limit=10`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });

  const history = await fetch(`${baseUrl}/plugin/logging/exports?limit=10`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(history.status, 200);
  const json = await asJson<{
    data: Array<{ format: string; rowCount: number; ownerUserId: string }>;
  }>(history);
  assert.ok(Array.isArray(json.data));
  assert.ok(json.data.length >= 2);
  assert.ok(json.data.some((item) => item.format === "csv"));
  assert.ok(json.data.some((item) => item.format === "json"));
  assert.ok(json.data.every((item) => typeof item.rowCount === "number"));
});

test("global log export history endpoint denies user without logs.exports:list", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/logging/exports/all?limit=10`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
});

test("global log export history endpoint allows admin and returns cross-user events", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  await fetch(`${baseUrl}/plugin/logging/export?format=csv&limit=5`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  await fetch(`${baseUrl}/plugin/logging/export?format=json&limit=5`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });

  const response = await fetch(`${baseUrl}/plugin/logging/exports/all?limit=20`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    data: Array<{ ownerEmail: string | null; format: string }>;
  }>(response);
  const emails = json.data.map((item) => item.ownerEmail).filter((value): value is string => Boolean(value));
  assert.ok(emails.includes("operator@test.local"));
  assert.ok(emails.includes("admin@test.local"));
  assert.ok(json.data.some((item) => item.format === "csv"));
  assert.ok(json.data.some((item) => item.format === "json"));
});

test("logging retention preview denies user without logs.settings:update", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(
    `${baseUrl}/plugin/logging/retention-preview?retentionDays=30&exportRetentionDays=90`,
    {
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(response.status, 403);
});

test("logging retention preview allows admin and returns counts", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const response = await fetch(
    `${baseUrl}/plugin/logging/retention-preview?retentionDays=30&exportRetentionDays=90`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(response.status, 200);
  const json = await asJson<{
    data: {
      retentionDays: number;
      exportRetentionDays: number;
      appLogsOlderThanRetention: number;
      exportEventsOlderThanRetention: number;
      evaluatedAt: string;
    };
  }>(response);
  assert.equal(json.data.retentionDays, 30);
  assert.equal(json.data.exportRetentionDays, 90);
  assert.equal(typeof json.data.appLogsOlderThanRetention, "number");
  assert.equal(typeof json.data.exportEventsOlderThanRetention, "number");
  assert.ok(Boolean(json.data.evaluatedAt));
});

test("logging settings endpoint allows read for logs:list users", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/logging/settings`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    data: {
      retentionDays: number;
      exportRetentionDays: number;
      purgeIntervalMinutes: number;
      purgeEnabled: boolean;
      redactionEnabled: boolean;
    };
  }>(response);
  assert.equal(typeof json.data.retentionDays, "number");
  assert.equal(typeof json.data.exportRetentionDays, "number");
  assert.equal(typeof json.data.purgeIntervalMinutes, "number");
  assert.equal(typeof json.data.purgeEnabled, "boolean");
  assert.equal(typeof json.data.redactionEnabled, "boolean");
});

test("logging saved views create and list works for logs:list user", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const create = await fetch(`${baseUrl}/plugin/logging/saved-views`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({
      name: "Errors Last 24h",
      filters: {
        timeRange: "24h",
        statusFilter: "error",
      },
    }),
  });
  assert.equal(create.status, 201);

  const list = await fetch(`${baseUrl}/plugin/logging/saved-views`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(list.status, 200);
  const json = await asJson<{ data: Array<{ id: string; name: string }> }>(list);
  assert.ok(json.data.some((item) => item.name === "Errors Last 24h"));
});

test("logging saved views delete enforces owner scoping", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const create = await fetch(`${baseUrl}/plugin/logging/saved-views`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: "Admin View",
      filters: { levelFilter: "warn" },
    }),
  });
  assert.equal(create.status, 201);
  const created = await asJson<{ data: { id: string } }>(create);

  const deleteAsOperator = await fetch(
    `${baseUrl}/plugin/logging/saved-views/${encodeURIComponent(created.data.id)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(deleteAsOperator.status, 404);

  const deleteAsAdmin = await fetch(
    `${baseUrl}/plugin/logging/saved-views/${encodeURIComponent(created.data.id)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(deleteAsAdmin.status, 200);
});

test("logging settings update denies user without logs.settings:update", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/logging/settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({
      retentionDays: 45,
      exportRetentionDays: 60,
      purgeIntervalMinutes: 15,
      purgeEnabled: true,
      redactionEnabled: true,
    }),
  });
  assert.equal(response.status, 403);
});

test("logging settings update works for admin and persists", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const update = await fetch(`${baseUrl}/plugin/logging/settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      retentionDays: 45,
      exportRetentionDays: 60,
      purgeIntervalMinutes: 15,
      purgeEnabled: true,
      redactionEnabled: false,
    }),
  });
  assert.equal(update.status, 200);

  const readBack = await fetch(`${baseUrl}/plugin/logging/settings`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(readBack.status, 200);
  const json = await asJson<{
    data: {
      retentionDays: number;
      exportRetentionDays: number;
      purgeIntervalMinutes: number;
      purgeEnabled: boolean;
      redactionEnabled: boolean;
    };
  }>(readBack);
  assert.equal(json.data.retentionDays, 45);
  assert.equal(json.data.exportRetentionDays, 60);
  assert.equal(json.data.purgeIntervalMinutes, 15);
  assert.equal(json.data.purgeEnabled, true);
  assert.equal(json.data.redactionEnabled, false);
});

test("logging request payload redacts sensitive fields before persistence", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const correlationId = `corr-redaction-${Date.now()}`;
  const uniqueSecret = `super-secret-${Date.now()}`;

  const enableRedaction = await fetch(`${baseUrl}/plugin/logging/settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      retentionDays: 45,
      exportRetentionDays: 60,
      purgeIntervalMinutes: 15,
      purgeEnabled: true,
      redactionEnabled: true,
    }),
  });
  assert.equal(enableRedaction.status, 200);

  const loginAttempt = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-correlation-id": correlationId,
    },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "wrong-password",
      apiKey: uniqueSecret,
      nested: {
        clientSecret: uniqueSecret,
      },
    }),
  });
  assert.equal(loginAttempt.status, 401);

  const logsResponse = await fetch(
    `${baseUrl}/logs?correlationId=${encodeURIComponent(correlationId)}&limit=20`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(logsResponse.status, 200);
  const logs = await asJson<{ data: Array<{ direction: string; payload: unknown }> }>(logsResponse);

  const inbound = logs.data.find((entry) => entry.direction === "in");
  assert.ok(inbound);
  const inboundPayload = inbound?.payload as
    | {
        password?: string;
        apiKey?: string;
        nested?: { clientSecret?: string };
      }
    | undefined;
  assert.equal(inboundPayload?.password, "[REDACTED]");
  assert.equal(inboundPayload?.apiKey, "[REDACTED]");
  assert.equal(inboundPayload?.nested?.clientSecret, "[REDACTED]");

  const secretQuery = await fetch(
    `${baseUrl}/logs?query=${encodeURIComponent(uniqueSecret)}&limit=20`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(secretQuery.status, 200);
  const secretSearch = await asJson<{ data: unknown[] }>(secretQuery);
  assert.equal(secretSearch.data.length, 0);
});

test("metrics endpoint exposes prometheus-style counters", async () => {
  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);

  const response = await fetch(`${baseUrl}/metrics`);
  assert.equal(response.status, 200);
  const contentType = response.headers.get("content-type") ?? "";
  assert.match(contentType, /text\/plain/i);
  const body = await response.text();
  assert.match(body, /enterprise_http_requests_total/);
  assert.match(body, /enterprise_http_request_duration_ms_sum/);
});

test("user without DB role assignments is denied protected endpoint (no legacy fallback)", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const meResponse = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(meResponse.status, 200);
  const me = await asJson<{ user: { id: string } }>(meResponse);

  const rbacStore = new SqliteRbacStore(sqlitePath);
  rbacStore.setUserRolesByName(me.user.id, []);

  const response = await fetch(`${baseUrl}/logs`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: logs:list/i);
});

test("auth permissions endpoint denies unauthenticated request", async () => {
  const response = await fetch(`${baseUrl}/auth/permissions`);
  assert.equal(response.status, 401);
});

test("auth permissions endpoint returns roles and permissions for authenticated user", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/auth/permissions`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  const json = await asJson<{ roles: string[]; permissions: string[] }>(response);
  assert.ok(Array.isArray(json.roles));
  assert.ok(Array.isArray(json.permissions));
  assert.ok(json.roles.includes("user"));
  assert.ok(json.permissions.includes("logs:list"));
});

test("auth sessions endpoint denies operator without auth.sessions:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/auth/sessions`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
});

test("auth sessions endpoint lists active sessions for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const response = await fetch(`${baseUrl}/auth/sessions?limit=25`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    data: Array<{
      id: string;
      userId: string;
      current: boolean;
      user: { email: string };
      revokedAt: string | null;
    }>;
  }>(response);
  assert.ok(Array.isArray(json.data));
  assert.ok(json.data.length > 0);
  assert.ok(json.data.some((session) => session.current));
  assert.ok(json.data.some((session) => session.user.email === "admin@test.local"));
});

test("auth sessions revoke endpoint revokes selected session id", async () => {
  const adminTokenOne = await loginDirect("admin@test.local", "test-pass-123");
  const adminTokenTwo = await loginDirect("admin@test.local", "test-pass-123");

  const sessionsFromTokenTwo = await fetch(`${baseUrl}/auth/sessions?limit=10`, {
    headers: { Authorization: `Bearer ${adminTokenTwo}` },
  });
  assert.equal(sessionsFromTokenTwo.status, 200);
  const sessionsJson = await asJson<{ data: Array<{ id: string; current: boolean }> }>(
    sessionsFromTokenTwo,
  );
  const currentSession = sessionsJson.data.find((session) => session.current);
  assert.ok(currentSession);

  const revoke = await fetch(`${baseUrl}/auth/sessions/${encodeURIComponent(currentSession!.id)}/revoke`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminTokenOne}`,
    },
    body: JSON.stringify({ reason: "test_revoke" }),
  });
  assert.equal(revoke.status, 200);

  const meAfterRevoke = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${adminTokenTwo}` },
  });
  assert.equal(meAfterRevoke.status, 401);
});

test("contract: config and auth endpoints match shared response contracts", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const publicResponse = await fetch(`${baseUrl}/config/public?profile=default`);
  assert.equal(publicResponse.status, 200);
  const publicJson = (await publicResponse.json()) as unknown;
  assert.equal(isRuntimePublicConfig(publicJson), true);

  const adminResponse = await fetch(`${baseUrl}/config/admin?profile=default`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminResponse.status, 200);
  const adminJson = (await adminResponse.json()) as unknown;
  assert.equal(isRuntimeAdminConfig(adminJson), true);

  const meResponse = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(meResponse.status, 200);
  const meJson = (await meResponse.json()) as unknown;
  assert.equal(isAuthMeResponse(meJson), true);

  const permissionsResponse = await fetch(`${baseUrl}/auth/permissions`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(permissionsResponse.status, 200);
  const permissionsJson = (await permissionsResponse.json()) as unknown;
  assert.equal(isAuthPermissionsResponse(permissionsJson), true);
});

test("contract: extension contract endpoint matches shared response contract", async () => {
  const response = await fetch(`${baseUrl}/extensions/contracts`);
  assert.equal(response.status, 200);
  const json = (await response.json()) as unknown;
  assert.equal(isExtensionContractsResponse(json), true);
});

test("config admin endpoint denies unauthenticated request", async () => {
  const response = await fetch(`${baseUrl}/config/admin`);
  assert.equal(response.status, 401);
});

test("config export endpoint denies unauthenticated request", async () => {
  const response = await fetch(`${baseUrl}/config/admin/export?profile=default`);
  assert.equal(response.status, 401);
});

test("config import endpoint denies unauthenticated request", async () => {
  const response = await fetch(`${baseUrl}/config/admin/import?profile=default`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ patch: { branding: { appName: "Unauthorized" } } }),
  });
  assert.equal(response.status, 401);
});

test("config admin endpoint allows operator with settings:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/config/admin`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{ databaseProvider: string; source: string }>(response);
  assert.equal(typeof json.databaseProvider, "string");
  assert.equal(typeof json.source, "string");
});

test("config endpoints resolve requested profile and expose available profiles", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/config/admin?profile=staging`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{ activeConfigProfile: string; availableConfigProfiles: string[] }>(response);
  assert.equal(json.activeConfigProfile, "staging");
  assert.ok(json.availableConfigProfiles.includes("default"));
  assert.ok(json.availableConfigProfiles.includes("staging"));
  assert.ok(json.availableConfigProfiles.includes("production"));
});

test("config admin update denies operator without settings:update permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/config/admin`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({
      authProviders: {
        saml: { enabled: true },
      },
    }),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: settings:update/i);
});

test("config export endpoint allows operator with settings:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/config/admin/export?profile=staging`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{ version: number; profile: string; patch: Record<string, unknown> }>(response);
  assert.equal(json.version, 1);
  assert.equal(json.profile, "staging");
  assert.equal(typeof json.patch, "object");
});

test("config import endpoint denies operator without settings:update permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/config/admin/import?profile=staging`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({
      patch: {
        branding: { appName: "Denied Import Attempt" },
      },
    }),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: settings:update/i);
});

test("plugin status update denies operator without plugins:update permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugins/status/custom-webhooks`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({ status: "inactive" }),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: plugins:update/i);
});

test("plugin status list denies unauthenticated requests", async () => {
  const response = await fetch(`${baseUrl}/plugins/status`);
  assert.equal(response.status, 401);
});

test("plugin status list denies operator without plugins:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugins/status`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: plugins:list/i);
});

test("plugin status update persists for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const disableNotifications = await fetch(`${baseUrl}/plugins/status/custom-notifications`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "inactive" }),
  });
  assert.equal(disableNotifications.status, 200);

  const disableResponse = await fetch(`${baseUrl}/plugins/status/custom-webhooks`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "inactive" }),
  });
  assert.equal(disableResponse.status, 200);

  const statusResponse = await fetch(`${baseUrl}/plugins/status`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(statusResponse.status, 200);
  const statusJson = await asJson<{ statuses?: Record<string, "active" | "inactive"> }>(statusResponse);
  assert.equal(statusJson.statuses?.["custom-webhooks"], "inactive");
});

test("plugin status update blocks deactivation of required plugin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const response = await fetch(`${baseUrl}/plugins/status/core-dashboard`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "inactive" }),
  });

  assert.equal(response.status, 409);
  const json = await asJson<{ error: string; errorInfo?: { code?: string } }>(response);
  assert.equal(json.errorInfo?.code, "plugin_status_required");
  assert.match(json.error, /required/i);
});

test("plugin status update blocks activation when dependencies are inactive", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const disableNotifications = await fetch(`${baseUrl}/plugins/status/custom-notifications`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "inactive" }),
  });
  assert.equal(disableNotifications.status, 200);

  const disableWebhooks = await fetch(`${baseUrl}/plugins/status/custom-webhooks`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "inactive" }),
  });
  assert.equal(disableWebhooks.status, 200);

  const activateNotifications = await fetch(`${baseUrl}/plugins/status/custom-notifications`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "active" }),
  });
  assert.equal(activateNotifications.status, 409);
  const json = await asJson<{ error: string; errorInfo?: { code?: string } }>(activateNotifications);
  assert.equal(json.errorInfo?.code, "plugin_dependency_inactive");
  assert.match(json.error, /dependencies are inactive/i);
});

test("plugin status update blocks deactivation when active dependents exist", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const activateIntegrationHub = await fetch(`${baseUrl}/plugins/status/integration-hub`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "active" }),
  });
  assert.equal(activateIntegrationHub.status, 200);

  const activateAiWorkflows = await fetch(`${baseUrl}/plugins/status/ai-workflow-orchestrator`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "active" }),
  });
  assert.equal(activateAiWorkflows.status, 200);

  const deactivateIntegrationHub = await fetch(`${baseUrl}/plugins/status/integration-hub`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: "inactive" }),
  });
  assert.equal(deactivateIntegrationHub.status, 409);
  const json = await asJson<{ error: string; errorInfo?: { code?: string } }>(deactivateIntegrationHub);
  assert.equal(json.errorInfo?.code, "plugin_dependency_required_by_active");
  assert.match(json.error, /active plugins depend on it/i);
});

test("config import endpoint applies patch for selected profile", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const importResponse = await fetch(`${baseUrl}/config/admin/import?profile=staging`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      patch: {
        branding: { appName: "Staging Admin Console" },
      },
    }),
  });
  assert.equal(importResponse.status, 200);

  const stagingExport = await fetch(`${baseUrl}/config/admin/export?profile=staging`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(stagingExport.status, 200);
  const stagingJson = await asJson<{ patch: { branding?: { appName?: string } } }>(stagingExport);
  assert.equal(stagingJson.patch.branding?.appName, "Staging Admin Console");
});

test("config profile patches remain isolated between profiles", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const importDefault = await fetch(`${baseUrl}/config/admin/import?profile=default`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      patch: {
        branding: { appName: "Default Profile Name" },
      },
    }),
  });
  assert.equal(importDefault.status, 200);

  const importStaging = await fetch(`${baseUrl}/config/admin/import?profile=staging`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      patch: {
        branding: { appName: "Staging Profile Name" },
      },
    }),
  });
  assert.equal(importStaging.status, 200);

  const defaultExportResponse = await fetch(`${baseUrl}/config/admin/export?profile=default`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(defaultExportResponse.status, 200);
  const defaultExport = await asJson<{ patch: { branding?: { appName?: string } } }>(
    defaultExportResponse,
  );

  const stagingExportResponse = await fetch(`${baseUrl}/config/admin/export?profile=staging`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(stagingExportResponse.status, 200);
  const stagingExport = await asJson<{ patch: { branding?: { appName?: string } } }>(
    stagingExportResponse,
  );

  assert.equal(defaultExport.patch.branding?.appName, "Default Profile Name");
  assert.equal(stagingExport.patch.branding?.appName, "Staging Profile Name");
});

test("auth diagnostics endpoint allows operator with settings:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/auth/diagnostics`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    direct: unknown;
    oidc: unknown;
    saml: unknown;
    runtime: {
      secretValidation?: {
        mode: string;
        enabled: boolean;
        issueCount: number;
        highSeverityCount: number;
      };
    };
  }>(response);
  assert.ok(json.direct);
  assert.ok(json.oidc);
  assert.ok(json.saml);
  assert.ok(json.runtime.secretValidation);
  assert.equal(json.runtime.secretValidation?.mode, "warn");
});

test("rbac audit endpoint denies operator without rbac.permissions:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/rbac/audit?limit=25`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: rbac\.permissions:list/i);
});

test("rbac audit endpoint returns mutation audit entries for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const createRole = await fetch(`${baseUrl}/rbac/roles`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: "qa_audit_role",
      description: "Role created for audit verification",
    }),
  });
  assert.equal(createRole.status, 201);
  const created = await asJson<{ data: { id: string } }>(createRole);

  const auditResponse = await fetch(`${baseUrl}/rbac/audit?limit=50`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(auditResponse.status, 200);
  const auditJson = await asJson<{
    data: Array<{ action: string; entityId: string; actorEmail: string }>;
  }>(auditResponse);
  assert.ok(Array.isArray(auditJson.data));

  const match = auditJson.data.find(
    (entry) => entry.action === "rbac.role.create" && entry.entityId === created.data.id,
  );
  assert.ok(match);
  assert.equal(match?.actorEmail, "admin@test.local");

  const filteredAudit = await fetch(
    `${baseUrl}/rbac/audit?limit=50&action=rbac.role.create&actor=admin@test.local`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(filteredAudit.status, 200);
  const filteredJson = await asJson<{
    data: Array<{ action: string; actorEmail: string }>;
  }>(filteredAudit);
  assert.ok(filteredJson.data.length > 0);
  assert.ok(filteredJson.data.every((entry) => entry.action.includes("rbac.role.create")));
  assert.ok(filteredJson.data.every((entry) => entry.actorEmail.includes("admin@test.local")));
});

test("activity audit endpoint denies operator without audit.activity:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/audit/activity?limit=25`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: audit\.activity:list/i);
});

test("activity audit endpoint returns auth and admin events for admin", async () => {
  await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@test.local",
      password: "wrong-password",
    }),
  });

  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const exportResponse = await fetch(`${baseUrl}/config/admin/export?profile=default`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(exportResponse.status, 200);

  const response = await fetch(`${baseUrl}/audit/activity?limit=100`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    data: Array<{
      category: string;
      action: string;
      status: string;
      actorEmail: string | null;
      targetEmail: string | null;
    }>;
  }>(response);
  assert.ok(Array.isArray(json.data));

  const failedDirectLogin = json.data.find(
    (entry) =>
      entry.category === "auth" &&
      entry.action === "auth.login.direct" &&
      entry.status === "failure" &&
      entry.targetEmail === "admin@test.local",
  );
  assert.ok(failedDirectLogin);

  const configExport = json.data.find(
    (entry) =>
      entry.category === "admin" &&
      entry.action === "admin.config.export" &&
      entry.status === "success" &&
      entry.actorEmail === "admin@test.local",
  );
  assert.ok(configExport);
});

test("plugin incident-center health denies unauthenticated request", async () => {
  const response = await fetch(`${baseUrl}/plugin/incident-center/health`);
  assert.equal(response.status, 401);
});

test("plugin incident-center health allows operator with workflows:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/incident-center/health`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  const json = await asJson<{ module: string; ok: boolean }>(response);
  assert.equal(json.module, "incident-center");
  assert.equal(json.ok, true);
});

test("plugin automations run endpoint denies operator without workflows:create permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/automations/jobs/sync-accounts/run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${operatorToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: workflows:create/i);
});

test("plugin automations run endpoint allows admin with workflows:create permission", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const response = await fetch(`${baseUrl}/plugin/automations/jobs/sync-accounts/run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  const json = await asJson<{ ok: boolean; data?: { jobId?: string; runId?: string } }>(response);
  assert.equal(json.ok, true);
  assert.equal(json.data?.jobId, "sync-accounts");
  assert.ok(json.data?.runId);
});

test("queue-ops pause endpoint denies operator without queues:pause permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/queue-ops/queues/trello_ingest/pause`, {
    method: "POST",
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: queues:pause/i);
});

test("queue-ops pause/resume endpoints allow admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const pauseResponse = await fetch(`${baseUrl}/plugin/queue-ops/queues/trello_ingest/pause`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(pauseResponse.status, 200);

  const healthAfterPause = await fetch(`${baseUrl}/plugin/queue-ops/health`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(healthAfterPause.status, 200);
  const pauseJson = await asJson<{ data: Array<{ queueName: string; paused: boolean }> }>(healthAfterPause);
  assert.equal(pauseJson.data.find((item) => item.queueName === "trello_ingest")?.paused, true);

  const resumeResponse = await fetch(`${baseUrl}/plugin/queue-ops/queues/trello_ingest/resume`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(resumeResponse.status, 200);

  const healthAfterResume = await fetch(`${baseUrl}/plugin/queue-ops/health`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(healthAfterResume.status, 200);
  const resumeJson = await asJson<{ data: Array<{ queueName: string; paused: boolean }> }>(healthAfterResume);
  assert.equal(resumeJson.data.find((item) => item.queueName === "trello_ingest")?.paused, false);
});

test("queue-ops retry endpoint denies operator without queues:retry permission", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const createResponse = await fetch(`${baseUrl}/plugin/queue-ops/jobs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      queueName: "trello_ingest",
      workflowId: "wf-authz-deny",
      stepName: "ingest",
      state: "failed",
    }),
  });
  assert.equal(createResponse.status, 201);
  const created = await asJson<{ data: { id: string } }>(createResponse);

  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const retryResponse = await fetch(`${baseUrl}/plugin/queue-ops/jobs/${encodeURIComponent(created.data.id)}/retry`, {
    method: "POST",
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(retryResponse.status, 403);
  const json = await asJson<{ error: string }>(retryResponse);
  assert.match(json.error, /Missing permission: queues:retry/i);
});

test("queue-ops retry endpoint allows admin and requeues failed jobs", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const createResponse = await fetch(`${baseUrl}/plugin/queue-ops/jobs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      queueName: "ai_processing",
      workflowId: "wf-authz-allow",
      stepName: "assess",
      state: "failed",
    }),
  });
  assert.equal(createResponse.status, 201);
  const created = await asJson<{ data: { id: string; attempts: number; state: string } }>(createResponse);
  assert.equal(created.data.state, "failed");
  assert.equal(created.data.attempts, 0);

  const retryResponse = await fetch(`${baseUrl}/plugin/queue-ops/jobs/${encodeURIComponent(created.data.id)}/retry`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(retryResponse.status, 200);
  const retryJson = await asJson<{ ok: boolean; data: { id: string; attempts: number; state: string } }>(retryResponse);
  assert.equal(retryJson.ok, true);
  assert.equal(retryJson.data.id, created.data.id);
  assert.equal(retryJson.data.state, "queued");
  assert.equal(retryJson.data.attempts, 1);

  const eventsResponse = await fetch(`${baseUrl}/plugin/queue-ops/jobs/${encodeURIComponent(created.data.id)}/events?limit=100`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(eventsResponse.status, 200);
  const eventsJson = await asJson<{
    ok: boolean;
    data: Array<{ eventType: string; stepId: string | null; payload: Record<string, unknown> }>;
  }>(eventsResponse);
  assert.equal(eventsJson.ok, true);

  const chronological = [...eventsJson.data].reverse();
  const indexBy = (eventType: string, predicate?: (event: { payload: Record<string, unknown>; stepId: string | null }) => boolean): number =>
    chronological.findIndex((event) => event.eventType === eventType && (predicate ? predicate(event) : true));
  const indexAfter = (
    start: number,
    eventType: string,
    predicate?: (event: { payload: Record<string, unknown>; stepId: string | null }) => boolean,
  ): number => {
    if (start < 0) {
      return -1;
    }
    const relative = chronological
      .slice(start + 1)
      .findIndex((event) => event.eventType === eventType && (predicate ? predicate(event) : true));
    return relative < 0 ? -1 : start + 1 + relative;
  };

  const retryTriggerReceivedIndex = indexBy("trigger.received", (event) => event.payload.source === "queue-ops.retry");
  const retryTriggerNormalizedIndex = indexAfter(
    retryTriggerReceivedIndex,
    "trigger.normalized",
    (event) => event.payload.queueName === "ai_processing",
  );
  const retryProfileResolvedIndex = indexAfter(
    retryTriggerNormalizedIndex,
    "profile.resolved",
    (event) => event.payload.profileId === "queue:ai_processing",
  );
  const retryStepStartedIndex = indexAfter(
    retryProfileResolvedIndex,
    "workflow.step.started",
    (event) => event.stepId === "assess",
  );
  const retryActionDispatchedIndex = indexAfter(
    retryStepStartedIndex,
    "workflow.action.dispatched",
    (event) => event.stepId === "assess",
  );

  assert.ok(retryTriggerReceivedIndex >= 0);
  assert.ok(retryTriggerNormalizedIndex > retryTriggerReceivedIndex);
  assert.ok(retryProfileResolvedIndex > retryTriggerNormalizedIndex);
  assert.ok(retryStepStartedIndex > retryProfileResolvedIndex);
  assert.ok(retryActionDispatchedIndex > retryStepStartedIndex);
});

test("workflow-interop callbacks reject invalid signature and normalize n8n callback status and run id", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const profileName = `n8n-signed-${suffix}`;
  const callbackSecret = `secret-${suffix}`;

  const createProfile = await fetch(`${baseUrl}/plugin/workflow-interop/providers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: profileName,
      webhookUrl: "https://n8n.example.test/webhook/refine",
      secret: callbackSecret,
    }),
  });
  assert.equal(createProfile.status, 201);
  const createdProfile = await asJson<{ data: { id: string } }>(createProfile);

  const dispatch = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: createdProfile.data.id,
      eventType: "incident.created",
      payload: { source: "integration-test" },
    }),
  });
  assert.equal(dispatch.status, 202);
  const dispatched = await asJson<{ data: { id: string } }>(dispatch);
  const dispatchId = dispatched.data.id;

  const invalidCallback = await fetch(
    `${baseUrl}/plugin/workflow-interop/callbacks/${encodeURIComponent(createdProfile.data.id)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        dispatchId,
        status: "completed",
        timestamp: Date.now(),
        signature: "deadbeef",
      }),
    },
  );
  assert.equal(invalidCallback.status, 401);

  const providerRunId = `run-${suffix}`;
  const runningCheckpoint = "queued-by-provider";
  const runningStatus = "running";
  const runningTimestamp = Date.now();
  const runningSignatureMaterial = `${runningTimestamp}.${dispatchId}.${runningStatus}.${providerRunId}.${runningCheckpoint}`;
  const runningSignature = createHmac("sha256", callbackSecret).update(runningSignatureMaterial).digest("hex");

  const runningCallback = await fetch(
    `${baseUrl}/plugin/workflow-interop/callbacks/${encodeURIComponent(createdProfile.data.id)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-interop-timestamp": String(runningTimestamp),
        "x-interop-signature": runningSignature,
      },
      body: JSON.stringify({
        dispatchId,
        status: runningStatus,
        executionId: providerRunId,
        checkpoint: runningCheckpoint,
      }),
    },
  );
  assert.equal(runningCallback.status, 200);
  const runningJson = await asJson<{ data: { dispatch: { status: string } } }>(runningCallback);
  assert.equal(runningJson.data.dispatch.status, "running");

  const completeCheckpoint = "done";
  const completeStatus = "success";
  const completeTimestamp = Date.now();
  const completeSignatureMaterial = `${completeTimestamp}.${dispatchId}.${completeStatus}.${providerRunId}.${completeCheckpoint}`;
  const completeSignature = createHmac("sha256", callbackSecret)
    .update(completeSignatureMaterial)
    .digest("hex");

  const completeCallback = await fetch(
    `${baseUrl}/plugin/workflow-interop/callbacks/${encodeURIComponent(createdProfile.data.id)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-interop-timestamp": String(completeTimestamp),
        "x-interop-signature": completeSignature,
      },
      body: JSON.stringify({
        dispatchId,
        status: completeStatus,
        executionId: providerRunId,
        checkpoint: completeCheckpoint,
      }),
    },
  );
  assert.equal(completeCallback.status, 200);
  const completeJson = await asJson<{ data: { dispatch: { status: string } } }>(completeCallback);
  assert.equal(completeJson.data.dispatch.status, "completed");

  const callbackEvents = await fetch(
    `${baseUrl}/plugin/workflow-interop/callbacks/${encodeURIComponent(createdProfile.data.id)}/events?limit=10`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(callbackEvents.status, 200);
  const callbackEventsJson = await asJson<{
    data: Array<{ dispatchId: string; signatureValid: boolean; status: string; providerRunId: string | null }>;
  }>(callbackEvents);
  assert.ok(callbackEventsJson.data.some((item) => item.dispatchId === dispatchId && item.signatureValid === false));
  assert.ok(
    callbackEventsJson.data.some(
      (item) =>
        item.dispatchId === dispatchId &&
        item.signatureValid === true &&
        item.status === "running" &&
        item.providerRunId === providerRunId,
    ),
  );
  assert.ok(
    callbackEventsJson.data.some(
      (item) =>
        item.dispatchId === dispatchId &&
        item.signatureValid === true &&
        item.status === "completed" &&
        item.providerRunId === providerRunId,
    ),
  );
});

test("workflow-interop dispatch supports idempotency key dedup and persists dead-letter operator actions", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const callbackSecret = `interop-secret-${suffix}`;

  const createProvider = await fetch(`${baseUrl}/plugin/workflow-interop/providers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: `n8n-idempotent-${suffix}`,
      webhookUrl: "https://n8n.example.test/webhook/interop",
      secret: callbackSecret,
    }),
  });
  assert.equal(createProvider.status, 201);
  const providerJson = await asJson<{ data: { id: string } }>(createProvider);
  const providerId = providerJson.data.id;

  const idempotencyKey = `idem-${suffix}`;
  const firstDispatch = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: providerId,
      eventType: "qa.trigger",
      correlationId: `corr-${suffix}`,
      idempotencyKey,
      payload: { foo: "bar" },
    }),
  });
  assert.equal(firstDispatch.status, 202);
  const firstDispatchJson = await asJson<{ data: { id: string } }>(firstDispatch);
  const dispatchId = firstDispatchJson.data.id;

  const secondDispatch = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: providerId,
      eventType: "qa.trigger",
      correlationId: `corr-${suffix}`,
      idempotencyKey,
      payload: { foo: "bar" },
    }),
  });
  assert.equal(secondDispatch.status, 200);
  const secondDispatchJson = await asJson<{
    data: { id: string };
    meta: { deduplicated: boolean; idempotencyKey: string };
  }>(secondDispatch);
  assert.equal(secondDispatchJson.data.id, dispatchId);
  assert.equal(secondDispatchJson.meta.deduplicated, true);
  assert.equal(secondDispatchJson.meta.idempotencyKey, idempotencyKey);

  const callbackStatus = "dead_letter";
  const callbackTimestamp = Date.now();
  const callbackMaterial = `${callbackTimestamp}.${dispatchId}.${callbackStatus}..`;
  const callbackSignature = createHmac("sha256", callbackSecret).update(callbackMaterial).digest("hex");
  const deadLetterCallback = await fetch(
    `${baseUrl}/plugin/workflow-interop/callbacks/${encodeURIComponent(providerId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-interop-timestamp": String(callbackTimestamp),
        "x-interop-signature": callbackSignature,
      },
      body: JSON.stringify({
        dispatchId,
        status: callbackStatus,
        providerRunId: "",
        checkpoint: "",
      }),
    },
  );
  assert.equal(deadLetterCallback.status, 200);

  const requeue = await fetch(
    `${baseUrl}/plugin/workflow-interop/dead-letters/${encodeURIComponent(dispatchId)}/requeue`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(requeue.status, 202);

  const deadLetterRow = withSqlite((db) =>
    db
      .prepare(
        `
          SELECT operator_actions_json AS operatorActionsJson
          FROM interop_dead_letters
          WHERE dispatch_id = ?
        `,
      )
      .get(dispatchId) as { operatorActionsJson: string } | undefined,
  );
  assert.ok(deadLetterRow);
  const actions = JSON.parse(deadLetterRow?.operatorActionsJson ?? "[]") as Array<{ action?: string }>;
  assert.ok(actions.some((item) => item.action === "requeue"));
});

test("workflow-interop dispatch list supports correlation status execution and time filters", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const callbackSecret = `interop-filter-secret-${suffix}`;

  const createProvider = await fetch(`${baseUrl}/plugin/workflow-interop/providers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: `n8n-filter-${suffix}`,
      webhookUrl: "https://n8n.example.test/webhook/filter",
      secret: callbackSecret,
    }),
  });
  assert.equal(createProvider.status, 201);
  const providerJson = await asJson<{ data: { id: string } }>(createProvider);
  const providerId = providerJson.data.id;

  const dispatchA = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      providerProfileId: providerId,
      eventType: "filters.test",
      correlationId: `corr-filter-a-${suffix}`,
      payload: { seq: "a" },
    }),
  });
  assert.equal(dispatchA.status, 202);
  const dispatchAJson = await asJson<{ data: { id: string } }>(dispatchA);

  const dispatchB = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      providerProfileId: providerId,
      eventType: "filters.test",
      correlationId: `corr-filter-b-${suffix}`,
      payload: { seq: "b" },
    }),
  });
  assert.equal(dispatchB.status, 202);
  const dispatchBJson = await asJson<{ data: { id: string } }>(dispatchB);

  const callbackStatus = "completed";
  const callbackTimestamp = Date.now();
  const providerRunId = `exec-${suffix}`;
  const callbackMaterial = `${callbackTimestamp}.${dispatchAJson.data.id}.${callbackStatus}.${providerRunId}.done`;
  const callbackSignature = createHmac("sha256", callbackSecret).update(callbackMaterial).digest("hex");
  const callback = await fetch(
    `${baseUrl}/plugin/workflow-interop/callbacks/${encodeURIComponent(providerId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-interop-timestamp": String(callbackTimestamp),
        "x-interop-signature": callbackSignature,
      },
      body: JSON.stringify({
        dispatchId: dispatchAJson.data.id,
        status: callbackStatus,
        providerRunId,
        checkpoint: "done",
      }),
    },
  );
  assert.equal(callback.status, 200);

  const byCorrelation = await fetch(
    `${baseUrl}/plugin/workflow-interop/dispatches?correlationId=${encodeURIComponent(`corr-filter-a-${suffix}`)}&limit=20`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(byCorrelation.status, 200);
  const byCorrelationJson = await asJson<{ data: Array<{ id: string }> }>(byCorrelation);
  assert.ok(byCorrelationJson.data.some((item) => item.id === dispatchAJson.data.id));
  assert.ok(!byCorrelationJson.data.some((item) => item.id === dispatchBJson.data.id));

  const byStatus = await fetch(`${baseUrl}/plugin/workflow-interop/dispatches?status=completed&limit=20`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(byStatus.status, 200);
  const byStatusJson = await asJson<{ data: Array<{ id: string; status: string }> }>(byStatus);
  assert.ok(byStatusJson.data.some((item) => item.id === dispatchAJson.data.id && item.status === "completed"));

  const byExecution = await fetch(
    `${baseUrl}/plugin/workflow-interop/dispatches?executionId=${encodeURIComponent(providerRunId)}&limit=20`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(byExecution.status, 200);
  const byExecutionJson = await asJson<{ data: Array<{ id: string }> }>(byExecution);
  assert.ok(byExecutionJson.data.some((item) => item.id === dispatchAJson.data.id));
  assert.ok(!byExecutionJson.data.some((item) => item.id === dispatchBJson.data.id));
});

test("workflow-interop retry scheduler re-dispatches due failed items with bounded concurrency", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const callbackSecret = `interop-retry-secret-${suffix}`;

  const createProvider = await fetch(`${baseUrl}/plugin/workflow-interop/providers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: `n8n-retry-${suffix}`,
      webhookUrl: "https://n8n.example.test/webhook/retry",
      secret: callbackSecret,
    }),
  });
  assert.equal(createProvider.status, 201);
  const providerJson = await asJson<{ data: { id: string } }>(createProvider);
  const providerId = providerJson.data.id;

  const dispatch = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      providerProfileId: providerId,
      eventType: "retry.scheduler.test",
      correlationId: `corr-retry-${suffix}`,
      maxAttempts: 4,
      payload: { flow: "retry-scheduler" },
    }),
  });
  assert.equal(dispatch.status, 202);
  const dispatchJson = await asJson<{ data: { id: string } }>(dispatch);
  const dispatchId = dispatchJson.data.id;

  const failedStatus = "failed";
  const callbackTimestamp = Date.now();
  const callbackMaterial = `${callbackTimestamp}.${dispatchId}.${failedStatus}..`;
  const callbackSignature = createHmac("sha256", callbackSecret).update(callbackMaterial).digest("hex");
  const failedCallback = await fetch(
    `${baseUrl}/plugin/workflow-interop/callbacks/${encodeURIComponent(providerId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-interop-timestamp": String(callbackTimestamp),
        "x-interop-signature": callbackSignature,
      },
      body: JSON.stringify({
        dispatchId,
        status: failedStatus,
        providerRunId: "",
        checkpoint: "",
      }),
    },
  );
  assert.equal(failedCallback.status, 200);

  withSqlite((db) => {
    db.prepare("UPDATE interop_dispatches SET next_retry_at = ? WHERE id = ?")
      .run("1970-01-01T00:00:00.000Z", dispatchId);
  });

  const runRetryDue = await fetch(`${baseUrl}/plugin/workflow-interop/dispatches/retry-due`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ limit: 10, concurrency: 2 }),
  });
  assert.equal(runRetryDue.status, 200);
  const runRetryDueJson = await asJson<{
    ok: boolean;
    data: { processed: number; retried: number; deadLettered: number; skipped: number };
    meta: { concurrency: number };
  }>(runRetryDue);
  assert.equal(runRetryDueJson.ok, true);
  assert.equal(runRetryDueJson.data.retried >= 1, true);
  assert.equal(runRetryDueJson.meta.concurrency, 2);

  const dispatchDetail = await fetch(
    `${baseUrl}/plugin/workflow-interop/dispatches/${encodeURIComponent(dispatchId)}`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(dispatchDetail.status, 200);
  const dispatchDetailJson = await asJson<{
    data: { status: string; attempts: number };
  }>(dispatchDetail);
  assert.equal(dispatchDetailJson.data.status, "dispatched");
  assert.equal(dispatchDetailJson.data.attempts >= 2, true);
});

test("workflow-interop dispatch sends outbound webhook with configured api_key auth mode", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const originalMode = process.env.INTEROP_OUTBOUND_DELIVERY_MODE;
  const previousFetch = globalThis.fetch;
  let capturedHeaders: Headers | null = null;
  let capturedBody = "";

  process.env.INTEROP_OUTBOUND_DELIVERY_MODE = "http";
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (requestUrl.includes("/webhook/outbound-test")) {
      capturedHeaders = new Headers(init?.headers);
      capturedBody = String(init?.body ?? "");
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return previousFetch(input as RequestInfo, init);
  };

  try {
    const createProvider = await fetch(`${baseUrl}/plugin/workflow-interop/providers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: `n8n-outbound-${suffix}`,
        webhookUrl: "https://n8n.example.test/webhook/outbound-test",
        secret: `api-key-${suffix}`,
        authMode: "api_key",
        authHeaderName: "x-n8n-api-key",
      }),
    });
    assert.equal(createProvider.status, 201);
    const providerJson = await asJson<{ data: { id: string } }>(createProvider);

    const dispatch = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        providerProfileId: providerJson.data.id,
        eventType: "outbound.auth.test",
        correlationId: `corr-outbound-${suffix}`,
        payload: { hello: "world" },
      }),
    });
    assert.equal(dispatch.status, 202);
    const dispatchJson = await asJson<{ data: { id: string; status: string } }>(dispatch);
    assert.equal(dispatchJson.data.status, "dispatched");

    assert.ok(capturedHeaders);
    const outboundHeaders = capturedHeaders as Headers;
    assert.equal(outboundHeaders.get("x-n8n-api-key"), `api-key-${suffix}`);
    assert.equal(outboundHeaders.get("authorization"), null);
    const outboundPayload = JSON.parse(capturedBody) as {
      triggerType?: string;
      correlationId?: string;
      executionId?: string;
      payload?: { hello?: string };
    };
    assert.equal(outboundPayload.triggerType, "outbound.auth.test");
    assert.equal(outboundPayload.correlationId, `corr-outbound-${suffix}`);
    assert.equal(outboundPayload.executionId, dispatchJson.data.id);
    assert.equal(outboundPayload.payload?.hello, "world");
  } finally {
    globalThis.fetch = previousFetch;
    process.env.INTEROP_OUTBOUND_DELIVERY_MODE = originalMode;
  }
});

test("workflow-interop outbound circuit breaker short-circuits repeated provider failures", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const originalMode = process.env.INTEROP_OUTBOUND_DELIVERY_MODE;
  const originalThreshold = process.env.INTEROP_OUTBOUND_CIRCUIT_FAILURE_THRESHOLD;
  const originalOpenMs = process.env.INTEROP_OUTBOUND_CIRCUIT_OPEN_MS;
  const previousFetch = globalThis.fetch;
  let outboundFetchCalls = 0;

  process.env.INTEROP_OUTBOUND_DELIVERY_MODE = "http";
  process.env.INTEROP_OUTBOUND_CIRCUIT_FAILURE_THRESHOLD = "1";
  process.env.INTEROP_OUTBOUND_CIRCUIT_OPEN_MS = "60000";
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (requestUrl.includes("/webhook/circuit-test")) {
      outboundFetchCalls += 1;
      return new Response(JSON.stringify({ ok: false }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }
    return previousFetch(input as RequestInfo, init);
  };

  try {
    const createProvider = await fetch(`${baseUrl}/plugin/workflow-interop/providers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: `n8n-circuit-${suffix}`,
        webhookUrl: "https://n8n.example.test/webhook/circuit-test",
      }),
    });
    assert.equal(createProvider.status, 201);
    const providerJson = await asJson<{ data: { id: string } }>(createProvider);

    const firstDispatch = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        providerProfileId: providerJson.data.id,
        eventType: "outbound.circuit.test",
        correlationId: `corr-circuit-a-${suffix}`,
        payload: { attempt: 1 },
      }),
    });
    assert.equal(firstDispatch.status, 202);
    const firstDispatchJson = await asJson<{ data: { status: string; lastError: string | null } }>(firstDispatch);
    assert.equal(firstDispatchJson.data.status, "failed");
    assert.equal(firstDispatchJson.data.lastError, "provider_http_503");
    assert.equal(outboundFetchCalls, 1);

    const secondDispatch = await fetch(`${baseUrl}/plugin/workflow-interop/dispatch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        providerProfileId: providerJson.data.id,
        eventType: "outbound.circuit.test",
        correlationId: `corr-circuit-b-${suffix}`,
        payload: { attempt: 2 },
      }),
    });
    assert.equal(secondDispatch.status, 202);
    const secondDispatchJson = await asJson<{ data: { status: string; lastError: string | null } }>(secondDispatch);
    assert.equal(secondDispatchJson.data.status, "failed");
    assert.equal(secondDispatchJson.data.lastError, "provider_unavailable:circuit_open");
    assert.equal(outboundFetchCalls, 1);
  } finally {
    globalThis.fetch = previousFetch;
    process.env.INTEROP_OUTBOUND_DELIVERY_MODE = originalMode;
    process.env.INTEROP_OUTBOUND_CIRCUIT_FAILURE_THRESHOLD = originalThreshold;
    process.env.INTEROP_OUTBOUND_CIRCUIT_OPEN_MS = originalOpenMs;
  }
});

test("api-gateway-manager policy, subscription, and route-test flows work for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;

  const createProvider = await fetch(`${baseUrl}/plugin/api-gateway-manager/providers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: `APIGW-${suffix}`,
      provider: "azure-apim",
      baseUrl: "https://gateway.example.test",
      authType: "bearer",
      secret: `token-${suffix}`,
    }),
  });
  assert.equal(createProvider.status, 201);
  const providerJson = await asJson<{ data: { id: string } }>(createProvider);

  const providerSecretRow = withSqlite((db) =>
    db
      .prepare(
        `
          SELECT encrypted_secret AS encryptedSecret
          FROM apigw_provider_profiles
          WHERE id = ?
        `,
      )
      .get(providerJson.data.id) as { encryptedSecret: string | null } | undefined,
  );
  assert.ok(providerSecretRow?.encryptedSecret);
  assert.notEqual(providerSecretRow?.encryptedSecret, `token-${suffix}`);
  assert.ok((providerSecretRow?.encryptedSecret ?? "").includes(":"));

  const providerTest = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/providers/${encodeURIComponent(providerJson.data.id)}/test`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(providerTest.status, 200);
  const providerTestJson = await asJson<{
    ok: boolean;
    data: { adapter: string; capabilities: { provider: string; supports: { publish: boolean } } };
  }>(providerTest);
  assert.equal(providerTestJson.ok, true);
  assert.equal(providerTestJson.data.adapter, "azure-apim");
  assert.equal(providerTestJson.data.capabilities.provider, "azure-apim");
  assert.equal(providerTestJson.data.capabilities.supports.publish, true);

  const capabilityMatrix = await fetch(`${baseUrl}/plugin/api-gateway-manager/providers/capabilities`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(capabilityMatrix.status, 200);
  const capabilityMatrixJson = await asJson<{
    data: Array<{ provider: string; supports: { routeTest: boolean; deployments: boolean } }>;
  }>(capabilityMatrix);
  assert.ok(
    capabilityMatrixJson.data.some(
      (item) => item.provider === "azure-apim" && item.supports.routeTest === true && item.supports.deployments === true,
    ),
  );

  const providersList = await fetch(`${baseUrl}/plugin/api-gateway-manager/providers`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(providersList.status, 200);
  const providersListJson = await asJson<{
    data: Array<{ id: string; capabilities?: { provider: string; supports: { operations: boolean } } }>;
  }>(providersList);
  assert.ok(
    providersListJson.data.some(
      (item) =>
        item.id === providerJson.data.id &&
        item.capabilities?.provider === "azure-apim" &&
        item.capabilities.supports.operations === true,
    ),
  );

  const createApi = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: providerJson.data.id,
      name: `orders-${suffix}`,
      path: "/orders",
      version: "v1",
    }),
  });
  assert.equal(createApi.status, 201);
  const apiJson = await asJson<{ data: { id: string } }>(createApi);
  const apiId = apiJson.data.id;

  const createApiSecond = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: providerJson.data.id,
      name: `billing-${suffix}`,
      path: "/billing",
      version: "v2",
      lifecycle: "retired",
    }),
  });
  assert.equal(createApiSecond.status, 201);

  const filteredApis = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/apis?providerProfileId=${encodeURIComponent(providerJson.data.id)}&q=${encodeURIComponent(`orders-${suffix}`)}&lifecycle=draft&sortBy=name&sortDir=asc&limit=1&offset=0`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(filteredApis.status, 200);
  const filteredApisJson = await asJson<{
    data: Array<{ id: string; name: string; lifecycle: string }>;
    meta: { total: number; limit: number; offset: number; sortBy: string; sortDir: string };
  }>(filteredApis);
  assert.equal(filteredApisJson.meta.limit, 1);
  assert.equal(filteredApisJson.meta.offset, 0);
  assert.equal(filteredApisJson.meta.sortBy, "name");
  assert.equal(filteredApisJson.meta.sortDir, "asc");
  assert.equal(filteredApisJson.meta.total >= 1, true);
  assert.equal(filteredApisJson.data.length, 1);
  assert.equal(filteredApisJson.data[0]?.id, apiId);
  assert.equal(filteredApisJson.data[0]?.lifecycle, "draft");

  const updateApi = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: `orders-${suffix}-updated`,
      lifecycle: "retired",
    }),
  });
  assert.equal(updateApi.status, 200);

  const upsertPolicy = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/policies`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: "rate-limit",
      scope: "api",
      config: { requestsPerMinute: 120 },
    }),
  });
  assert.equal(upsertPolicy.status, 200);

  const listPolicies = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/policies`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listPolicies.status, 200);
  const policiesJson = await asJson<{ data: Array<{ name: string; scope: string }> }>(listPolicies);
  assert.ok(policiesJson.data.some((item) => item.name === "rate-limit" && item.scope === "api"));

  const createSubscription = await fetch(`${baseUrl}/plugin/api-gateway-manager/subscriptions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: providerJson.data.id,
      apiId,
      name: `sub-${suffix}`,
    }),
  });
  assert.equal(createSubscription.status, 201);

  const listSubscriptions = await fetch(`${baseUrl}/plugin/api-gateway-manager/subscriptions`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listSubscriptions.status, 200);
  const subscriptionsJson = await asJson<{ data: Array<{ apiId: string; name: string }> }>(listSubscriptions);
  assert.ok(subscriptionsJson.data.some((item) => item.apiId === apiId && item.name === `sub-${suffix}`));

  const routeTest = await fetch(`${baseUrl}/plugin/api-gateway-manager/routes/test`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      apiId,
      method: "GET",
      path: "/orders/123",
    }),
  });
  assert.equal(routeTest.status, 200);
  const routeJson = await asJson<{ data: { success: boolean } }>(routeTest);
  assert.equal(routeJson.data.success, true);

  const publishIdempotencyKey = `publish-${suffix}`;
  const publish = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/publish`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ note: "integration publish", idempotencyKey: publishIdempotencyKey }),
  });
  assert.equal(publish.status, 202);
  const publishJson = await asJson<{ meta: { publishEvent: { id: string }; idempotencyKey: string } }>(publish);
  assert.equal(publishJson.meta.idempotencyKey, publishIdempotencyKey);

  const publishDuplicate = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}/publish`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
      "x-idempotency-key": publishIdempotencyKey,
    },
    body: JSON.stringify({ note: "integration publish duplicate" }),
  });
  assert.equal(publishDuplicate.status, 200);
  const publishDuplicateJson = await asJson<{
    meta: { deduplicated: boolean; publishEvent: { id: string }; idempotencyKey: string };
  }>(publishDuplicate);
  assert.equal(publishDuplicateJson.meta.deduplicated, true);
  assert.equal(publishDuplicateJson.meta.idempotencyKey, publishIdempotencyKey);
  assert.equal(publishDuplicateJson.meta.publishEvent.id, publishJson.meta.publishEvent.id);

  const importOpenApi = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis/import-openapi`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: providerJson.data.id,
      name: `imported-${suffix}`,
      path: "/imported-orders",
      openapi: {
        openapi: "3.0.0",
        info: { title: "Imported Orders", version: "1.0.0" },
        paths: {
          "/imported-orders": {
            get: { responses: { "200": { description: "ok" } } },
          },
        },
      },
    }),
  });
  assert.equal(importOpenApi.status, 201);

  const updateProvider = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/providers/${encodeURIComponent(providerJson.data.id)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: `APIGW-${suffix}-updated`,
        baseUrl: "https://gateway.updated.test",
        authType: "api_key",
        secret: `token-updated-${suffix}`,
      }),
    },
  );
  assert.equal(updateProvider.status, 200);

  const deleteApi = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(deleteApi.status, 200);

  const deleteProvider = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/providers/${encodeURIComponent(providerJson.data.id)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(deleteProvider.status, 200);

  const auditActions = withSqlite((db) =>
    db
      .prepare(
        `
          SELECT action, payload
          FROM activity_audit_logs
          WHERE action IN (
            'apigw.connection.created',
            'apigw.connection.tested',
            'apigw.policy.updated',
            'apigw.api.published',
            'apigw.route.tested',
            'apigw.api.imported'
          )
          ORDER BY timestamp DESC
          LIMIT 200
        `,
      )
      .all() as Array<{ action: string; payload: string }>,
  );
  const matchedActions = auditActions
    .map((row) => {
      try {
        return {
          action: row.action,
          payload: JSON.parse(row.payload) as Record<string, unknown>,
        };
      } catch {
        return null;
      }
    })
    .filter((row): row is { action: string; payload: Record<string, unknown> } => row !== null)
    .filter((row) => String(row.payload.providerProfileId ?? "") === providerJson.data.id)
    .map((row) => row.action);

  assert.ok(matchedActions.includes("apigw.connection.created"));
  assert.ok(matchedActions.includes("apigw.connection.tested"));
  assert.ok(matchedActions.includes("apigw.policy.updated"));
  assert.ok(matchedActions.includes("apigw.api.published"));
  assert.ok(matchedActions.includes("apigw.route.tested"));
  assert.ok(matchedActions.includes("apigw.api.imported"));
});

test("api-gateway-manager endpoints enforce apigw permission gates for non-admin operator", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const suffix = `${Date.now()}`;

  const createProvider = await fetch(`${baseUrl}/plugin/api-gateway-manager/providers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: `apigw-authz-${suffix}`,
      provider: "azure-apim",
      baseUrl: "https://authz.gateway.example.test",
      authType: "none",
    }),
  });
  assert.equal(createProvider.status, 201);
  const providerJson = await asJson<{ data: { id: string } }>(createProvider);

  const createApi = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      providerProfileId: providerJson.data.id,
      name: `apigw-authz-api-${suffix}`,
      path: "/authz",
      version: "v1",
    }),
  });
  assert.equal(createApi.status, 201);
  const apiJson = await asJson<{ data: { id: string } }>(createApi);

  const listDenied = await fetch(`${baseUrl}/plugin/api-gateway-manager/providers`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(listDenied.status, 403);

  const readDenied = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiJson.data.id)}/policies`,
    { headers: { Authorization: `Bearer ${operatorToken}` } },
  );
  assert.equal(readDenied.status, 403);

  const createDenied = await fetch(`${baseUrl}/plugin/api-gateway-manager/providers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({
      name: "denied-provider",
      provider: "azure-apim",
      baseUrl: "https://denied.example.test",
      authType: "none",
    }),
  });
  assert.equal(createDenied.status, 403);

  const updateDenied = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/providers/${encodeURIComponent(providerJson.data.id)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${operatorToken}`,
      },
      body: JSON.stringify({ name: "denied-update" }),
    },
  );
  assert.equal(updateDenied.status, 403);

  const deleteDenied = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/providers/${encodeURIComponent(providerJson.data.id)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(deleteDenied.status, 403);

  const publishDenied = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/apis/${encodeURIComponent(apiJson.data.id)}/publish`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${operatorToken}`,
      },
      body: JSON.stringify({ note: "denied publish" }),
    },
  );
  assert.equal(publishDenied.status, 403);

  const testDenied = await fetch(
    `${baseUrl}/plugin/api-gateway-manager/providers/${encodeURIComponent(providerJson.data.id)}/test`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(testDenied.status, 403);
});

test("api-gateway-manager list responses keep stable contract shape", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const providers = await fetch(`${baseUrl}/plugin/api-gateway-manager/providers`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(providers.status, 200);
  const providersJson = await asJson<{
    data: Array<{
      id: string;
      provider: string;
      capabilities?: { provider: string; maturity: string; supports: Record<string, boolean> };
    }>;
    meta?: { capabilityMatrix?: Array<{ provider: string; supports: Record<string, boolean> }> };
  }>(providers);
  assert.equal(Array.isArray(providersJson.data), true);
  if (providersJson.data.length > 0) {
    assert.equal(typeof providersJson.data[0]?.id, "string");
    assert.equal(typeof providersJson.data[0]?.provider, "string");
  }
  assert.equal(Array.isArray(providersJson.meta?.capabilityMatrix ?? []), true);

  const apis = await fetch(`${baseUrl}/plugin/api-gateway-manager/apis?limit=10&offset=0`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(apis.status, 200);
  const apisJson = await asJson<{
    data: Array<{ id: string; providerProfileId: string; name: string; lifecycle: string }>;
    meta: { total: number; limit: number; offset: number; sortBy: string; sortDir: string };
  }>(apis);
  assert.equal(Array.isArray(apisJson.data), true);
  assert.equal(typeof apisJson.meta.total, "number");
  assert.equal(typeof apisJson.meta.limit, "number");
  assert.equal(typeof apisJson.meta.offset, "number");
  assert.equal(typeof apisJson.meta.sortBy, "string");
  assert.equal(typeof apisJson.meta.sortDir, "string");
});

test("rag plugin initializes baseline schema tables", async () => {
  const requiredTables = [
    "rag_collections",
    "rag_records",
    "rag_chunks",
    "rag_embeddings",
    "rag_index_jobs",
    "rag_query_logs",
  ];

  withSqlite((db) => {
    const rows = db
      .prepare(
        `
          SELECT name
          FROM sqlite_master
          WHERE type = 'table' AND name LIKE 'rag_%'
        `,
      )
      .all() as Array<{ name: string }>;
    const available = new Set(rows.map((row) => row.name));
    for (const table of requiredTables) {
      assert.equal(available.has(table), true, `expected table to exist: ${table}`);
    }
  });
});

test("rag health endpoint denies operator without rag:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/health`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: rag:list/i);
});

test("rag health endpoint allows admin and returns baseline shape", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/health`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.status, 200);

  const json = await asJson<{
    ok: boolean;
    data: {
      provider: {
        embedding: { ready: boolean; status: string };
        retrieval: { ready: boolean; status: string };
      };
      vectorStore: { ready: boolean; status: string };
      queue: { ready: boolean; pendingJobs: number; failedJobs: number };
      lastSuccessfulIndexAt: string | null;
      checkedAt: string;
    };
  }>(response);

  assert.equal(json.ok, true);
  assert.equal(typeof json.data.provider.embedding.ready, "boolean");
  assert.equal(typeof json.data.provider.embedding.status, "string");
  assert.equal(typeof json.data.provider.retrieval.ready, "boolean");
  assert.equal(typeof json.data.provider.retrieval.status, "string");
  assert.equal(typeof json.data.vectorStore.ready, "boolean");
  assert.equal(typeof json.data.vectorStore.status, "string");
  assert.equal(typeof json.data.queue.ready, "boolean");
  assert.equal(typeof json.data.queue.pendingJobs, "number");
  assert.equal(typeof json.data.queue.failedJobs, "number");
  assert.equal(
    json.data.lastSuccessfulIndexAt === null || typeof json.data.lastSuccessfulIndexAt === "string",
    true,
  );
  assert.equal(typeof json.data.checkedAt, "string");
});

test("rag deep health endpoint exposes provider/vector readiness diagnostics", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/health/deep`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    ok: boolean;
    data: {
      provider: {
        embedding: { ready: boolean; status: "ready" | "degraded"; reason: string };
        retrieval: { ready: boolean; status: "ready" | "degraded"; reason: string };
      };
      vectorStore: {
        ready: boolean;
        status: "ready" | "disabled" | "unconfigured" | "degraded";
        reason: string;
        provider: string;
        probeUrl: string | null;
        probeStatusCode: number | null;
        probeLatencyMs: number | null;
      };
      queue: { ready: boolean; pendingJobs: number; failedJobs: number };
      checkedAt: string;
      lastSuccessfulIndexAt: string | null;
    };
  }>(response);
  assert.equal(json.ok, true);
  assert.equal(typeof json.data.provider.embedding.ready, "boolean");
  assert.equal(typeof json.data.provider.embedding.status, "string");
  assert.equal(typeof json.data.provider.embedding.reason, "string");
  assert.equal(typeof json.data.provider.retrieval.ready, "boolean");
  assert.equal(typeof json.data.vectorStore.ready, "boolean");
  assert.equal(typeof json.data.vectorStore.status, "string");
  assert.equal(typeof json.data.vectorStore.reason, "string");
  assert.equal(typeof json.data.vectorStore.provider, "string");
  assert.equal(
    json.data.vectorStore.probeUrl === null || typeof json.data.vectorStore.probeUrl === "string",
    true,
  );
  assert.equal(
    json.data.vectorStore.probeStatusCode === null || typeof json.data.vectorStore.probeStatusCode === "number",
    true,
  );
  assert.equal(
    json.data.vectorStore.probeLatencyMs === null || typeof json.data.vectorStore.probeLatencyMs === "number",
    true,
  );
  assert.equal(typeof json.data.queue.ready, "boolean");
  assert.equal(typeof json.data.checkedAt, "string");
});

test("rag deep health endpoint reports external vector probe success when healthcheck url is configured", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const previousHealthUrl = process.env.RAG_VECTOR_DB_HEALTHCHECK_URL;
  const previousHealthTimeout = process.env.RAG_VECTOR_DB_HEALTHCHECK_TIMEOUT_MS;
  const previousFetch = globalThis.fetch;
  process.env.RAG_VECTOR_DB_HEALTHCHECK_URL = "https://vector.example.test/readyz";
  process.env.RAG_VECTOR_DB_HEALTHCHECK_TIMEOUT_MS = "2000";
  try {
    globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (requestUrl === "https://vector.example.test/readyz") {
        return new Response("ok", { status: 200 });
      }
      return previousFetch(input as RequestInfo, init);
    };

    const update = await fetch(`${baseUrl}/plugin/rag/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        vectorDbProvider: "pinecone",
        embeddingMode: "external",
        embeddingProvider: "openai",
        embeddingModel: "embed-v2",
        retrievalModel: "retrieval-v2",
      }),
    });
    assert.equal(update.status, 200);

    const response = await fetch(`${baseUrl}/plugin/rag/health/deep`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(response.status, 200);
    const json = await asJson<{
      ok: boolean;
      data: {
        vectorStore: {
          ready: boolean;
          status: string;
          reason: string;
          provider: string;
          probeUrl: string | null;
          probeStatusCode: number | null;
          probeLatencyMs: number | null;
        };
      };
    }>(response);
    assert.equal(json.ok, true);
    assert.equal(json.data.vectorStore.provider, "pinecone");
    assert.equal(json.data.vectorStore.ready, true);
    assert.equal(json.data.vectorStore.status, "ready");
    assert.equal(json.data.vectorStore.reason, "external_vector_probe_ok");
    assert.equal(json.data.vectorStore.probeUrl, "https://vector.example.test/readyz");
    assert.equal(json.data.vectorStore.probeStatusCode, 200);
    assert.equal((json.data.vectorStore.probeLatencyMs ?? 0) > 0, true);
  } finally {
    globalThis.fetch = previousFetch;
    await fetch(`${baseUrl}/plugin/rag/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        vectorDbProvider: "sqlite_local",
        embeddingMode: "external",
        embeddingProvider: "openai",
        embeddingModel: "mock-embedding-v1",
        retrievalModel: "mock-retrieval-v1",
      }),
    });
    if (previousHealthUrl === undefined) {
      delete process.env.RAG_VECTOR_DB_HEALTHCHECK_URL;
    } else {
      process.env.RAG_VECTOR_DB_HEALTHCHECK_URL = previousHealthUrl;
    }
    if (previousHealthTimeout === undefined) {
      delete process.env.RAG_VECTOR_DB_HEALTHCHECK_TIMEOUT_MS;
    } else {
      process.env.RAG_VECTOR_DB_HEALTHCHECK_TIMEOUT_MS = previousHealthTimeout;
    }
  }
});

test("rag index endpoint denies operator without rag:index permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/security-guide.md",
    }),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: rag:index/i);
});

test("rag index endpoint queues job and supports idempotent replay", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const idempotencyKey = `rag-test-${Date.now()}`;

  const createResponse = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/plugin-checklist.md",
      idempotencyKey,
    }),
  });
  assert.equal(createResponse.status, 202);
  const created = await asJson<{
    ok: boolean;
    data: { id: string; status: string; idempotentReplay: boolean };
  }>(createResponse);
  assert.equal(created.ok, true);
  assert.equal(created.data.status, "pending");
  assert.equal(created.data.idempotentReplay, false);
  assert.ok(created.data.id);

  const replayResponse = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/plugin-checklist.md",
      idempotencyKey,
    }),
  });
  assert.equal(replayResponse.status, 200);
  const replay = await asJson<{
    ok: boolean;
    data: { id: string; status: string; idempotentReplay: boolean };
  }>(replayResponse);
  assert.equal(replay.ok, true);
  assert.equal(replay.data.id, created.data.id);
  assert.equal(replay.data.idempotentReplay, true);

  const getResponse = await fetch(`${baseUrl}/plugin/rag/jobs/${encodeURIComponent(created.data.id)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(getResponse.status, 200);
  const fetched = await asJson<{
    ok: boolean;
    data: { id: string; status: string; attempts: number; maxAttempts: number };
  }>(getResponse);
  assert.equal(fetched.ok, true);
  assert.equal(fetched.data.id, created.data.id);
  assert.equal(fetched.data.status, "pending");
  assert.equal(typeof fetched.data.attempts, "number");
  assert.equal(typeof fetched.data.maxAttempts, "number");

  withSqlite((db) => {
    const queueRows = db
      .prepare(
        `
          SELECT id
          FROM workflow_queue_jobs
          WHERE workflow_id = ?
        `,
      )
      .all(created.data.id) as Array<{ id: string }>;
    assert.equal(queueRows.length >= 1, true);
  });
});

test("rag index forced failure emits notification delivery event", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "image",
      sourceRef: "assets/banner.png",
      forceFailureCode: "RAG_INDEX_EMBEDDING_FAILED",
      forceFailurePhase: "embedding",
      idempotencyKey: `rag-fail-${Date.now()}`,
    }),
  });
  assert.equal(response.status, 202);
  const json = await asJson<{
    ok: boolean;
    data: { id: string; status: string; errorCode: string | null };
  }>(response);
  assert.equal(json.ok, true);
  assert.equal(json.data.status, "failed");
  assert.equal(json.data.errorCode, "RAG_INDEX_EMBEDDING_FAILED");

  withSqlite((db) => {
    const delivery = db
      .prepare(
        `
          SELECT event_type AS eventType, severity, status
          FROM notification_deliveries
          WHERE event_type = 'rag.embedding.failed'
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get() as { eventType: string; severity: string; status: string } | undefined;
    assert.ok(delivery);
    assert.equal(delivery?.eventType, "rag.embedding.failed");
    assert.equal(delivery?.severity, "error");
    assert.equal(delivery?.status, "failed");
  });
});

test("rag retry endpoint denies operator without rag:update permission", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const createResponse = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/retry-case.md",
      forceFailureCode: "RAG_INDEX_RETRY_DENY",
      forceFailurePhase: "index",
      forceFailureAttempts: 1,
      idempotencyKey: `rag-retry-deny-${Date.now()}`,
    }),
  });
  assert.equal(createResponse.status, 202);
  const created = await asJson<{ data: { id: string } }>(createResponse);

  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const retryResponse = await fetch(`${baseUrl}/plugin/rag/jobs/${encodeURIComponent(created.data.id)}/retry`, {
    method: "POST",
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(retryResponse.status, 403);
  const json = await asJson<{ error: string }>(retryResponse);
  assert.match(json.error, /Missing permission: rag:update/i);
});

test("rag retry endpoint requeues failed jobs and promotes dead-letter at retry limit", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const failedResponse = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/retry-success.md",
      forceFailureCode: "RAG_INDEX_TEMP_FAIL",
      forceFailurePhase: "index",
      forceFailureAttempts: 1,
      idempotencyKey: `rag-retry-ok-${Date.now()}`,
    }),
  });
  assert.equal(failedResponse.status, 202);
  const failedJob = await asJson<{ data: { id: string; status: string; attempts: number } }>(failedResponse);
  assert.equal(failedJob.data.status, "failed");
  assert.equal(failedJob.data.attempts, 1);

  const retryResponse = await fetch(`${baseUrl}/plugin/rag/jobs/${encodeURIComponent(failedJob.data.id)}/retry`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(retryResponse.status, 200);
  const retried = await asJson<{ ok: boolean; data: { status: string; attempts: number } }>(retryResponse);
  assert.equal(retried.ok, true);
  assert.equal(retried.data.status, "pending");
  assert.equal(retried.data.attempts, 2);

  const nearLimitResponse = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/retry-dead-letter.md",
      forceFailureCode: "RAG_INDEX_NEAR_LIMIT",
      forceFailurePhase: "index",
      forceFailureAttempts: 2,
      idempotencyKey: `rag-retry-deadletter-${Date.now()}`,
    }),
  });
  assert.equal(nearLimitResponse.status, 202);
  const nearLimitJob = await asJson<{ data: { id: string; status: string; attempts: number } }>(nearLimitResponse);
  assert.equal(nearLimitJob.data.status, "failed");
  assert.equal(nearLimitJob.data.attempts, 2);

  const deadLetterResponse = await fetch(
    `${baseUrl}/plugin/rag/jobs/${encodeURIComponent(nearLimitJob.data.id)}/retry`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(deadLetterResponse.status, 200);
  const deadLetter = await asJson<{ ok: boolean; data: { status: string; attempts: number; errorCode: string } }>(
    deadLetterResponse,
  );
  assert.equal(deadLetter.ok, true);
  assert.equal(deadLetter.data.status, "dead_letter");
  assert.equal(deadLetter.data.attempts, 3);
  assert.equal(deadLetter.data.errorCode, "RAG_INDEX_DEAD_LETTER");
});

test("rag query endpoint denies operator without rag:query permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({
      query: "deployment policy",
      topK: 3,
    }),
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: rag:query/i);
});

test("rag query endpoint returns contract shape and persists query log", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const fixtureSuffix = `${Date.now()}`;

  withSqlite((db) => {
    const now = new Date().toISOString();
    const collectionId = `rag_collection_${fixtureSuffix}`;
    const recordId = `rag_record_${fixtureSuffix}`;
    const chunkId = `rag_chunk_${fixtureSuffix}`;
    db.prepare(
      `
        INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
    ).run(collectionId, "Operations", "Ops data", "qa@test.local", now, now);
    db.prepare(
      `
        INSERT INTO rag_records (
          id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'indexed', '{}', NULL, NULL, ?, ?)
      `,
    ).run(recordId, collectionId, "docs/ops-runbook.md", "document", now, now);
    db.prepare(
      `
        INSERT INTO rag_chunks (
          id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at
        ) VALUES (?, ?, 0, ?, '{}', 0, 120, ?)
      `,
    ).run(chunkId, recordId, "Deployment policy requires approval and rollback preparation.", now);
  });

  const response = await fetch(`${baseUrl}/plugin/rag/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      query: "deployment policy",
      topK: 3,
    }),
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    ok: boolean;
    data: {
      query: string;
      topK: number;
      answer: string;
      citations: Array<{
        chunkId: string;
        recordId: string;
        collectionId: string;
        sourceRef: string;
        score: number;
        excerpt: string;
      }>;
      trace: {
        retrievalStrategy: string;
        filters: { collectionId: string | null };
        totalCandidates: number;
      };
      latencyMs: number;
      logId: string;
    };
  }>(response);
  assert.equal(json.ok, true);
  assert.equal(json.data.query, "deployment policy");
  assert.equal(json.data.topK, 3);
  assert.equal(typeof json.data.answer, "string");
  assert.equal(Array.isArray(json.data.citations), true);
  assert.equal(json.data.citations.length >= 1, true);
  assert.equal(typeof json.data.citations[0]?.chunkId, "string");
  assert.equal(typeof json.data.citations[0]?.sourceRef, "string");
  assert.equal(typeof json.data.citations[0]?.score, "number");
  assert.equal(typeof json.data.trace.retrievalStrategy, "string");
  assert.equal(typeof json.data.trace.totalCandidates, "number");
  assert.equal(typeof json.data.latencyMs, "number");
  assert.equal(typeof json.data.logId, "string");

  withSqlite((db) => {
    const row = db
      .prepare(
        `
          SELECT id
          FROM rag_query_logs
          WHERE id = ?
        `,
      )
      .get(json.data.logId) as { id: string } | undefined;
    assert.ok(row);
  });
});

test("rag query trace export returns persisted query log payload", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const now = new Date().toISOString();
  const collectionId = `rag_export_collection_${suffix}`;
  const recordId = `rag_export_record_${suffix}`;
  const chunkId = `rag_export_chunk_${suffix}`;

  withSqlite((db) => {
    db.prepare(
      `INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(collectionId, "Export", "trace export validation", "qa@test.local", now, now);
    db.prepare(
      `
        INSERT INTO rag_records (id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at)
        VALUES (?, ?, ?, 'document', 'indexed', '{}', NULL, NULL, ?, ?)
      `,
    ).run(recordId, collectionId, "docs/export-trace.md", now, now);
    db.prepare(
      `
        INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
        VALUES (?, ?, 0, ?, '{}', 0, 128, ?)
      `,
    ).run(chunkId, recordId, "trace export retrieval token for query log validation", now);
  });

  const queryResponse = await fetch(`${baseUrl}/plugin/rag/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      query: "trace export retrieval token",
      collectionId,
      topK: 2,
    }),
  });
  assert.equal(queryResponse.status, 200);
  const queryJson = await asJson<{ ok: boolean; data: { logId: string } }>(queryResponse);
  assert.equal(queryJson.ok, true);
  assert.equal(typeof queryJson.data.logId, "string");

  const exportResponse = await fetch(
    `${baseUrl}/plugin/rag/query-logs/${encodeURIComponent(queryJson.data.logId)}/export`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(exportResponse.status, 200);
  const exportJson = await asJson<{
    ok: boolean;
    data: {
      id: string;
      query: string;
      topK: number;
      latencyMs: number | null;
      retrievedRefs: string[];
      trace: { retrievalStrategy: string; totalCandidates: number };
      createdAt: string;
      correlationId: string | null;
    };
  }>(exportResponse);
  assert.equal(exportJson.ok, true);
  assert.equal(exportJson.data.id, queryJson.data.logId);
  assert.equal(exportJson.data.query, "trace export retrieval token");
  assert.equal(exportJson.data.topK, 2);
  assert.equal(Array.isArray(exportJson.data.retrievedRefs), true);
  assert.equal(exportJson.data.retrievedRefs.length >= 1, true);
  assert.equal(typeof exportJson.data.trace.retrievalStrategy, "string");
  assert.equal(typeof exportJson.data.trace.totalCandidates, "number");
  assert.equal(typeof exportJson.data.createdAt, "string");
});

test("rag e2e happy path supports index query inspect and export trace", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;

  const indexResponse = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: `docs/final-happy-${suffix}.md`,
      idempotencyKey: `rag-final-happy-${suffix}`,
      policyOutcome: "allow",
      sensitive: false,
    }),
  });
  assert.equal(indexResponse.status, 202);
  const indexJson = await asJson<{ ok: boolean; data: { id: string } }>(indexResponse);
  assert.equal(indexJson.ok, true);
  assert.equal(typeof indexJson.data.id, "string");

  const ingestResponse = await fetch(`${baseUrl}/plugin/rag/ingest`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceRef: `fixtures/final-happy-${suffix}.png`,
      sourceType: "multimodal_fixture",
      mimeType: "image/png",
      assetClass: "image",
      title: `Final happy ${suffix}`,
      contentHint: "Release readiness requires deployment policy approval and audit trace export.",
      policyOutcome: "allow",
      sensitive: false,
    }),
  });
  assert.equal(ingestResponse.status, 202);
  const ingestJson = await asJson<{
    ok: boolean;
    data: { recordId: string; chunkId: string; assetClass: string };
  }>(ingestResponse);
  assert.equal(ingestJson.ok, true);
  assert.equal(typeof ingestJson.data.recordId, "string");
  assert.equal(typeof ingestJson.data.chunkId, "string");

  const queryResponse = await fetch(`${baseUrl}/plugin/rag/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      query: "deployment policy approval",
      topK: 3,
      policyOutcome: "allow",
      sensitive: false,
    }),
  });
  assert.equal(queryResponse.status, 200);
  const queryJson = await asJson<{
    ok: boolean;
    data: { logId: string; citations: Array<{ chunkId: string }>; trace: { totalCandidates: number } };
  }>(queryResponse);
  assert.equal(queryJson.ok, true);
  assert.equal(typeof queryJson.data.logId, "string");
  assert.equal(queryJson.data.citations.length >= 1, true);
  assert.equal(typeof queryJson.data.trace.totalCandidates, "number");

  const recordResponse = await fetch(`${baseUrl}/plugin/rag/records/${encodeURIComponent(ingestJson.data.recordId)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(recordResponse.status, 200);
  const recordJson = await asJson<{ ok: boolean; data: { id: string; sourceRef: string; metadata: { assetClass?: string } } }>(
    recordResponse,
  );
  assert.equal(recordJson.ok, true);
  assert.equal(recordJson.data.id, ingestJson.data.recordId);
  assert.equal(recordJson.data.sourceRef, `fixtures/final-happy-${suffix}.png`);
  assert.equal(recordJson.data.metadata.assetClass, "image");

  const exportResponse = await fetch(
    `${baseUrl}/plugin/rag/query-logs/${encodeURIComponent(queryJson.data.logId)}/export`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(exportResponse.status, 200);
  const exportJson = await asJson<{
    ok: boolean;
    data: { id: string; query: string; retrievedRefs: string[]; trace: { totalCandidates: number } };
  }>(exportResponse);
  assert.equal(exportJson.ok, true);
  assert.equal(exportJson.data.id, queryJson.data.logId);
  assert.equal(exportJson.data.query, "deployment policy approval");
  assert.equal(Array.isArray(exportJson.data.retrievedRefs), true);
  assert.equal(exportJson.data.retrievedRefs.length >= 1, true);
  assert.equal(typeof exportJson.data.trace.totalCandidates, "number");
});

test("rag e2e failure path reaches dead-letter and emits notification delivery", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;

  const failedResponse = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: `docs/final-failure-${suffix}.md`,
      forceFailureCode: "RAG_FINAL_EMBED_FAIL",
      forceFailurePhase: "embedding",
      forceFailureAttempts: 2,
      idempotencyKey: `rag-final-failure-${suffix}`,
      policyOutcome: "allow",
      sensitive: false,
    }),
  });
  assert.equal(failedResponse.status, 202);
  const failedJson = await asJson<{ ok: boolean; data: { id: string; status: string; attempts: number } }>(failedResponse);
  assert.equal(failedJson.ok, true);
  assert.equal(failedJson.data.status, "failed");
  assert.equal(failedJson.data.attempts, 2);

  const deadLetterResponse = await fetch(
    `${baseUrl}/plugin/rag/jobs/${encodeURIComponent(failedJson.data.id)}/retry`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        policyOutcome: "allow",
        sensitive: false,
      }),
    },
  );
  assert.equal(deadLetterResponse.status, 200);
  const deadLetterJson = await asJson<{ ok: boolean; data: { status: string; errorCode: string } }>(deadLetterResponse);
  assert.equal(deadLetterJson.ok, true);
  assert.equal(deadLetterJson.data.status, "dead_letter");
  assert.equal(deadLetterJson.data.errorCode, "RAG_INDEX_DEAD_LETTER");

  withSqlite((db) => {
    const delivery = db
      .prepare(
        `
          SELECT event_type AS eventType, status, detail
          FROM notification_deliveries
          WHERE event_type = 'rag.index.failed'
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get() as { eventType: string; status: string; detail: string } | undefined;
    assert.ok(delivery);
    assert.equal(delivery?.eventType, "rag.index.failed");
    assert.equal(delivery?.status, "failed");
    const detail = JSON.parse(delivery?.detail ?? "{}") as { jobId?: string; errorCode?: string; detail?: string };
    assert.equal(detail.jobId, failedJson.data.id);
    assert.equal(detail.errorCode, "RAG_INDEX_DEAD_LETTER");
    assert.match(detail.detail ?? "", /dead-letter/i);
  });
});

test("rag query honors collection filter and topK limits", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const now = new Date().toISOString();
  const c1 = `rag_collection_one_${suffix}`;
  const c2 = `rag_collection_two_${suffix}`;
  const r1 = `rag_record_one_${suffix}`;
  const r2 = `rag_record_two_${suffix}`;

  withSqlite((db) => {
    db.prepare(
      `INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(c1, "Collection One", "", "qa@test.local", now, now);
    db.prepare(
      `INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(c2, "Collection Two", "", "qa@test.local", now, now);

    db.prepare(
      `
        INSERT INTO rag_records (id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at)
        VALUES (?, ?, ?, 'document', 'indexed', '{}', NULL, NULL, ?, ?)
      `,
    ).run(r1, c1, "docs/alpha.md", now, now);
    db.prepare(
      `
        INSERT INTO rag_records (id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at)
        VALUES (?, ?, ?, 'document', 'indexed', '{}', NULL, NULL, ?, ?)
      `,
    ).run(r2, c2, "docs/beta.md", now, now);

    db.prepare(
      `
        INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
        VALUES (?, ?, 0, ?, '{}', 0, 64, ?)
      `,
    ).run(`chunk_one_${suffix}`, r1, "shared retrieval token alpha", now);
    db.prepare(
      `
        INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
        VALUES (?, ?, 0, ?, '{}', 0, 64, ?)
      `,
    ).run(`chunk_two_${suffix}`, r2, "shared retrieval token beta", now);
  });

  const response = await fetch(`${baseUrl}/plugin/rag/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      query: "shared retrieval token",
      collectionId: c1,
      topK: 1,
    }),
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    ok: boolean;
    data: {
      topK: number;
      citations: Array<{ collectionId: string }>;
      trace: { filters: { collectionId: string | null } };
    };
  }>(response);
  assert.equal(json.ok, true);
  assert.equal(json.data.topK, 1);
  assert.equal(json.data.citations.length, 1);
  assert.equal(json.data.citations[0]?.collectionId, c1);
  assert.equal(json.data.trace.filters.collectionId, c1);
});

test("rag inspection endpoints deny operator without rag:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/records`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: rag:list/i);
});

test("rag inspection list endpoints support filter, sort, and pagination contracts", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const now = new Date().toISOString();
  const c1 = `rag_inspect_collection_one_${suffix}`;
  const c2 = `rag_inspect_collection_two_${suffix}`;
  const r1 = `rag_inspect_record_one_${suffix}`;
  const r2 = `rag_inspect_record_two_${suffix}`;
  const ch1 = `rag_inspect_chunk_one_${suffix}`;
  const ch2 = `rag_inspect_chunk_two_${suffix}`;

  withSqlite((db) => {
    db.prepare(
      `INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(c1, `Alpha ${suffix}`, "Alpha collection", "qa@test.local", now, now);
    db.prepare(
      `INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(c2, `Beta ${suffix}`, "Beta collection", "qa@test.local", now, now);

    db.prepare(
      `
        INSERT INTO rag_records (id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at)
        VALUES (?, ?, ?, 'document', 'indexed', ?, NULL, NULL, ?, ?)
      `,
    ).run(r1, c1, "docs/rag-alpha.md", JSON.stringify({ versionHash: "alpha-v1" }), now, now);
    db.prepare(
      `
        INSERT INTO rag_records (id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at)
        VALUES (?, ?, ?, 'document', 'failed', ?, 'RAG_PARSE_FAILED', 'broken', ?, ?)
      `,
    ).run(r2, c2, "docs/rag-beta.md", JSON.stringify({ versionHash: "beta-v1" }), now, now);

    db.prepare(
      `
        INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
        VALUES (?, ?, 0, ?, ?, 0, 64, ?)
      `,
    ).run(ch1, r1, "alpha preview content", JSON.stringify({ parser: "text" }), now);
    db.prepare(
      `
        INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
        VALUES (?, ?, 1, ?, ?, 65, 120, ?)
      `,
    ).run(ch2, r2, "beta preview content", JSON.stringify({ parser: "text" }), now);
  });

  const collectionsResponse = await fetch(
    `${baseUrl}/plugin/rag/collections?query=${encodeURIComponent(`Alpha ${suffix}`)}&limit=1&page=1&sortBy=name&sortDir=asc`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(collectionsResponse.status, 200);
  const collectionsJson = await asJson<{
    ok: boolean;
    data: { items: Array<{ id: string; name: string }>; pagination: { page: number; limit: number; total: number; pages: number } };
  }>(collectionsResponse);
  assert.equal(collectionsJson.ok, true);
  assert.equal(collectionsJson.data.items.length, 1);
  assert.equal(collectionsJson.data.items[0]?.id, c1);
  assert.equal(collectionsJson.data.pagination.page, 1);
  assert.equal(collectionsJson.data.pagination.limit, 1);
  assert.equal(collectionsJson.data.pagination.total >= 1, true);

  const recordsResponse = await fetch(
    `${baseUrl}/plugin/rag/records?collectionId=${encodeURIComponent(c1)}&status=indexed&limit=1&page=1&sortBy=updatedAt&sortDir=desc`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(recordsResponse.status, 200);
  const recordsJson = await asJson<{
    ok: boolean;
    data: {
      items: Array<{ id: string; collectionId: string; status: string; extractedPreview: string }>;
      pagination: { page: number; limit: number; total: number; pages: number };
    };
  }>(recordsResponse);
  assert.equal(recordsJson.ok, true);
  assert.equal(recordsJson.data.items.length, 1);
  assert.equal(recordsJson.data.items[0]?.id, r1);
  assert.equal(recordsJson.data.items[0]?.collectionId, c1);
  assert.equal(recordsJson.data.items[0]?.status, "indexed");
  assert.match(recordsJson.data.items[0]?.extractedPreview ?? "", /alpha preview content/i);
  assert.equal(recordsJson.data.pagination.limit, 1);
  assert.equal(recordsJson.data.pagination.page, 1);

  const chunksResponse = await fetch(
    `${baseUrl}/plugin/rag/chunks?recordId=${encodeURIComponent(r1)}&limit=1&page=1&sortBy=chunkIndex&sortDir=asc`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(chunksResponse.status, 200);
  const chunksJson = await asJson<{
    ok: boolean;
    data: {
      items: Array<{ id: string; recordId: string; chunkIndex: number; contentPreview: string }>;
      pagination: { page: number; limit: number; total: number; pages: number };
    };
  }>(chunksResponse);
  assert.equal(chunksJson.ok, true);
  assert.equal(chunksJson.data.items.length, 1);
  assert.equal(chunksJson.data.items[0]?.id, ch1);
  assert.equal(chunksJson.data.items[0]?.recordId, r1);
  assert.equal(chunksJson.data.items[0]?.chunkIndex, 0);
  assert.match(chunksJson.data.items[0]?.contentPreview ?? "", /alpha preview content/i);
  assert.equal(chunksJson.data.pagination.limit, 1);
  assert.equal(chunksJson.data.pagination.page, 1);
});

test("rag record and chunk details include provenance and extraction fields", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const now = new Date().toISOString();
  const collectionId = `rag_detail_collection_${suffix}`;
  const recordId = `rag_detail_record_${suffix}`;
  const chunkId = `rag_detail_chunk_${suffix}`;

  withSqlite((db) => {
    db.prepare(
      `INSERT INTO rag_collections (id, name, description, owner, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(collectionId, `Detail ${suffix}`, "detail collection", "qa@test.local", now, now);

    db.prepare(
      `
        INSERT INTO rag_records (id, collection_id, source_ref, source_type, status, metadata_json, error_code, error_detail, created_at, updated_at)
        VALUES (?, ?, ?, 'document', 'indexed', ?, NULL, NULL, ?, ?)
      `,
    ).run(
      recordId,
      collectionId,
      "docs/rag-detail.md",
      JSON.stringify({
        versionHash: "ver-123",
        sourceUpdatedAt: "2026-03-28T12:00:00.000Z",
        author: "qa",
      }),
      now,
      now,
    );

    db.prepare(
      `
        INSERT INTO rag_chunks (id, record_id, chunk_index, content, metadata_json, start_offset, end_offset, created_at)
        VALUES (?, ?, 2, ?, ?, 120, 240, ?)
      `,
    ).run(
      chunkId,
      recordId,
      "Detailed extracted content for provenance verification in manual and automated QA.",
      JSON.stringify({ parser: "pdf", page: 3 }),
      now,
    );

    db.prepare(
      `
        INSERT INTO rag_embeddings (id, chunk_id, provider, model, vector_ref, dimensions, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(`rag_embedding_${suffix}`, chunkId, "mock", "mock-embed-v1", "vec://mock/1", 1536, now);
  });

  const recordResponse = await fetch(`${baseUrl}/plugin/rag/records/${encodeURIComponent(recordId)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(recordResponse.status, 200);
  const recordJson = await asJson<{
    ok: boolean;
    data: {
      id: string;
      extractedPreview: string;
      provenance: { sourceRef: string; sourceType: string; versionHash: string | null; sourceUpdatedAt: string | null };
      chunks: { total: number; firstChunkIndex: number | null; lastChunkIndex: number | null };
      metadata: { author?: string };
    };
  }>(recordResponse);
  assert.equal(recordJson.ok, true);
  assert.equal(recordJson.data.id, recordId);
  assert.match(recordJson.data.extractedPreview, /Detailed extracted content/i);
  assert.equal(recordJson.data.provenance.sourceRef, "docs/rag-detail.md");
  assert.equal(recordJson.data.provenance.sourceType, "document");
  assert.equal(recordJson.data.provenance.versionHash, "ver-123");
  assert.equal(recordJson.data.provenance.sourceUpdatedAt, "2026-03-28T12:00:00.000Z");
  assert.equal(recordJson.data.chunks.total, 1);
  assert.equal(recordJson.data.chunks.firstChunkIndex, 2);
  assert.equal(recordJson.data.chunks.lastChunkIndex, 2);
  assert.equal(recordJson.data.metadata.author, "qa");

  const chunkResponse = await fetch(`${baseUrl}/plugin/rag/chunks/${encodeURIComponent(chunkId)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(chunkResponse.status, 200);
  const chunkJson = await asJson<{
    ok: boolean;
    data: {
      id: string;
      chunkIndex: number;
      startOffset: number | null;
      endOffset: number | null;
      contentPreview: string;
      content: string;
      provenance: { sourceRef: string; sourceType: string; versionHash: string | null };
      metadata: { parser?: string; page?: number };
      embeddings: { count: number; providers: string[]; models: string[] };
    };
  }>(chunkResponse);
  assert.equal(chunkJson.ok, true);
  assert.equal(chunkJson.data.id, chunkId);
  assert.equal(chunkJson.data.chunkIndex, 2);
  assert.equal(chunkJson.data.startOffset, 120);
  assert.equal(chunkJson.data.endOffset, 240);
  assert.match(chunkJson.data.contentPreview, /Detailed extracted content/i);
  assert.match(chunkJson.data.content, /provenance verification/i);
  assert.equal(chunkJson.data.provenance.sourceRef, "docs/rag-detail.md");
  assert.equal(chunkJson.data.provenance.sourceType, "document");
  assert.equal(chunkJson.data.provenance.versionHash, "ver-123");
  assert.equal(chunkJson.data.metadata.parser, "pdf");
  assert.equal(chunkJson.data.metadata.page, 3);
  assert.equal(chunkJson.data.embeddings.count, 1);
  assert.ok(chunkJson.data.embeddings.providers.includes("mock"));
  assert.ok(chunkJson.data.embeddings.models.includes("mock-embed-v1"));
});

test("rag connector contract endpoint exposes required capabilities", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  withSqlite((db) => {
    const now = new Date().toISOString();
    db.prepare(
      `
        INSERT INTO integration_connectors (
          id, name, provider, status, base_url, config_json, last_tested_at, test_error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
        ON CONFLICT(id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
      `,
    ).run(
      "connector_canto",
      "Canto Storage",
      "canto",
      "connected",
      "https://canto.example.test",
      "{}",
      now,
      now,
    );
    db.prepare(
      `
        INSERT INTO integration_connectors (
          id, name, provider, status, base_url, config_json, last_tested_at, test_error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
        ON CONFLICT(id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
      `,
    ).run(
      "connector_indesign",
      "InDesign Server",
      "indesign",
      "connected",
      "https://indesign.example.test",
      "{}",
      now,
      now,
    );
  });

  const response = await fetch(`${baseUrl}/plugin/rag/connectors`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    ok: boolean;
    data: Array<{
      id: string;
      provider: string;
      category: string;
      capabilities: {
        listAssets: boolean;
        fetchMetadata: boolean;
        fetchContent: boolean;
        emitSyncEvents: boolean;
      };
    }>;
  }>(response);
  assert.equal(json.ok, true);
  assert.equal(json.data.length >= 2, true);
  const canto = json.data.find((item) => item.provider === "canto");
  const indesign = json.data.find((item) => item.provider === "indesign");
  assert.ok(canto);
  assert.ok(indesign);
  assert.equal(canto?.category, "cloud_drive");
  assert.equal(indesign?.category, "dam");
  assert.equal(canto?.capabilities.listAssets, true);
  assert.equal(canto?.capabilities.fetchMetadata, true);
  assert.equal(canto?.capabilities.fetchContent, true);
  assert.equal(canto?.capabilities.emitSyncEvents, true);
});

test("rag connector sync emits create/update/delete events and triggers reindex jobs", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  withSqlite((db) => {
    const now = new Date().toISOString();
    db.prepare(
      `
        INSERT INTO integration_connectors (
          id, name, provider, status, base_url, config_json, last_tested_at, test_error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
        ON CONFLICT(id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
      `,
    ).run(
      "connector_canto",
      "Canto Storage",
      "canto",
      "connected",
      "https://canto.example.test",
      "{}",
      now,
      now,
    );
  });

  for (const eventType of ["create", "update", "delete"] as const) {
    const response = await fetch(`${baseUrl}/plugin/rag/connectors/connector_canto/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        eventType,
        limit: 1,
        assetId: `asset_${eventType}_${Date.now()}`,
        policyOutcome: "allow",
        sensitive: false,
      }),
    });
    assert.equal(response.status, 202);
    const json = await asJson<{
      ok: boolean;
      data: {
        jobsTriggered: number;
        assetsProcessed: number;
        events: Array<{ eventType: string; connectorId: string; assetId: string }>;
      };
    }>(response);
    assert.equal(json.ok, true);
    assert.equal(json.data.assetsProcessed, 1);
    assert.equal(json.data.jobsTriggered >= 1, true);
    assert.equal(json.data.events.length, 1);
    assert.equal(json.data.events[0]?.eventType, eventType);
    assert.equal(json.data.events[0]?.connectorId, "connector_canto");
  }

  withSqlite((db) => {
    const eventCounts = db
      .prepare(
        `
          SELECT event_type AS eventType, COUNT(1) AS total
          FROM integration_sync_events
          WHERE connector_id = 'connector_canto'
          GROUP BY event_type
        `,
      )
      .all() as Array<{ eventType: string; total: number }>;
    assert.ok(eventCounts.some((row) => row.eventType === "create" && Number(row.total) >= 1));
    assert.ok(eventCounts.some((row) => row.eventType === "update" && Number(row.total) >= 1));
    assert.ok(eventCounts.some((row) => row.eventType === "delete" && Number(row.total) >= 1));

    const jobCount = db
      .prepare(
        `
          SELECT COUNT(1) AS total
          FROM rag_index_jobs
          WHERE idempotency_key LIKE 'connector-sync:connector_canto:%'
        `,
      )
      .get() as { total: number } | undefined;
    assert.equal(Number(jobCount?.total ?? 0) >= 3, true);
  });
});

test("rag multimodal ingestion stores image/video/layout-package artifacts with source linkage", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const fixtureSuffix = `${Date.now()}`;
  const fixtures = [
    {
      sourceRef: `fixtures/text-${fixtureSuffix}.txt`,
      mimeType: "text/plain",
      assetClass: "text",
      expectedField: null,
    },
    {
      sourceRef: `fixtures/pdf-${fixtureSuffix}.pdf`,
      mimeType: "application/pdf",
      assetClass: "pdf",
      expectedField: null,
    },
    {
      sourceRef: `fixtures/image-${fixtureSuffix}.png`,
      mimeType: "image/png",
      assetClass: "image",
      expectedField: "ocrText",
    },
    {
      sourceRef: `fixtures/video-${fixtureSuffix}.mp4`,
      mimeType: "video/mp4",
      assetClass: "video",
      expectedField: "transcript",
    },
    {
      sourceRef: `fixtures/layout-${fixtureSuffix}.idml`,
      mimeType: "application/vnd.adobe.indesign-idml-package",
      assetClass: "layout_package",
      expectedField: "textFrames",
    },
  ] as const;

  const ingested: Array<{ sourceRef: string; recordId: string; chunkId: string; assetClass: string }> = [];
  for (const fixture of fixtures) {
    const response = await fetch(`${baseUrl}/plugin/rag/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        sourceRef: fixture.sourceRef,
        sourceType: "multimodal_fixture",
        mimeType: fixture.mimeType,
        assetClass: fixture.assetClass,
        title: `Fixture ${fixture.assetClass}`,
      }),
    });
    assert.equal(response.status, 202);
    const json = await asJson<{
      ok: boolean;
      data: {
        recordId: string;
        chunkId: string;
        assetClass: string;
        artifacts: Record<string, unknown>;
      };
    }>(response);
    assert.equal(json.ok, true);
    assert.equal(json.data.assetClass, fixture.assetClass);
    if (fixture.expectedField) {
      assert.ok(json.data.artifacts[fixture.expectedField] !== undefined);
    }
    ingested.push({
      sourceRef: fixture.sourceRef,
      recordId: json.data.recordId,
      chunkId: json.data.chunkId,
      assetClass: json.data.assetClass,
    });
  }

  withSqlite((db) => {
    for (const item of ingested) {
      const recordRow = db
        .prepare(
          `
            SELECT source_ref AS sourceRef, metadata_json AS metadataJson
            FROM rag_records
            WHERE id = ?
          `,
        )
        .get(item.recordId) as { sourceRef: string; metadataJson: string } | undefined;
      assert.ok(recordRow);
      assert.equal(recordRow?.sourceRef, item.sourceRef);
      const recordMetadata = JSON.parse(recordRow?.metadataJson ?? "{}") as {
        assetClass?: string;
        artifacts?: Record<string, unknown>;
      };
      assert.equal(recordMetadata.assetClass, item.assetClass);
      assert.ok(recordMetadata.artifacts && typeof recordMetadata.artifacts === "object");

      const chunkRow = db
        .prepare(
          `
            SELECT record_id AS recordId, metadata_json AS metadataJson, content
            FROM rag_chunks
            WHERE id = ?
          `,
        )
        .get(item.chunkId) as { recordId: string; metadataJson: string; content: string } | undefined;
      assert.ok(chunkRow);
      assert.equal(chunkRow?.recordId, item.recordId);
      assert.equal(typeof chunkRow?.content, "string");
      assert.equal((chunkRow?.content?.length ?? 0) > 0, true);
      const chunkMetadata = JSON.parse(chunkRow?.metadataJson ?? "{}") as {
        assetClass?: string;
        artifacts?: Record<string, unknown>;
      };
      assert.equal(chunkMetadata.assetClass, item.assetClass);
      assert.ok(chunkMetadata.artifacts && typeof chunkMetadata.artifacts === "object");

      const embeddingRow = db
        .prepare(
          `
            SELECT provider, model, vector_ref AS vectorRef
            FROM rag_embeddings
            WHERE chunk_id = ?
            LIMIT 1
          `,
        )
        .get(item.chunkId) as { provider: string; model: string; vectorRef: string | null } | undefined;
      assert.ok(embeddingRow);
      assert.equal(typeof embeddingRow?.provider, "string");
      assert.equal(typeof embeddingRow?.model, "string");
      assert.equal((embeddingRow?.vectorRef?.length ?? 0) > 0, true);
    }
  });
});

test("rag connector capability mapping derives shared asset classes for indesign canva and other providers", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const fixtures = [
    {
      provider: "indesign",
      sourceRef: `indesign:campaign-layout-${suffix}.idml`,
      mimeType: "application/vnd.adobe.indesign-idml-package",
      expectedAssetClass: "layout_package",
    },
    {
      provider: "canva",
      sourceRef: `canva:hero-banner-${suffix}.png`,
      mimeType: "image/png",
      expectedAssetClass: "image",
    },
    {
      provider: "generic",
      sourceRef: `generic:playbook-${suffix}.pdf`,
      mimeType: "application/pdf",
      expectedAssetClass: "pdf",
    },
  ] as const;

  for (const fixture of fixtures) {
    const response = await fetch(`${baseUrl}/plugin/rag/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        sourceType: `connector:${fixture.provider}`,
        sourceRef: fixture.sourceRef,
        mimeType: fixture.mimeType,
        title: `${fixture.provider} fixture`,
      }),
    });
    assert.equal(response.status, 202);
    const json = await asJson<{ ok: boolean; data: { assetClass: string } }>(response);
    assert.equal(json.ok, true);
    assert.equal(json.data.assetClass, fixture.expectedAssetClass);
  }

  withSqlite((db) => {
    for (const fixture of fixtures) {
      const row = db
        .prepare(
          `
            SELECT source_type AS sourceType, metadata_json AS metadataJson
            FROM rag_records
            WHERE source_ref = ?
            ORDER BY created_at DESC
            LIMIT 1
          `,
        )
        .get(fixture.sourceRef) as { sourceType: string; metadataJson: string } | undefined;
      assert.ok(row);
      assert.equal(row?.sourceType, `connector:${fixture.provider}`);
      const metadata = JSON.parse(row?.metadataJson ?? "{}") as { assetClass?: string };
      assert.equal(metadata.assetClass, fixture.expectedAssetClass);
    }
  });
});

test("rag policy outcomes enforce allow warn deny and require_approval", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const denied = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/policy-deny.md",
      sensitive: true,
      policyOutcome: "deny",
    }),
  });
  assert.equal(denied.status, 403);
  const deniedJson = await asJson<{ error: string; policy: { outcome: string } }>(denied);
  assert.equal(deniedJson.error, "policy_denied");
  assert.equal(deniedJson.policy.outcome, "deny");

  const approvalRequired = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/policy-approval.md",
      sensitive: true,
      policyOutcome: "require_approval",
    }),
  });
  assert.equal(approvalRequired.status, 202);
  const approvalJson = await asJson<{
    ok: boolean;
    approvalRequired: boolean;
    approvalRequestId: string;
    policy: { outcome: string };
  }>(approvalRequired);
  assert.equal(approvalJson.ok, false);
  assert.equal(approvalJson.approvalRequired, true);
  assert.equal(typeof approvalJson.approvalRequestId, "string");
  assert.equal(approvalJson.policy.outcome, "require_approval");

  const warned = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      sourceType: "document",
      sourceRef: "docs/policy-warn.md",
      sensitive: true,
      policyOutcome: "warn",
      idempotencyKey: `rag-policy-warn-${Date.now()}`,
    }),
  });
  assert.equal(warned.status, 202);
  const warnedJson = await asJson<{ ok: boolean; data: { policy: { outcome: string } } }>(warned);
  assert.equal(warnedJson.ok, true);
  assert.equal(warnedJson.data.policy.outcome, "warn");
});

test("rag connector sync approval gate blocks sensitive sync until approval token is provided", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  withSqlite((db) => {
    const now = new Date().toISOString();
    db.prepare(
      `
        INSERT INTO integration_connectors (
          id, name, provider, status, base_url, config_json, last_tested_at, test_error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
        ON CONFLICT(id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
      `,
    ).run("connector_canto", "Canto Storage", "canto", "connected", "https://canto.example.test", "{}", now, now);
  });

  const blocked = await fetch(`${baseUrl}/plugin/rag/connectors/connector_canto/sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      eventType: "update",
      limit: 1,
      sensitive: true,
      policyOutcome: "require_approval",
    }),
  });
  assert.equal(blocked.status, 202);
  const blockedJson = await asJson<{
    approvalRequired: boolean;
    approvalRequestId: string;
    policy: { outcome: string };
  }>(blocked);
  assert.equal(blockedJson.approvalRequired, true);
  assert.equal(blockedJson.policy.outcome, "require_approval");

  const allowed = await fetch(`${baseUrl}/plugin/rag/connectors/connector_canto/sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      eventType: "update",
      limit: 1,
      sensitive: true,
      policyOutcome: "require_approval",
      approvalRequestId: blockedJson.approvalRequestId,
      assetId: `asset-approval-${Date.now()}`,
    }),
  });
  assert.equal(allowed.status, 202);
  const allowedJson = await asJson<{ ok: boolean; data: { policy: { outcome: string }; jobsTriggered: number } }>(allowed);
  assert.equal(allowedJson.ok, true);
  assert.equal(allowedJson.data.policy.outcome, "require_approval");
  assert.equal(allowedJson.data.jobsTriggered >= 1, true);
});

test("rag correlation id propagates across request to job and failure notification", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const correlationId = `corr-rag-${Date.now()}`;
  const response = await fetch(`${baseUrl}/plugin/rag/index`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
      "x-correlation-id": correlationId,
    },
    body: JSON.stringify({
      sourceType: "image",
      sourceRef: "assets/correlation.png",
      forceFailureCode: "RAG_CORR_FAIL",
      forceFailurePhase: "embedding",
      idempotencyKey: `rag-corr-${Date.now()}`,
      policyOutcome: "allow",
    }),
  });
  assert.equal(response.status, 202);
  const json = await asJson<{ ok: boolean; data: { id: string; correlationId: string } }>(response);
  assert.equal(json.ok, true);
  assert.equal(json.data.correlationId, correlationId);

  withSqlite((db) => {
    const job = db
      .prepare(`SELECT correlation_id AS correlationId FROM rag_index_jobs WHERE id = ?`)
      .get(json.data.id) as { correlationId: string | null } | undefined;
    assert.equal(job?.correlationId, correlationId);

    const delivery = db
      .prepare(
        `
          SELECT correlation_id AS correlationId
          FROM notification_deliveries
          WHERE event_type = 'rag.embedding.failed'
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get() as { correlationId: string | null } | undefined;
    assert.equal(delivery?.correlationId, correlationId);
  });
});

test("rag settings validation and kill switch behavior", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const invalid = await fetch(`${baseUrl}/plugin/rag/settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      vectorDbProvider: "",
      topK: 999,
      embeddingMode: "hybrid",
      embeddingProvider: "",
    }),
  });
  assert.equal(invalid.status, 400);
  const invalidJson = await asJson<{ error: string; errors: string[] }>(invalid);
  assert.equal(invalidJson.error, "settings_validation_failed");
  assert.equal(invalidJson.errors.length > 0, true);
  assert.ok(invalidJson.errors.some((item) => /embeddingMode/i.test(item)));
  assert.ok(invalidJson.errors.some((item) => /embeddingProvider/i.test(item)));

  const update = await fetch(`${baseUrl}/plugin/rag/settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      vectorDbProvider: "sqlite_local",
      embeddingMode: "external",
      embeddingProvider: "openai",
      embeddingModel: "embed-v2",
      retrievalModel: "retrieval-v2",
      topK: 6,
      chunkSize: 900,
      chunkOverlap: 100,
      timeoutMs: 12000,
      retryLimit: 4,
      agenticModeEnabled: true,
      deterministicFallbackEnabled: false,
    }),
  });
  assert.equal(update.status, 200);
  const updateJson = await asJson<{
    ok: boolean;
    data: { settings: { topK: number; agenticModeEnabled: boolean; embeddingMode: string; embeddingProvider: string }; warnings: string[] };
  }>(
    update,
  );
  assert.equal(updateJson.ok, true);
  assert.equal(updateJson.data.settings.topK, 6);
  assert.equal(updateJson.data.settings.agenticModeEnabled, false);
  assert.equal(updateJson.data.settings.embeddingMode, "external");
  assert.equal(updateJson.data.settings.embeddingProvider, "openai");
  assert.ok(updateJson.data.warnings.includes("agentic_mode_blocked_by_kill_switch"));

  const read = await fetch(`${baseUrl}/plugin/rag/settings`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(read.status, 200);
  const readJson = await asJson<{
    ok: boolean;
    data: {
      runtime: {
        effectiveAgenticEnabled: boolean;
        bootstrapDefaults: { vectorDbProvider: string; embeddingMode: string; embeddingProvider: string; topK: number };
        topKGuidance: { recommendedRange: string; notes: string[] };
      };
    };
  }>(read);
  assert.equal(readJson.ok, true);
  assert.equal(readJson.data.runtime.effectiveAgenticEnabled, false);
  assert.equal(typeof readJson.data.runtime.bootstrapDefaults.vectorDbProvider, "string");
  assert.equal(typeof readJson.data.runtime.bootstrapDefaults.embeddingMode, "string");
  assert.equal(typeof readJson.data.runtime.bootstrapDefaults.embeddingProvider, "string");
  assert.equal(typeof readJson.data.runtime.bootstrapDefaults.topK, "number");
  assert.equal(readJson.data.runtime.topKGuidance.recommendedRange, "3-8");
  assert.equal(readJson.data.runtime.topKGuidance.notes.length >= 1, true);
});

test("rag vector store health endpoint returns readiness diagnostics", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const response = await fetch(`${baseUrl}/plugin/rag/health/vector-store`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    ok: boolean;
    data: {
      checkedAt: string;
      vectorStore: {
        ready: boolean;
        status: string;
        reason: string;
        provider: string;
        probeUrl: string | null;
      };
    };
  }>(response);
  assert.equal(json.ok, true);
  assert.equal(typeof json.data.checkedAt, "string");
  assert.equal(typeof json.data.vectorStore.ready, "boolean");
  assert.equal(typeof json.data.vectorStore.status, "string");
  assert.equal(typeof json.data.vectorStore.reason, "string");
  assert.equal(typeof json.data.vectorStore.provider, "string");
  assert.equal(json.data.vectorStore.probeUrl === null || typeof json.data.vectorStore.probeUrl === "string", true);
});

test("rag provider adapter returns normalized errors for disabled vector and missing embedding credentials", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const disableVector = await fetch(`${baseUrl}/plugin/rag/settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      vectorDbProvider: "disabled",
      embeddingMode: "external",
      embeddingProvider: "openai",
      embeddingModel: "mock-embedding-v1",
      retrievalModel: "mock-retrieval-v1",
    }),
  });
  assert.equal(disableVector.status, 200);

  const disabledQuery = await fetch(`${baseUrl}/plugin/rag/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ query: "policy", topK: 3 }),
  });
  assert.equal(disabledQuery.status, 503);
  const disabledJson = await asJson<{ ok: boolean; error: string }>(disabledQuery);
  assert.equal(disabledJson.ok, false);
  assert.equal(disabledJson.error, "vector_store_disabled");

  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const previousEmbeddingKey = process.env.RAG_EMBEDDING_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.RAG_EMBEDDING_API_KEY;

  try {
    const externalProviderNoKey = await fetch(`${baseUrl}/plugin/rag/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        vectorDbProvider: "sqlite_local",
        embeddingMode: "external",
        embeddingProvider: "cohere",
        embeddingModel: "cohere-embed-v3",
        retrievalModel: "mock-retrieval-v1",
      }),
    });
    assert.equal(externalProviderNoKey.status, 200);

    const ingestWithoutKey = await fetch(`${baseUrl}/plugin/rag/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        sourceRef: `fixtures/provider-failure-${Date.now()}.txt`,
        sourceType: "multimodal_fixture",
        mimeType: "text/plain",
        assetClass: "text",
      }),
    });
    assert.equal(ingestWithoutKey.status, 503);
    const ingestWithoutKeyJson = await asJson<{ ok: boolean; error: string }>(ingestWithoutKey);
    assert.equal(ingestWithoutKeyJson.ok, false);
    assert.equal(ingestWithoutKeyJson.error, "embedding_provider_unconfigured");
  } finally {
    if (previousOpenAiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousOpenAiKey;
    }
    if (previousEmbeddingKey === undefined) {
      delete process.env.RAG_EMBEDDING_API_KEY;
    } else {
      process.env.RAG_EMBEDDING_API_KEY = previousEmbeddingKey;
    }
    await fetch(`${baseUrl}/plugin/rag/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        vectorDbProvider: "sqlite_local",
        embeddingMode: "external",
        embeddingProvider: "openai",
        embeddingModel: "mock-embedding-v1",
        retrievalModel: "mock-retrieval-v1",
      }),
    });
  }
});

test("rag embedding test endpoint validates embedding coverage for all default input classes", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const response = await fetch(`${baseUrl}/plugin/rag/embedding/test`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
      "x-correlation-id": `corr-embed-matrix-${Date.now()}`,
    },
    body: JSON.stringify({
      cleanupAfter: true,
    }),
  });
  assert.equal(response.status, 200);
  const json = await asJson<{
    ok: boolean;
    data: {
      usedDefaultFixtures: boolean;
      results: Array<{
        id: string;
        sourceType: string;
        derivedAssetClass: string;
        embeddingCount: number;
        embeddingProviders: string[];
        embeddingModels: string[];
        status: "ok" | "error";
        errorCode: string | null;
      }>;
    };
  }>(response);
  assert.equal(json.ok, true);
  assert.equal(json.data.usedDefaultFixtures, true);
  assert.equal(json.data.results.length >= 7, true);
  const assetClasses = new Set(json.data.results.map((item) => item.derivedAssetClass));
  for (const assetClass of ["text", "pdf", "image", "video", "layout_package", "audio", "unknown"] as const) {
    assert.equal(assetClasses.has(assetClass), true, `missing assetClass=${assetClass}`);
  }
  for (const item of json.data.results) {
    assert.equal(item.status, "ok");
    assert.equal(item.errorCode, null);
    assert.equal(item.embeddingCount > 0, true);
    assert.equal(item.embeddingProviders.length > 0, true);
    assert.equal(item.embeddingModels.length > 0, true);
  }
  assert.equal(json.data.results.some((item) => item.sourceType === "connector:indesign"), true);
  assert.equal(json.data.results.some((item) => item.sourceType === "connector:canva"), true);
});

test("webhooks endpoints deny operator without webhooks:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/webhooks/endpoints`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
});

test("webhook endpoint receives activity events and stores delivery status", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  try {
    globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (requestUrl === "https://hooks.discord.test/webhook-1") {
        return new Response(null, { status: 204 });
      }
      return originalFetch(input as RequestInfo, init);
    };

    const createEndpoint = await fetch(`${baseUrl}/plugin/webhooks/endpoints`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: "Discord Alerts",
        url: "https://hooks.discord.test/webhook-1",
        provider: "discord",
        enabled: true,
        eventFilters: ["admin.config.export"],
        maxAttempts: 3,
      }),
    });
    assert.equal(createEndpoint.status, 201);

    const exportResponse = await fetch(`${baseUrl}/config/admin/export?profile=default`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(exportResponse.status, 200);

    let found = false;
    for (let i = 0; i < 20; i += 1) {
      const deliveriesResponse = await fetch(`${baseUrl}/plugin/webhooks/deliveries?limit=50`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(deliveriesResponse.status, 200);
      const deliveries = await asJson<{
        data: Array<{
          eventName: string;
          endpointName: string;
          status: string;
        }>;
      }>(deliveriesResponse);
      found = deliveries.data.some(
        (item) =>
          item.eventName === "admin.config.export" &&
          item.endpointName === "Discord Alerts" &&
          item.status === "success",
      );
      if (found) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    assert.equal(found, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("notifications rules endpoint denies operator without notifications:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/notifications/rules`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
});

test("notifications rule create/list works for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const createResponse = await fetch(`${baseUrl}/plugin/notifications/rules`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: "Critical Incident Alerts",
      eventType: "incident.created",
      severity: "error",
      channelId: "channel_default",
      enabled: true,
    }),
  });
  assert.equal(createResponse.status, 201);

  const listResponse = await fetch(`${baseUrl}/plugin/notifications/rules`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listResponse.status, 200);
  const json = await asJson<{ data: Array<{ name: string; eventType: string }> }>(listResponse);
  assert.ok(json.data.some((item) => item.name === "Critical Incident Alerts"));
  assert.ok(json.data.some((item) => item.eventType === "incident.created"));
});

test("notifications update/test and delivery history work for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const createResponse = await fetch(`${baseUrl}/plugin/notifications/rules`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: "Ops Warning Alerts",
      eventType: "ops.warning",
      severity: "warn",
      channelId: "channel_default",
      enabled: true,
    }),
  });
  assert.equal(createResponse.status, 201);
  const created = await asJson<{ data: { id: string } }>(createResponse);

  const updateResponse = await fetch(`${baseUrl}/plugin/notifications/rules/${encodeURIComponent(created.data.id)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ severity: "error", enabled: false }),
  });
  assert.equal(updateResponse.status, 200);

  const testResponse = await fetch(`${baseUrl}/plugin/notifications/test`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ eventType: "ops.warning", severity: "error" }),
  });
  assert.equal(testResponse.status, 200);

  const deliveriesResponse = await fetch(`${baseUrl}/plugin/notifications/deliveries?limit=20`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(deliveriesResponse.status, 200);
  const deliveries = await asJson<{
    data: Array<{ eventType: string; severity: string; status: string }>;
  }>(deliveriesResponse);
  assert.ok(
    deliveries.data.some(
      (item) => item.eventType === "ops.warning" && item.severity === "error" && item.status === "success",
    ),
  );
});

test("retention policies endpoint denies operator without retention:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/retention/policies`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
});

test("retention policies and dry-run work for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const policiesResponse = await fetch(`${baseUrl}/plugin/retention/policies`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(policiesResponse.status, 200);
  const policiesJson = await asJson<{
    data: Array<{ dataset: string; retentionDays: number }>;
  }>(policiesResponse);
  assert.ok(policiesJson.data.some((item) => item.dataset === "app_logs"));
  assert.ok(policiesJson.data.some((item) => item.dataset === "log_export_events"));

  const dryRun = await fetch(`${baseUrl}/plugin/retention/purge/dry-run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(dryRun.status, 200);
  const dryRunJson = await asJson<{
    data: { appLogsRemoved: number; exportEventsRemoved: number };
  }>(dryRun);
  assert.equal(typeof dryRunJson.data.appLogsRemoved, "number");
  assert.equal(typeof dryRunJson.data.exportEventsRemoved, "number");
});

test("retention purge run removes only stale records and keeps recent records", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = `${Date.now()}`;
  const oldTimestamp = "2001-01-01T00:00:00.000Z";
  const newTimestamp = new Date().toISOString();

  withSqlite((db) => {
    db.prepare(
      `
        INSERT INTO app_logs (
          id, timestamp, level, direction, source, path, method, status_code,
          correlation_id, trace_id, actor_user_id, actor_email, message, payload
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(
      `ret_old_app_${suffix}`,
      oldTimestamp,
      "warn",
      "outbound",
      "test",
      "/retention/old",
      "POST",
      200,
      `corr_old_${suffix}`,
      `trace_old_${suffix}`,
      "user_old",
      "old@test.local",
      "retention-old",
      "{}",
    );
    db.prepare(
      `
        INSERT INTO app_logs (
          id, timestamp, level, direction, source, path, method, status_code,
          correlation_id, trace_id, actor_user_id, actor_email, message, payload
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(
      `ret_new_app_${suffix}`,
      newTimestamp,
      "info",
      "outbound",
      "test",
      "/retention/new",
      "POST",
      200,
      `corr_new_${suffix}`,
      `trace_new_${suffix}`,
      "user_new",
      "new@test.local",
      "retention-new",
      "{}",
    );
    db.prepare(
      `
        INSERT INTO log_export_events (
          id, owner_user_id, owner_email, format, filter_snapshot, row_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(`ret_old_export_${suffix}`, "owner_old", "old@test.local", "csv", "{}", 1, oldTimestamp);
    db.prepare(
      `
        INSERT INTO log_export_events (
          id, owner_user_id, owner_email, format, filter_snapshot, row_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(`ret_new_export_${suffix}`, "owner_new", "new@test.local", "csv", "{}", 1, newTimestamp);
  });

  const updateLogsPolicy = await fetch(`${baseUrl}/plugin/retention/policies/app_logs`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ retentionDays: 30 }),
  });
  assert.equal(updateLogsPolicy.status, 200);
  const updateExportPolicy = await fetch(`${baseUrl}/plugin/retention/policies/log_export_events`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ retentionDays: 30 }),
  });
  assert.equal(updateExportPolicy.status, 200);

  const dryRun = await fetch(`${baseUrl}/plugin/retention/purge/dry-run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(dryRun.status, 200);
  const dryRunJson = await asJson<{ data: { appLogsRemoved: number; exportEventsRemoved: number } }>(dryRun);
  assert.ok(dryRunJson.data.appLogsRemoved >= 1);
  assert.ok(dryRunJson.data.exportEventsRemoved >= 1);

  const runResponse = await fetch(`${baseUrl}/plugin/retention/purge/run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(runResponse.status, 200);

  const jobsResponse = await fetch(`${baseUrl}/plugin/retention/jobs?limit=5`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(jobsResponse.status, 200);
  const jobs = await asJson<{
    data: Array<{ mode: string; status: string; appLogsRemoved: number; exportEventsRemoved: number }>;
  }>(jobsResponse);
  assert.ok(jobs.data.some((job) => job.mode === "run" && job.status === "success"));

  withSqlite((db) => {
    const oldAppExists = db
      .prepare("SELECT id FROM app_logs WHERE id = ?")
      .get(`ret_old_app_${suffix}`) as { id: string } | undefined;
    const newAppExists = db
      .prepare("SELECT id FROM app_logs WHERE id = ?")
      .get(`ret_new_app_${suffix}`) as { id: string } | undefined;
    const oldExportExists = db
      .prepare("SELECT id FROM log_export_events WHERE id = ?")
      .get(`ret_old_export_${suffix}`) as { id: string } | undefined;
    const newExportExists = db
      .prepare("SELECT id FROM log_export_events WHERE id = ?")
      .get(`ret_new_export_${suffix}`) as { id: string } | undefined;

    assert.equal(Boolean(oldAppExists), false);
    assert.equal(Boolean(oldExportExists), false);
    assert.equal(Boolean(newAppExists), true);
    assert.equal(Boolean(newExportExists), true);
  });
});

test("campaign pipeline profiles endpoint denies operator without campaign:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const response = await fetch(`${baseUrl}/plugin/campaign-pipelines/profiles`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(response.status, 403);
  const json = await asJson<{ error: string }>(response);
  assert.match(json.error, /Missing permission: campaign:list/i);
});

test("campaign workflows endpoint lists default workflow and supports profile filter", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const all = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(all.status, 200);
  const allJson = await asJson<{
    ok: boolean;
    data: Array<{ id: string; profileId: string; name: string; status: string; stages: Array<{ id: string }> }>;
  }>(all);
  assert.equal(allJson.ok, true);
  assert.equal(allJson.data.length >= 1, true);
  assert.ok(allJson.data.some((item) => item.id === "arc_campaign_stage_a_f"));
  assert.equal(allJson.data[0].stages.length > 0, true);

  const filtered = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows?profileId=arc_default`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(filtered.status, 200);
  const filteredJson = await asJson<{ ok: boolean; data: Array<{ profileId: string }> }>(filtered);
  assert.equal(filteredJson.ok, true);
  assert.ok(filteredJson.data.every((item) => item.profileId === "arc_default"));
});

test("campaign workflows CRUD supports create update and delete", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = Date.now();

  const create = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      name: `Workflow ${suffix}`,
      description: "Created by integration test",
      status: "active",
      dependencies: ["trello", "rag"],
      stages: [
        { id: "A", title: "Brief Validation", mode: "automatic", dependencies: ["trello_ingest"] },
        { id: "B", title: "Concept", mode: "hybrid", dependencies: ["rag_retrieval"] },
      ],
    }),
  });
  assert.equal(create.status, 201);
  const createJson = await asJson<{
    ok: boolean;
    data: { id: string; name: string; profileId: string; dependencies: string[]; stages: Array<{ id: string }> };
  }>(create);
  assert.equal(createJson.ok, true);
  assert.equal(createJson.data.name, `Workflow ${suffix}`);
  assert.equal(createJson.data.profileId, "arc_default");
  assert.equal(createJson.data.dependencies.includes("trello"), true);
  assert.equal(createJson.data.stages.length, 2);

  const workflowId = createJson.data.id;
  const update = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/${encodeURIComponent(workflowId)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: `Workflow ${suffix} Updated`,
      status: "inactive",
      dependencies: ["trello", "canto"],
    }),
  });
  assert.equal(update.status, 200);
  const updateJson = await asJson<{ ok: boolean; data: { name: string; status: string; dependencies: string[] } }>(update);
  assert.equal(updateJson.ok, true);
  assert.equal(updateJson.data.name, `Workflow ${suffix} Updated`);
  assert.equal(updateJson.data.status, "inactive");
  assert.equal(updateJson.data.dependencies.includes("canto"), true);

  const remove = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/${encodeURIComponent(workflowId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(remove.status, 200);
  const removeJson = await asJson<{ ok: boolean; data: { id: string; deleted: boolean } }>(remove);
  assert.equal(removeJson.ok, true);
  assert.equal(removeJson.data.id, workflowId);
  assert.equal(removeJson.data.deleted, true);

  const missing = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/${encodeURIComponent(workflowId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(missing.status, 404);
});

test("campaign workflow integrations can be read and updated", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const denied = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/integrations`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${operatorToken}`,
    },
    body: JSON.stringify({ webhook: { endpointId: "webhook-1" } }),
  });
  assert.equal(denied.status, 403);

  const update = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/integrations`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      webhook: { endpointId: "webhook-1", trigger: "trello.card.updated" },
      notifications: { ruleIds: ["notify-rule-1"] },
      cron: { schedule: "*/5 * * * *", enabled: true },
      approval: { workflowId: "approval-workflow-1", required: true },
      rules: { policyId: "policy-arc-campaign", mode: "enforce" },
    }),
  });
  assert.equal(update.status, 200);
  const updateJson = await asJson<{
    ok: boolean;
    data: {
      workflowId: string;
      webhook: { endpointId: string };
      notifications: { ruleIds: string[] };
      cron: { schedule: string };
      approval: { workflowId: string };
      rules: { policyId: string };
    };
  }>(update);
  assert.equal(updateJson.ok, true);
  assert.equal(updateJson.data.workflowId, "arc_campaign_stage_a_f");
  assert.equal(updateJson.data.webhook.endpointId, "webhook-1");
  assert.equal(updateJson.data.notifications.ruleIds[0], "notify-rule-1");
  assert.equal(updateJson.data.cron.schedule, "*/5 * * * *");
  assert.equal(updateJson.data.approval.workflowId, "approval-workflow-1");
  assert.equal(updateJson.data.rules.policyId, "policy-arc-campaign");

  const read = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/integrations`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(read.status, 200);
  const readJson = await asJson<{
    ok: boolean;
    data: {
      workflowId: string;
      webhook: { endpointId: string };
      cron: { enabled: boolean };
    };
  }>(read);
  assert.equal(readJson.ok, true);
  assert.equal(readJson.data.workflowId, "arc_campaign_stage_a_f");
  assert.equal(readJson.data.webhook.endpointId, "webhook-1");
  assert.equal(readJson.data.cron.enabled, true);
});

test("campaign workflow execution uses integration bindings and returns deterministic state", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const saveIntegrations = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/integrations`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      notifications: { ruleIds: ["notify-rule-1"] },
      approval: { required: true, workflowId: "approval-wf-1" },
      rules: { policyId: "policy-1", defaultOutcome: "allow" },
      cron: { enabled: true, schedule: "*/10 * * * *" },
    }),
  });
  assert.equal(saveIntegrations.status, 200);

  const pausedRun = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/executions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      triggerType: "manual",
      payload: {},
    }),
  });
  assert.equal(pausedRun.status, 202);
  const pausedJson = await asJson<{
    ok: boolean;
    data: { id: string; status: string; pauseReason: string | null; steps: string[] };
  }>(pausedRun);
  assert.equal(pausedJson.ok, true);
  assert.equal(pausedJson.data.status, "paused");
  assert.equal(pausedJson.data.pauseReason, "approval_required");
  assert.equal(pausedJson.data.steps.includes("approval.pending"), true);

  const approvedRun = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/executions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      triggerType: "manual",
      payload: { approvalDecision: "approve" },
    }),
  });
  assert.equal(approvedRun.status, 202);
  const approvedJson = await asJson<{
    ok: boolean;
    data: { status: string; pauseReason: string | null; steps: string[]; actions: Array<{ type: string }> };
  }>(approvedRun);
  assert.equal(approvedJson.ok, true);
  assert.equal(approvedJson.data.status, "completed");
  assert.equal(approvedJson.data.pauseReason, null);
  assert.equal(approvedJson.data.steps.includes("approval.approved"), true);
  assert.equal(approvedJson.data.steps.includes("notifications.dispatched"), true);
  assert.equal(approvedJson.data.actions.some((item) => item.type === "notifications"), true);

  const history = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/executions?limit=10`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(history.status, 200);
  const historyJson = await asJson<{ ok: boolean; data: Array<{ status: string }> }>(history);
  assert.equal(historyJson.ok, true);
  assert.equal(historyJson.data.length >= 2, true);

  const events = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/events?limit=100`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(events.status, 200);
  const eventsJson = await asJson<{ ok: boolean; data: Array<{ eventType: string; payload: Record<string, unknown> }> }>(events);
  assert.equal(eventsJson.ok, true);
  assert.equal(eventsJson.data.length > 0, true);
  assert.equal(eventsJson.data.some((item) => item.eventType === "workflow.execution.created"), true);
  assert.equal(eventsJson.data.some((item) => item.eventType === "workflow.execution.step"), true);
  assert.equal(eventsJson.data.some((item) => item.eventType === "workflow.execution.action"), true);
  assert.equal(eventsJson.data.some((item) => item.eventType === "trigger.received"), true);
  assert.equal(eventsJson.data.some((item) => item.eventType === "workflow.run.paused"), true);

  const pausedExecutionEvents = [...eventsJson.data]
    .reverse()
    .filter((event) => String(event.payload.executionId ?? "") === pausedJson.data.id);
  assert.equal(
    pausedExecutionEvents.every((event) => typeof event.payload.correlationId === "string" && String(event.payload.correlationId).length > 0),
    true,
  );
  const pausedTimelineIndexes = pausedExecutionEvents.map((event) => Number(event.payload.timelineIndex ?? 0));
  assert.equal(pausedTimelineIndexes.every((value) => Number.isInteger(value) && value > 0), true);
  for (let index = 1; index < pausedTimelineIndexes.length; index += 1) {
    assert.equal(pausedTimelineIndexes[index]! > pausedTimelineIndexes[index - 1]!, true);
  }
  const pausedIndexBy = (eventType: string): number =>
    pausedExecutionEvents.findIndex((event) => event.eventType === eventType);
  const pausedTriggerReceivedIndex = pausedIndexBy("trigger.received");
  const pausedTriggerNormalizedIndex = pausedIndexBy("trigger.normalized");
  const pausedProfileResolvedIndex = pausedIndexBy("profile.resolved");
  const pausedStepStartedIndex = pausedIndexBy("workflow.step.started");
  const pausedStepPausedIndex = pausedIndexBy("workflow.step.paused");
  const pausedRunPausedIndex = pausedIndexBy("workflow.run.paused");

  assert.ok(pausedTriggerReceivedIndex >= 0);
  assert.ok(pausedTriggerNormalizedIndex > pausedTriggerReceivedIndex);
  assert.ok(pausedProfileResolvedIndex > pausedTriggerNormalizedIndex);
  assert.ok(pausedStepStartedIndex > pausedProfileResolvedIndex);
  assert.ok(pausedStepPausedIndex > pausedStepStartedIndex);
  assert.ok(pausedRunPausedIndex > pausedStepPausedIndex);
  const pausedPolicyEvaluatedIndex = pausedIndexBy("policy.evaluated");
  const pausedApprovalRequiredIndex = pausedIndexBy("approval.required");
  assert.ok(pausedPolicyEvaluatedIndex < 0 || pausedPolicyEvaluatedIndex > pausedStepStartedIndex);
  assert.ok(pausedApprovalRequiredIndex < 0 || pausedApprovalRequiredIndex > pausedStepStartedIndex);

  const pausedExecutionId = pausedJson.data.id;
  assert.equal(typeof pausedExecutionId, "string");
  const resumePaused = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/executions/${encodeURIComponent(pausedExecutionId)}/retry`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ mode: "resume" }),
    },
  );
  assert.equal(resumePaused.status, 202);
  const resumeJson = await asJson<{ ok: boolean; data: { id: string; payload: { retryOfExecutionId?: string; retryMode?: string } } }>(
    resumePaused,
  );
  assert.equal(resumeJson.ok, true);
  assert.notEqual(resumeJson.data.id, pausedExecutionId);
  assert.equal(resumeJson.data.payload.retryOfExecutionId, pausedExecutionId);
  assert.equal(resumeJson.data.payload.retryMode, "resume");
});

test("campaign interop dispatch/callback contract enforces correlation and reconciles callback timeline", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const missingCorrelation = await fetch(`${baseUrl}/plugin/campaign-pipelines/interop/executors/n8n/dispatch`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      workflowId: "arc_campaign_stage_a_f",
      triggerType: "manual",
      payload: {},
      dispatchPayload: { workflow: "n8n-workflow-1" },
    }),
  });
  assert.equal(missingCorrelation.status, 400);

  const correlationId = `corr-interop-${Date.now()}`;
  const dispatch = await fetch(`${baseUrl}/plugin/campaign-pipelines/interop/executors/n8n/dispatch`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      workflowId: "arc_campaign_stage_a_f",
      triggerType: "manual",
      correlationId,
      payload: { approvalDecision: "approve" },
      dispatchPayload: { workflow: "n8n-workflow-1", runMode: "prod" },
    }),
  });
  assert.equal(dispatch.status, 202);
  const dispatchJson = await asJson<{
    ok: boolean;
    data: {
      execution: { id: string; workflowId: string; payload: { correlationId: string } };
      interopDispatch: { dispatchId: string; callback: { endpoint: string } };
    };
  }>(dispatch);
  assert.equal(dispatchJson.ok, true);
  assert.equal(dispatchJson.data.execution.payload.correlationId, correlationId);
  assert.equal(typeof dispatchJson.data.interopDispatch.dispatchId, "string");
  assert.equal(String(dispatchJson.data.interopDispatch.callback.endpoint).includes("/interop/executors/n8n/callback"), true);

  const callbackMismatch = await fetch(`${baseUrl}/plugin/campaign-pipelines/interop/executors/n8n/callback`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      executionId: dispatchJson.data.execution.id,
      correlationId: `${correlationId}-mismatch`,
      callbackStatus: "succeeded",
      callbackEventType: "n8n.run.completed",
      callbackPayload: { status: "ok" },
    }),
  });
  assert.equal(callbackMismatch.status, 409);

  const callback = await fetch(`${baseUrl}/plugin/campaign-pipelines/interop/executors/n8n/callback`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      executionId: dispatchJson.data.execution.id,
      correlationId,
      callbackStatus: "succeeded",
      callbackEventType: "n8n.run.completed",
      callbackPayload: { status: "ok", artifactUrl: "https://n8n.example/runs/1" },
    }),
  });
  assert.equal(callback.status, 200);
  const callbackJson = await asJson<{ ok: boolean; data: { executionId: string; correlationId: string } }>(callback);
  assert.equal(callbackJson.ok, true);
  assert.equal(callbackJson.data.executionId, dispatchJson.data.execution.id);
  assert.equal(callbackJson.data.correlationId, correlationId);

  const events = await fetch(`${baseUrl}/plugin/campaign-pipelines/workflows/arc_campaign_stage_a_f/events?limit=200`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(events.status, 200);
  const eventsJson = await asJson<{ ok: boolean; data: Array<{ eventType: string; payload: Record<string, unknown> }> }>(events);
  assert.equal(eventsJson.ok, true);
  const executionEvents = [...eventsJson.data]
    .reverse()
    .filter((event) => String(event.payload.executionId ?? "") === dispatchJson.data.execution.id);
  assert.equal(executionEvents.some((event) => event.eventType === "workflow.interop.dispatch.requested"), true);
  assert.equal(executionEvents.some((event) => event.eventType === "workflow.interop.callback.reconciled"), true);
  assert.equal(
    executionEvents.some(
      (event) => event.eventType === "workflow.run.completed" && String(event.payload.source ?? "") === "external-orchestrator-callback",
    ),
    true,
  );
});

test("campaign connector test bench endpoints validate connectivity and trello preview payload", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const testTrello = await fetch(`${baseUrl}/plugin/campaign-pipelines/connectors/trello/test`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(testTrello.status, 200);
  const testTrelloJson = await asJson<{ ok: boolean; data: { provider: string; status: string; ready: boolean } }>(testTrello);
  assert.equal(testTrelloJson.ok, true);
  assert.equal(testTrelloJson.data.provider, "trello");
  assert.equal(typeof testTrelloJson.data.ready, "boolean");

  const preview = await fetch(`${baseUrl}/plugin/campaign-pipelines/connectors/trello/preview`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      trelloEvent: {
        id: "preview-event-1",
        action: {
          id: "preview-action-1",
          data: {
            board: { id: "board-preview" },
            card: { id: "card-preview", name: "Preview Card", due: "2026-06-15" },
          },
        },
        brief: {
          campaignName: "Preview Campaign",
          campaignObjective: "Payload mapping",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/preview" },
          deadlines: "2026-06-15",
        },
      },
    }),
  });
  assert.equal(preview.status, 200);
  const previewJson = await asJson<{
    ok: boolean;
    data: { preview: { sourceType: string; sourceRef: string; trello: { card: { name: string } } } };
  }>(preview);
  assert.equal(previewJson.ok, true);
  assert.equal(previewJson.data.preview.sourceType, "trello");
  assert.equal(previewJson.data.preview.trello.card.name, "Preview Card");
});

test("campaign trello ingest auto-runs Stage A validation", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const ingest = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      idempotencyKey: `campaign-ingest-${Date.now()}`,
      trelloEvent: {
        id: `trello-event-${Date.now()}`,
        action: {
          id: `trello-action-${Date.now()}`,
          data: {
            board: { id: "board-1" },
            card: { id: "card-1", name: "Webhook Campaign", due: "2026-05-20" },
          },
        },
        brief: {
          campaignName: "Webhook Campaign",
          campaignObjective: "Auto validate from ingest",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/ingest" },
          deadlines: "2026-05-20",
        },
      },
    }),
  });
  assert.equal(ingest.status, 202);
  const ingestJson = await asJson<{
    ok: boolean;
    data: {
      replayed: boolean;
      idempotencyKey: string;
      brief: { id: string; status: string; nextStage: string; validationErrors: string[] };
    };
  }>(ingest);
  assert.equal(ingestJson.ok, true);
  assert.equal(ingestJson.data.replayed, false);
  assert.equal(ingestJson.data.brief.status, "validated");
  assert.equal(ingestJson.data.brief.nextStage, "stage_b_ready");
  assert.equal(ingestJson.data.brief.validationErrors.length, 0);
});

test("campaign trello ingest is idempotent by idempotencyKey", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const idempotencyKey = `campaign-ingest-replay-${Date.now()}`;

  const body = {
    profileId: "arc_default",
    idempotencyKey,
    trelloEvent: {
      id: `trello-event-replay-${Date.now()}`,
      action: {
        id: `trello-action-replay-${Date.now()}`,
        data: {
          board: { id: "board-1" },
          card: { id: "card-1", name: "Replay Campaign", due: "2026-05-21" },
        },
      },
      brief: {
        campaignName: "Replay Campaign",
        campaignObjective: "Replay-safe ingest",
        dates: "single",
        targetAudience: "Audience",
        locations: ["London"],
        keyMessaging: "Message",
        ctas: ["CTA"],
        assetTier: "silver",
        requiredFormats: ["a4_poster"],
        brandAssets: { cantoRef: "canto://arc/ingest-replay" },
        deadlines: "2026-05-21",
      },
    },
  };

  const first = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(body),
  });
  assert.equal(first.status, 202);
  const firstJson = await asJson<{ data: { replayed: boolean; brief: { id: string } } }>(first);
  assert.equal(firstJson.data.replayed, false);

  const replay = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(body),
  });
  assert.equal(replay.status, 200);
  const replayJson = await asJson<{ data: { replayed: boolean; brief: { id: string } } }>(replay);
  assert.equal(replayJson.data.replayed, true);
  assert.equal(replayJson.data.brief.id, firstJson.data.brief.id);
});

test("campaign trello poll ingest processes batch and stores cursor state", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const poll = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello/poll`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      cursor: "2026-03-29T00:00:00.000Z",
      events: [
        {
          id: `poll-event-1-${Date.now()}`,
          action: {
            id: `poll-action-1-${Date.now()}`,
            date: "2026-03-29T00:00:01.000Z",
            data: {
              board: { id: "poll-board" },
              card: { id: "poll-card-1", name: "Poll Campaign 1", due: "2026-05-22" },
            },
          },
          brief: {
            campaignName: "Poll Campaign 1",
            campaignObjective: "Batch ingest 1",
            dates: "single",
            targetAudience: "Audience",
            locations: ["London"],
            keyMessaging: "Message",
            ctas: ["CTA"],
            assetTier: "silver",
            requiredFormats: ["a4_poster"],
            brandAssets: { cantoRef: "canto://arc/poll-1" },
            deadlines: "2026-05-22",
          },
        },
        {
          id: `poll-event-2-${Date.now()}`,
          action: {
            id: `poll-action-2-${Date.now()}`,
            date: "2026-03-29T00:00:02.000Z",
            data: {
              board: { id: "poll-board" },
              card: { id: "poll-card-2", name: "Poll Campaign 2", due: "2026-05-23" },
            },
          },
          brief: {
            campaignName: "Poll Campaign 2",
            campaignObjective: "Batch ingest 2",
            dates: "single",
            targetAudience: "Audience",
            locations: ["London"],
            keyMessaging: "Message",
            ctas: ["CTA"],
            assetTier: "silver",
            requiredFormats: ["a4_poster"],
            brandAssets: { cantoRef: "canto://arc/poll-2" },
            deadlines: "2026-05-23",
          },
        },
      ],
    }),
  });
  assert.equal(poll.status, 202);
  const pollJson = await asJson<{
    ok: boolean;
    data: {
      polledCount: number;
      createdCount: number;
      replayedCount: number;
      cursor: string;
      items: Array<{ briefId: string; replayed: boolean }>;
    };
  }>(poll);
  assert.equal(pollJson.ok, true);
  assert.equal(pollJson.data.polledCount, 2);
  assert.equal(pollJson.data.createdCount, 2);
  assert.equal(pollJson.data.replayedCount, 0);
  assert.equal(pollJson.data.items.length, 2);
  assert.ok(pollJson.data.items.every((item) => item.replayed === false));

  const state = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello/poll/state?profileId=arc_default`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(state.status, 200);
  const stateJson = await asJson<{
    ok: boolean;
    data: { profileId: string; cursor: string | null; totalIngested: number };
  }>(state);
  assert.equal(stateJson.ok, true);
  assert.equal(stateJson.data.profileId, "arc_default");
  assert.equal(typeof stateJson.data.cursor, "string");
  assert.equal(stateJson.data.totalIngested >= 2, true);
});

test("campaign trello poll ingest replays duplicate events by sourceRef idempotency", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const eventId = `poll-replay-event-${Date.now()}`;
  const actionId = `poll-replay-action-${Date.now()}`;

  const payload = {
    profileId: "arc_default",
    events: [
      {
        id: eventId,
        action: {
          id: actionId,
          date: "2026-03-29T00:00:05.000Z",
          data: {
            board: { id: "poll-board" },
            card: { id: "poll-card-replay", name: "Poll Replay Campaign", due: "2026-05-24" },
          },
        },
        brief: {
          campaignName: "Poll Replay Campaign",
          campaignObjective: "Poll replay idempotency",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/poll-replay" },
          deadlines: "2026-05-24",
        },
      },
    ],
  };

  const first = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello/poll`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(payload),
  });
  assert.equal(first.status, 202);
  const firstJson = await asJson<{ data: { createdCount: number; replayedCount: number } }>(first);
  assert.equal(firstJson.data.createdCount, 1);
  assert.equal(firstJson.data.replayedCount, 0);

  const replay = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello/poll`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(payload),
  });
  assert.equal(replay.status, 202);
  const replayJson = await asJson<{ data: { createdCount: number; replayedCount: number } }>(replay);
  assert.equal(replayJson.data.createdCount, 0);
  assert.equal(replayJson.data.replayedCount, 1);
});

test("campaign automation run completes bronze/silver brief when auto QA approve is enabled", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const ingest = await fetch(`${baseUrl}/plugin/campaign-pipelines/ingest/trello`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      idempotencyKey: `campaign-automation-${Date.now()}`,
      trelloEvent: {
        id: `auto-event-${Date.now()}`,
        action: {
          id: `auto-action-${Date.now()}`,
          data: {
            board: { id: "auto-board" },
            card: { id: "auto-card", name: "Automation Campaign", due: "2026-05-30" },
          },
        },
        brief: {
          campaignName: "Automation Campaign",
          campaignObjective: "Auto-complete flow",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/automation" },
          deadlines: "2026-05-30",
        },
      },
    }),
  });
  assert.equal(ingest.status, 202);
  const ingestJson = await asJson<{ data: { brief: { id: string } } }>(ingest);
  const briefId = ingestJson.data.brief.id;

  const run = await fetch(`${baseUrl}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(briefId)}/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      autoConceptApprove: true,
      autoQaApprove: true,
    }),
  });
  assert.equal(run.status, 200);
  const runJson = await asJson<{
    ok: boolean;
    data: { completed: boolean; finalStatus: string; steps: string[]; pauseReason: string | null };
  }>(run);
  assert.equal(runJson.ok, true);
  assert.equal(runJson.data.completed, true);
  assert.equal(runJson.data.finalStatus, "completed");
  assert.equal(runJson.data.pauseReason, null);
  assert.ok(runJson.data.steps.includes("stage_b.concept_generated"));
  assert.ok(runJson.data.steps.includes("stage_c.production_succeeded"));
  assert.ok(runJson.data.steps.includes("stage_e.distribution_published"));
});

test("campaign automation run pauses on manual concept requirement for gold tier", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validate = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `manual-automation-${Date.now()}`,
        brief: {
          campaignName: "Manual Concept Campaign",
          campaignObjective: "Pause for manual concept",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "gold",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/manual-automation" },
          deadlines: "2026-05-31",
        },
      },
    }),
  });
  assert.equal(validate.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validate);
  const briefId = validateJson.data.id;

  const run = await fetch(`${baseUrl}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(briefId)}/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      autoConceptApprove: true,
      autoQaApprove: true,
    }),
  });
  assert.equal(run.status, 200);
  const runJson = await asJson<{
    ok: boolean;
    data: { completed: boolean; finalStatus: string; pauseReason: string | null; steps: string[] };
  }>(run);
  assert.equal(runJson.ok, true);
  assert.equal(runJson.data.completed, false);
  assert.equal(runJson.data.pauseReason, "concept_manual_required");
  assert.equal(runJson.data.finalStatus, "validated");
  assert.ok(runJson.data.steps.includes("stage_b.concept_generated"));
});

test("campaign automation worker tick processes eligible briefs and records run history", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const silver = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `tick-silver-${Date.now()}`,
        brief: {
          campaignName: "Tick Silver Campaign",
          campaignObjective: "Tick auto complete",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/tick-silver" },
          deadlines: "2026-06-01",
        },
      },
    }),
  });
  assert.equal(silver.status, 201);
  const silverJson = await asJson<{ data: { id: string } }>(silver);

  const gold = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `tick-gold-${Date.now()}`,
        brief: {
          campaignName: "Tick Gold Campaign",
          campaignObjective: "Tick manual pause",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "gold",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/tick-gold" },
          deadlines: "2026-06-01",
        },
      },
    }),
  });
  assert.equal(gold.status, 201);
  const goldJson = await asJson<{ data: { id: string } }>(gold);

  const tick = await fetch(`${baseUrl}/plugin/campaign-pipelines/automation/worker/tick`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      profileId: "arc_default",
      limit: 20,
      autoConceptApprove: true,
      autoQaApprove: true,
    }),
  });
  assert.equal(tick.status, 200);
  const tickJson = await asJson<{
    ok: boolean;
    data: {
      scannedCount: number;
      completedCount: number;
      pausedCount: number;
      items: Array<{ briefId: string; completed: boolean; pauseReason: string | null }>;
    };
  }>(tick);
  assert.equal(tickJson.ok, true);
  assert.equal(tickJson.data.scannedCount >= 2, true);
  assert.equal(tickJson.data.completedCount >= 1, true);
  assert.equal(tickJson.data.pausedCount >= 1, true);
  const silverItem = tickJson.data.items.find((item) => item.briefId === silverJson.data.id);
  const goldItem = tickJson.data.items.find((item) => item.briefId === goldJson.data.id);
  assert.equal(Boolean(silverItem), true);
  assert.equal(Boolean(goldItem), true);
  assert.equal(silverItem?.completed, true);
  assert.equal(goldItem?.completed, false);
  assert.equal(goldItem?.pauseReason, "concept_manual_required");

  const silverRuns = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/automation/briefs/${encodeURIComponent(silverJson.data.id)}/runs?limit=5`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(silverRuns.status, 200);
  const silverRunsJson = await asJson<{
    ok: boolean;
    data: Array<{ triggerType: string; status: string; finalStatus: string; steps: string[] }>;
  }>(silverRuns);
  assert.equal(silverRunsJson.ok, true);
  assert.equal(silverRunsJson.data.length >= 1, true);
  assert.equal(silverRunsJson.data[0].triggerType, "worker_tick");
  assert.equal(silverRunsJson.data[0].status, "completed");
  assert.equal(silverRunsJson.data[0].finalStatus, "completed");
  assert.equal(silverRunsJson.data[0].steps.length > 0, true);
});

test("campaign automation worker config and run-due execute on interval gating", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const initialConfig = await fetch(`${baseUrl}/plugin/campaign-pipelines/automation/worker/config`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(initialConfig.status, 200);
  const initialJson = await asJson<{
    ok: boolean;
    data: { enabled: boolean; intervalMs: number; autoConceptApprove: boolean; autoQaApprove: boolean };
  }>(initialConfig);
  assert.equal(initialJson.ok, true);

  const updateConfig = await fetch(`${baseUrl}/plugin/campaign-pipelines/automation/worker/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      enabled: true,
      intervalMs: 1000,
      autoConceptApprove: true,
      autoQaApprove: true,
    }),
  });
  assert.equal(updateConfig.status, 200);
  const updateJson = await asJson<{
    ok: boolean;
    data: { enabled: boolean; intervalMs: number; autoQaApprove: boolean };
  }>(updateConfig);
  assert.equal(updateJson.ok, true);
  assert.equal(updateJson.data.enabled, true);
  assert.equal(updateJson.data.intervalMs, 1000);
  assert.equal(updateJson.data.autoQaApprove, true);

  const validate = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `run-due-${Date.now()}`,
        brief: {
          campaignName: "Run Due Campaign",
          campaignObjective: "Worker run due",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/run-due" },
          deadlines: "2026-06-02",
        },
      },
    }),
  });
  assert.equal(validate.status, 201);

  const firstRun = await fetch(`${baseUrl}/plugin/campaign-pipelines/automation/worker/run-due`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({}),
  });
  assert.equal(firstRun.status, 200);
  const firstRunJson = await asJson<{
    ok: boolean;
    data: { executed: boolean; reason: string; run: { scannedCount: number } | null; nextDueAt: string | null };
  }>(firstRun);
  assert.equal(firstRunJson.ok, true);
  assert.equal(firstRunJson.data.executed, true);
  assert.equal(firstRunJson.data.reason, "ran");
  assert.equal((firstRunJson.data.run?.scannedCount ?? 0) >= 1, true);
  assert.equal(typeof firstRunJson.data.nextDueAt, "string");

  const secondRun = await fetch(`${baseUrl}/plugin/campaign-pipelines/automation/worker/run-due`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({}),
  });
  assert.equal(secondRun.status, 200);
  const secondRunJson = await asJson<{
    ok: boolean;
    data: { executed: boolean; reason: string; nextDueAt: string | null };
  }>(secondRun);
  assert.equal(secondRunJson.ok, true);
  assert.equal(secondRunJson.data.executed, false);
  assert.equal(secondRunJson.data.reason, "not_due");
  assert.equal(typeof secondRunJson.data.nextDueAt, "string");
});

test("campaign pipeline validates brief and evaluates approval signals for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-${Date.now()}`,
        brief: {
          campaignName: "Spring Launch",
          campaignObjective: "Drive awareness",
          dates: "single",
          targetAudience: "Commuters",
          locations: ["London"],
          keyMessaging: "Book today",
          ctas: ["Book now"],
          assetTier: "silver",
          requiredFormats: ["a4_poster", "facebook_1200x628"],
          brandAssets: { cantoRef: "canto://arc/spring-launch" },
          deadlines: "2026-04-05",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{
    ok: boolean;
    data: {
      id: string;
      status: string;
      conceptMode: string;
      nextStage: string;
      parsed: { assetTier: string; requiredFormats: string[] };
      validationErrors: string[];
    };
  }>(validateResponse);
  assert.equal(validateJson.ok, true);
  assert.equal(validateJson.data.status, "validated");
  assert.equal(validateJson.data.conceptMode, "automated");
  assert.equal(validateJson.data.nextStage, "stage_b_ready");
  assert.equal(validateJson.data.parsed.assetTier, "silver");
  assert.equal(validateJson.data.parsed.requiredFormats.includes("a4_poster"), true);
  assert.equal(validateJson.data.validationErrors.length, 0);

  const signalResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/signals/evaluate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        signals: [{ type: "label", key: "status", value: "approved" }],
      }),
    },
  );
  assert.equal(signalResponse.status, 200);
  const signalJson = await asJson<{
    ok: boolean;
    data: {
      decision: string;
      reasonCode: string;
      nextStage: string;
      escalationTarget: string | null;
      diagnostics: { scenario: string; ruleConflict: boolean };
      matchedApprovalSignals: Array<{ type: string }>;
    };
  }>(signalResponse);
  assert.equal(signalJson.ok, true);
  assert.equal(signalJson.data.decision, "proceed");
  assert.equal(signalJson.data.reasonCode, "approval_signal_valid");
  assert.equal(signalJson.data.nextStage, "stage_c_ready");
  assert.equal(signalJson.data.escalationTarget, null);
  assert.equal(signalJson.data.diagnostics.scenario, "approval");
  assert.equal(signalJson.data.diagnostics.ruleConflict, false);
  assert.equal(signalJson.data.matchedApprovalSignals.length, 1);

  const briefResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(briefResponse.status, 200);
  const briefJson = await asJson<{ ok: boolean; data: { status: string } }>(briefResponse);
  assert.equal(briefJson.ok, true);
  assert.equal(briefJson.data.status, "concept_approved");
});

test("campaign signal decision tree pauses with diagnostics when format-class rules conflict", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const saveSettings = await fetch(`${baseUrl}/plugin/campaign-pipelines/settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      config: {
        triggerPolicy: {
          acceptedSignals: ["label", "checklist", "custom_field", "comment_command"],
          approvalIndicators: ["approved"],
          rejectionIndicators: ["rejected"],
          decisionTree: {
            formatClassPatterns: {
              print: ["a4", "poster"],
              social: ["facebook", "instagram"],
              video: ["video"],
              layout_package: ["indesign", "indd"],
              email: ["email", "header"],
              generic: ["generic"],
            },
            rulesByFormatClass: {
              print: {
                approvalOutcome: "proceed",
                noSignalOutcome: "pause",
                rejectionOutcome: "pause",
                ambiguousOutcome: "pause",
                unsupportedSignalOutcome: "pause",
                escalationTarget: "role:design_manager",
              },
              social: {
                approvalOutcome: "proceed",
                noSignalOutcome: "ignore",
                rejectionOutcome: "pause",
                ambiguousOutcome: "pause",
                unsupportedSignalOutcome: "pause",
                escalationTarget: "role:marketing_pm",
              },
              video: {
                approvalOutcome: "proceed",
                noSignalOutcome: "pause",
                rejectionOutcome: "pause",
                ambiguousOutcome: "pause",
                unsupportedSignalOutcome: "pause",
                escalationTarget: "role:motion_lead",
              },
              layout_package: {
                approvalOutcome: "proceed",
                noSignalOutcome: "pause",
                rejectionOutcome: "pause",
                ambiguousOutcome: "pause",
                unsupportedSignalOutcome: "pause",
                escalationTarget: "role:design_ops",
              },
              email: {
                approvalOutcome: "proceed",
                noSignalOutcome: "ignore",
                rejectionOutcome: "pause",
                ambiguousOutcome: "pause",
                unsupportedSignalOutcome: "pause",
                escalationTarget: "role:crm_manager",
              },
              generic: {
                approvalOutcome: "proceed",
                noSignalOutcome: "ignore",
                rejectionOutcome: "pause",
                ambiguousOutcome: "pause",
                unsupportedSignalOutcome: "pause",
                escalationTarget: "role:campaign_pm",
              },
            },
          },
        },
      },
    }),
  });
  assert.equal(saveSettings.status, 200);

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-conflict-${Date.now()}`,
        brief: {
          campaignName: "Policy Conflict Test",
          campaignObjective: "Exercise decision tree conflict",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster", "facebook_1200x628"],
          brandAssets: { cantoRef: "canto://arc/conflict" },
          deadlines: "2026-04-19",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);

  const signalResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/signals/evaluate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ signals: [] }),
    },
  );
  assert.equal(signalResponse.status, 200);
  const signalJson = await asJson<{
    ok: boolean;
    data: {
      decision: string;
      reasonCode: string;
      escalationTarget: string | null;
      diagnostics: {
        scenario: string;
        formatClasses: string[];
        ruleConflict: boolean;
        appliedRules: Array<{ formatClass: string; decision: string }>;
      };
    };
  }>(signalResponse);
  assert.equal(signalJson.ok, true);
  assert.equal(signalJson.data.decision, "pause");
  assert.equal(signalJson.data.reasonCode, "rule_conflict");
  assert.equal(signalJson.data.escalationTarget, "role:design_manager");
  assert.equal(signalJson.data.diagnostics.scenario, "no_signal");
  assert.equal(signalJson.data.diagnostics.ruleConflict, true);
  assert.equal(signalJson.data.diagnostics.formatClasses.includes("print"), true);
  assert.equal(signalJson.data.diagnostics.formatClasses.includes("social"), true);
  assert.equal(signalJson.data.diagnostics.appliedRules.some((item) => item.decision === "pause"), true);
  assert.equal(signalJson.data.diagnostics.appliedRules.some((item) => item.decision === "ignore"), true);
});

test("campaign pipeline settings validate and reject invalid config", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const invalidValidate = await fetch(`${baseUrl}/plugin/campaign-pipelines/settings/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      config: {
        triggerPolicy: {
          acceptedSignals: [],
          approvalIndicators: [],
          rejectionIndicators: [],
        },
        tierDefaults: {
          bronze: [],
          silver: [],
          gold: [],
          platinum: [],
          diamond: [],
        },
        qa: {
          sampleRateByTier: {
            bronze: 2,
            silver: 2,
            gold: 2,
            platinum: 2,
            diamond: 2,
          },
        },
        amends: {
          maxRoundsByTier: {
            bronze: 99,
            silver: 99,
            gold: 99,
            platinum: 99,
            diamond: 99,
          },
          manualTriggerEnabled: true,
        },
        distribution: {
          cantoFolderPattern: "",
        },
      },
    }),
  });
  assert.equal(invalidValidate.status, 400);
  const invalidJson = await asJson<{ ok: boolean; error: string; errors: string[] }>(invalidValidate);
  assert.equal(invalidJson.ok, false);
  assert.equal(invalidJson.error, "settings_validation_failed");
  assert.equal(invalidJson.errors.length > 0, true);
});

test("campaign concept generate and approve transitions brief to concept_approved", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-concept-approve-${Date.now()}`,
        brief: {
          campaignName: "Stage B Concept Approve",
          campaignObjective: "Generate and approve concept",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/stage-b-approve" },
          deadlines: "2026-04-25",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);
  const briefId = validateJson.data.id;

  const generate = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/concept/generate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(generate.status, 201);
  const generateJson = await asJson<{
    ok: boolean;
    data: { conceptId: string; conceptMode: string; status: string; nextStage: string };
  }>(generate);
  assert.equal(generateJson.ok, true);
  assert.equal(generateJson.data.conceptMode, "automated");
  assert.equal(generateJson.data.status, "draft");
  assert.equal(generateJson.data.nextStage, "stage_b_review");

  const concept = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/concept`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(concept.status, 200);
  const conceptJson = await asJson<{ ok: boolean; data: { id: string; status: string; amendRound: number } }>(concept);
  assert.equal(conceptJson.ok, true);
  assert.equal(conceptJson.data.id, generateJson.data.conceptId);
  assert.equal(conceptJson.data.status, "draft");
  assert.equal(conceptJson.data.amendRound, 1);

  const approve = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/concept/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ decision: "approve", notes: "Looks approved." }),
  });
  assert.equal(approve.status, 200);
  const approveJson = await asJson<{ ok: boolean; data: { status: string; nextStage: string } }>(approve);
  assert.equal(approveJson.ok, true);
  assert.equal(approveJson.data.status, "approved");
  assert.equal(approveJson.data.nextStage, "stage_c_ready");

  const brief = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(brief.status, 200);
  const briefJson = await asJson<{ ok: boolean; data: { status: string } }>(brief);
  assert.equal(briefJson.ok, true);
  assert.equal(briefJson.data.status, "concept_approved");
});

test("campaign concept amend loop escalates after max rounds", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-concept-amend-${Date.now()}`,
        brief: {
          campaignName: "Stage B Concept Amend",
          campaignObjective: "Escalate after amend limit",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/stage-b-amend" },
          deadlines: "2026-04-25",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);
  const briefId = validateJson.data.id;

  for (let round = 1; round <= 2; round += 1) {
    const generate = await fetch(
      `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/concept/generate`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}` },
      },
    );
    assert.equal(generate.status, 201);

    const amend = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/concept/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: "amend", notes: `Need changes ${round}` }),
    });
    assert.equal(amend.status, 200);
    const amendJson = await asJson<{
      ok: boolean;
      data: { status: string; escalationRequired: boolean; nextStage: string; amendRound: number };
    }>(amend);
    assert.equal(amendJson.ok, true);
    if (round === 1) {
      assert.equal(amendJson.data.status, "amend_requested");
      assert.equal(amendJson.data.escalationRequired, false);
      assert.equal(amendJson.data.nextStage, "stage_b_review");
      assert.equal(amendJson.data.amendRound, 1);
    } else {
      assert.equal(amendJson.data.status, "escalated_manual");
      assert.equal(amendJson.data.escalationRequired, true);
      assert.equal(amendJson.data.nextStage, "manual_intervention_required");
      assert.equal(amendJson.data.amendRound, 2);
    }
  }

  const brief = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(brief.status, 200);
  const briefJson = await asJson<{ ok: boolean; data: { status: string } }>(brief);
  assert.equal(briefJson.ok, true);
  assert.equal(briefJson.data.status, "failed");
});

test("campaign production dispatch denies operator without campaign:update permission", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        brief: {
          campaignName: "Dispatch Deny",
          campaignObjective: "Validate deny",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/deny" },
          deadlines: "2026-04-15",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);

  const approveResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/signals/evaluate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        signals: [{ type: "label", key: "status", value: "approved" }],
      }),
    },
  );
  assert.equal(approveResponse.status, 200);

  const dispatchResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/production/dispatch`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${operatorToken}`,
      },
      body: JSON.stringify({
        payload: {
          masterAsset: "canto://arc/master.indd",
          targets: [{ formatKey: "a4_poster", outputExt: "pdf" }],
        },
      }),
    },
  );
  assert.equal(dispatchResponse.status, 403);
});

test("campaign production dispatch validates contract and executes desktop bridge stub", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-prod-${Date.now()}`,
        brief: {
          campaignName: "Stage C Dispatch",
          campaignObjective: "Create production outputs",
          dates: "single",
          targetAudience: "Commuters",
          locations: ["London"],
          keyMessaging: "Book now",
          ctas: ["Book"],
          assetTier: "silver",
          requiredFormats: ["a4_poster", "facebook_1200x628"],
          brandAssets: { cantoRef: "canto://arc/stage-c" },
          deadlines: "2026-04-20",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ ok: boolean; data: { id: string } }>(validateResponse);
  assert.equal(validateJson.ok, true);

  const approveResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/signals/evaluate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        signals: [{ type: "label", key: "status", value: "approved" }],
      }),
    },
  );
  assert.equal(approveResponse.status, 200);

  const invalidDispatch = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/production/dispatch`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        payload: {
          masterAsset: "",
          targets: [],
        },
      }),
    },
  );
  assert.equal(invalidDispatch.status, 400);
  const invalidJson = await asJson<{ ok: boolean; error: string; errors: string[] }>(invalidDispatch);
  assert.equal(invalidJson.ok, false);
  assert.equal(invalidJson.error, "production_payload_invalid");
  assert.equal(invalidJson.errors.length > 0, true);

  const dispatchResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/production/dispatch`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        payload: {
          masterAsset: "canto://arc/stage-c/master-a4.indd",
          targets: [
            { formatKey: "a4_poster", outputExt: "pdf" },
            { formatKey: "facebook_1200x628", outputExt: "jpg" },
          ],
        },
      }),
    },
  );
  assert.equal(dispatchResponse.status, 202);
  const dispatchJson = await asJson<{
    ok: boolean;
    data: { jobId: string; status: string; nextStage: string };
  }>(dispatchResponse);
  assert.equal(dispatchJson.ok, true);
  assert.equal(dispatchJson.data.status, "queued");
  assert.equal(dispatchJson.data.nextStage, "production_in_progress");

  const executeResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/production/jobs/${encodeURIComponent(dispatchJson.data.jobId)}/execute`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    },
  );
  assert.equal(executeResponse.status, 200);
  const executeJson = await asJson<{
    ok: boolean;
    data: {
      id: string;
      status: string;
      attempts: number;
      errorCode: string | null;
      result: { artifacts?: Array<{ formatKey: string; fileName: string }>; qualityChecks?: { passed?: boolean } } | null;
    };
  }>(executeResponse);
  assert.equal(executeJson.ok, true);
  assert.equal(executeJson.data.status, "succeeded");
  assert.equal(executeJson.data.attempts >= 1, true);
  assert.equal(executeJson.data.errorCode, null);
  assert.equal((executeJson.data.result?.artifacts?.length ?? 0) >= 2, true);
  assert.equal(executeJson.data.result?.qualityChecks?.passed, true);
});

test("campaign QA review create and approve transitions to stage_e_ready", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-qa-approve-${Date.now()}`,
        brief: {
          campaignName: "Stage D Approve",
          campaignObjective: "QA approve path",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/stage-d-approve" },
          deadlines: "2026-04-30",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);

  const approveSignal = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/signals/evaluate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ signals: [{ type: "label", key: "status", value: "approved" }] }),
    },
  );
  assert.equal(approveSignal.status, 200);

  const dispatch = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/production/dispatch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ payload: { masterAsset: "canto://arc/master.indd", targets: [{ formatKey: "a4_poster", outputExt: "pdf" }] } }),
    },
  );
  assert.equal(dispatch.status, 202);
  const dispatchJson = await asJson<{ data: { jobId: string } }>(dispatch);

  const execute = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/production/jobs/${encodeURIComponent(dispatchJson.data.jobId)}/execute`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(execute.status, 200);

  const createReview = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/qa/review/create`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ productionJobId: dispatchJson.data.jobId }),
    },
  );
  assert.equal(createReview.status, 201);
  const reviewJson = await asJson<{ ok: boolean; data: { reviewId: string; status: string; nextStage: string } }>(createReview);
  assert.equal(reviewJson.ok, true);
  assert.equal(reviewJson.data.status, "pending_approval");
  assert.equal(reviewJson.data.nextStage, "qa_review");

  const decision = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/qa/review/decision`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: "approve", notes: "Approved contact sheet." }),
    },
  );
  assert.equal(decision.status, 200);
  const decisionJson = await asJson<{ ok: boolean; data: { status: string; nextStage: string } }>(decision);
  assert.equal(decisionJson.ok, true);
  assert.equal(decisionJson.data.status, "approved");
  assert.equal(decisionJson.data.nextStage, "stage_e_ready");
});

test("campaign QA rework escalates to manual intervention after tier amend limit", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-qa-rework-${Date.now()}`,
        brief: {
          campaignName: "Stage D Rework",
          campaignObjective: "QA rework path",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/stage-d-rework" },
          deadlines: "2026-04-30",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);

  const approveSignal = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/signals/evaluate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ signals: [{ type: "label", key: "status", value: "approved" }] }),
    },
  );
  assert.equal(approveSignal.status, 200);

  for (let round = 1; round <= 2; round += 1) {
    const dispatch = await fetch(
      `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/production/dispatch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          payload: {
            masterAsset: `canto://arc/rework-${round}.indd`,
            targets: [{ formatKey: "a4_poster", outputExt: "pdf" }],
          },
        }),
      },
    );
    assert.equal(dispatch.status, 202);
    const dispatchJson = await asJson<{ data: { jobId: string } }>(dispatch);

    const execute = await fetch(
      `${baseUrl}/plugin/campaign-pipelines/production/jobs/${encodeURIComponent(dispatchJson.data.jobId)}/execute`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}` },
      },
    );
    assert.equal(execute.status, 200);

    const createReview = await fetch(
      `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/qa/review/create`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ productionJobId: dispatchJson.data.jobId }),
      },
    );
    assert.equal(createReview.status, 201);

    const decision = await fetch(
      `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/qa/review/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ decision: "rework", notes: `Need changes round ${round}` }),
      },
    );
    assert.equal(decision.status, 200);
    const decisionJson = await asJson<{
      ok: boolean;
      data: { status: string; escalationRequired: boolean; nextStage: string };
    }>(decision);
    assert.equal(decisionJson.ok, true);
    if (round === 1) {
      assert.equal(decisionJson.data.status, "rework_required");
      assert.equal(decisionJson.data.escalationRequired, false);
      assert.equal(decisionJson.data.nextStage, "stage_c_rework");
    } else {
      assert.equal(decisionJson.data.status, "escalated_manual");
      assert.equal(decisionJson.data.escalationRequired, true);
      assert.equal(decisionJson.data.nextStage, "manual_intervention_required");
    }
  }
});

test("campaign distribution publish blocks when QA is not approved", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-dist-block-${Date.now()}`,
        brief: {
          campaignName: "Stage E Blocked",
          campaignObjective: "Block publish without QA approve",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/stage-e-blocked" },
          deadlines: "2026-05-01",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);

  const publishResponse = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(validateJson.data.id)}/distribution/publish`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    },
  );
  assert.equal(publishResponse.status, 409);
  const publishJson = await asJson<{ ok: boolean; error: string }>(publishResponse);
  assert.equal(publishJson.ok, false);
  assert.equal(publishJson.error, "qa_not_ready");
});

test("campaign distribution publish succeeds after QA approval and marks brief completed", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-dist-ok-${Date.now()}`,
        brief: {
          campaignName: "Stage E Publish",
          campaignObjective: "Publish approved assets",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster", "facebook_1200x628"],
          brandAssets: { cantoRef: "canto://arc/stage-e" },
          deadlines: "2026-05-01",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);
  const briefId = validateJson.data.id;

  const approveSignal = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/signals/evaluate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ signals: [{ type: "label", key: "status", value: "approved" }] }),
    },
  );
  assert.equal(approveSignal.status, 200);

  const dispatch = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/production/dispatch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        payload: {
          masterAsset: "canto://arc/stage-e/master.indd",
          targets: [
            { formatKey: "a4_poster", outputExt: "pdf" },
            { formatKey: "facebook_1200x628", outputExt: "jpg" },
          ],
        },
      }),
    },
  );
  assert.equal(dispatch.status, 202);
  const dispatchJson = await asJson<{ data: { jobId: string } }>(dispatch);

  const execute = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/production/jobs/${encodeURIComponent(dispatchJson.data.jobId)}/execute`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(execute.status, 200);

  const createReview = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/qa/review/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ productionJobId: dispatchJson.data.jobId }),
  });
  assert.equal(createReview.status, 201);

  const approveQa = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/qa/review/decision`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ decision: "approve", notes: "Approved for publish." }),
  });
  assert.equal(approveQa.status, 200);

  const publish = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/distribution/publish`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(publish.status, 201);
  const publishJson = await asJson<{
    ok: boolean;
    data: { distributionId: string; status: string; provider: string; assetCount: number; folderPath: string };
  }>(publish);
  assert.equal(publishJson.ok, true);
  assert.equal(publishJson.data.status, "published");
  assert.equal(publishJson.data.provider, "canto");
  assert.equal(publishJson.data.assetCount >= 2, true);
  assert.match(publishJson.data.folderPath, /campaign_brief_/i);

  const distribution = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/distribution`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(distribution.status, 200);
  const distributionJson = await asJson<{
    ok: boolean;
    data: { status: string; assets: Array<{ storageRef: string }>; trelloNotification: { status: string } };
  }>(distribution);
  assert.equal(distributionJson.ok, true);
  assert.equal(distributionJson.data.status, "published");
  assert.equal(distributionJson.data.assets.length >= 2, true);
  assert.ok(distributionJson.data.assets.every((asset) => /^canto:\/\//.test(asset.storageRef)));
  assert.equal(distributionJson.data.trelloNotification.status, "campaign_complete");

  const brief = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(brief.status, 200);
  const briefJson = await asJson<{ ok: boolean; data: { status: string } }>(brief);
  assert.equal(briefJson.ok, true);
  assert.equal(briefJson.data.status, "completed");
});

test("campaign monitoring endpoints deny operator without campaign:list permission", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const summary = await fetch(`${baseUrl}/plugin/campaign-pipelines/dashboard/summary`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(summary.status, 403);

  const health = await fetch(`${baseUrl}/plugin/campaign-pipelines/health`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(health.status, 403);
});

test("campaign monitoring endpoints return summary and health shape for admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const summary = await fetch(`${baseUrl}/plugin/campaign-pipelines/dashboard/summary`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(summary.status, 200);
  const summaryJson = await asJson<{
    ok: boolean;
    data: {
      totalCampaigns: number;
      completedCampaigns: number;
      failedCampaigns: number;
      campaignsByStatus: Array<{ status: string; total: number }>;
      productionJobs: { total: number; succeeded: number; failed: number };
      qa: { totalReviews: number; escalated: number };
      distributions: { published: number };
    };
  }>(summary);
  assert.equal(summaryJson.ok, true);
  assert.equal(typeof summaryJson.data.totalCampaigns, "number");
  assert.equal(Array.isArray(summaryJson.data.campaignsByStatus), true);
  assert.equal(typeof summaryJson.data.productionJobs.total, "number");
  assert.equal(typeof summaryJson.data.qa.totalReviews, "number");
  assert.equal(typeof summaryJson.data.distributions.published, "number");

  const health = await fetch(`${baseUrl}/plugin/campaign-pipelines/health`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(health.status, 200);
  const healthJson = await asJson<{
    ok: boolean;
    data: {
      checkedAt: string;
      connectors: Array<{ provider: string; status: string; ready: boolean }>;
      queue: { ready: boolean };
      productionExecutor: { mode: string; ready: boolean };
      rag: { ready: boolean; status: string };
    };
  }>(health);
  assert.equal(healthJson.ok, true);
  assert.equal(typeof healthJson.data.checkedAt, "string");
  assert.equal(Array.isArray(healthJson.data.connectors), true);
  assert.equal(healthJson.data.connectors.length >= 3, true);
  assert.equal(typeof healthJson.data.queue.ready, "boolean");
  assert.equal(healthJson.data.productionExecutor.mode, "desktop_bridge");
});

test("campaign trello updates are queued per stage and sync transitions pending to sent", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const validateResponse = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      profileId: "arc_default",
      payload: {
        sourceType: "trello",
        sourceRef: `trello-card-sync-${Date.now()}`,
        brief: {
          campaignName: "Trello Sync Campaign",
          campaignObjective: "Validate trello update queue",
          dates: "single",
          targetAudience: "Audience",
          locations: ["London"],
          keyMessaging: "Message",
          ctas: ["CTA"],
          assetTier: "silver",
          requiredFormats: ["a4_poster"],
          brandAssets: { cantoRef: "canto://arc/trello-sync" },
          deadlines: "2026-05-10",
        },
      },
    }),
  });
  assert.equal(validateResponse.status, 201);
  const validateJson = await asJson<{ data: { id: string } }>(validateResponse);
  const briefId = validateJson.data.id;

  const approveSignal = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/signals/evaluate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ signals: [{ type: "label", key: "status", value: "approved" }] }),
    },
  );
  assert.equal(approveSignal.status, 200);

  const dispatch = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/production/dispatch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        payload: {
          masterAsset: "canto://arc/trello-sync/master.indd",
          targets: [{ formatKey: "a4_poster", outputExt: "pdf" }],
        },
      }),
    },
  );
  assert.equal(dispatch.status, 202);
  const dispatchJson = await asJson<{ data: { jobId: string } }>(dispatch);

  const execute = await fetch(
    `${baseUrl}/plugin/campaign-pipelines/production/jobs/${encodeURIComponent(dispatchJson.data.jobId)}/execute`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(execute.status, 200);

  const createReview = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/qa/review/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ productionJobId: dispatchJson.data.jobId }),
  });
  assert.equal(createReview.status, 201);

  const approveQa = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/qa/review/decision`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ decision: "approve", notes: "Approved for sync test." }),
  });
  assert.equal(approveQa.status, 200);

  const publish = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/distribution/publish`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(publish.status, 201);

  const beforeSync = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/trello/updates`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(beforeSync.status, 200);
  const beforeSyncJson = await asJson<{
    ok: boolean;
    data: Array<{ stage: string; status: string }>;
  }>(beforeSync);
  assert.equal(beforeSyncJson.ok, true);
  const stages = new Set(beforeSyncJson.data.map((row) => row.stage));
  assert.ok(stages.has("stage_a_validation"));
  assert.ok(stages.has("stage_b_gate"));
  assert.ok(stages.has("stage_d_qa"));
  assert.ok(stages.has("stage_e_distribution"));
  assert.ok(beforeSyncJson.data.some((row) => row.status === "pending"));

  const sync = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/trello/sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(sync.status, 200);
  const syncJson = await asJson<{ ok: boolean; data: { syncedCount: number } }>(sync);
  assert.equal(syncJson.ok, true);
  assert.equal(syncJson.data.syncedCount >= 4, true);

  const afterSync = await fetch(`${baseUrl}/plugin/campaign-pipelines/briefs/${encodeURIComponent(briefId)}/trello/updates`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(afterSync.status, 200);
  const afterSyncJson = await asJson<{
    ok: boolean;
    data: Array<{ status: string; sentAt: string | null }>;
  }>(afterSync);
  assert.equal(afterSyncJson.ok, true);
  assert.ok(afterSyncJson.data.every((row) => row.status === "sent"));
  assert.ok(afterSyncJson.data.every((row) => typeof row.sentAt === "string" && row.sentAt.length > 0));
});

test("ai workflows settings can be read and updated by admin", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const getBefore = await fetch(`${baseUrl}/plugin/ai-workflows/settings`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(getBefore.status, 200);
  const beforeJson = await asJson<{
    ok: boolean;
    data: {
      enabled: boolean;
      analysisMode: string;
      llmProvider: string;
      llmModel: string;
      maxTokens: number;
    };
  }>(getBefore);
  assert.equal(beforeJson.ok, true);
  assert.equal(typeof beforeJson.data.enabled, "boolean");
  assert.equal(typeof beforeJson.data.llmModel, "string");

  const update = await fetch(`${baseUrl}/plugin/ai-workflows/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      enabled: true,
      analysisMode: "llm_assisted",
      llmProvider: "openai",
      llmModel: "gpt-4.1-mini",
      llmApiKeyRef: "secret://ai/openai_key",
      temperature: 0.2,
      topP: 0.9,
      maxTokens: 1500,
    }),
  });
  assert.equal(update.status, 200);
  const updateJson = await asJson<{
    ok: boolean;
    data: { analysisMode: string; llmProvider: string; llmApiKeyRef: string | null; maxTokens: number };
  }>(update);
  assert.equal(updateJson.ok, true);
  assert.equal(updateJson.data.analysisMode, "llm_assisted");
  assert.equal(updateJson.data.llmProvider, "openai");
  assert.equal(updateJson.data.llmApiKeyRef, "secret://ai/openai_key");
  assert.equal(updateJson.data.maxTokens, 1500);
});

test("ai brief analysis validates missing fields and trello trigger stores analysis in run input", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const analyze = await fetch(`${baseUrl}/plugin/ai-workflows/briefs/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      brief: {
        campaignName: "ARC Event Launch",
        assetTier: "silver",
      },
    }),
  });
  assert.equal(analyze.status, 200);
  const analyzeJson = await asJson<{
    ok: boolean;
    data: {
      nextStage: string;
      completenessScore: number;
      missingFields: string[];
      recommendedMode: string;
    };
  }>(analyze);
  assert.equal(analyzeJson.ok, true);
  assert.equal(analyzeJson.data.nextStage, "stage_a_rework");
  assert.equal(analyzeJson.data.recommendedMode, "automated");
  assert.ok(analyzeJson.data.completenessScore < 100);
  assert.ok(analyzeJson.data.missingFields.includes("campaignObjective"));

  const trigger = await fetch(`${baseUrl}/plugin/ai-workflows/triggers/trello`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      boardId: "arc-board",
      cardId: `card-${Date.now()}`,
      instruction: "validate brief",
      analyzeBrief: true,
      brief: {
        campaignName: "ARC Complete Brief",
        campaignObjective: "Drive applications",
        dates: "2026-05-10",
        targetAudience: "Students",
        locations: ["Leeds"],
        keyMessaging: "Apply now",
        ctas: ["Apply"],
        assetTier: "silver",
        requiredFormats: ["a4_poster"],
        deadlines: "2026-05-01",
      },
    }),
  });
  assert.equal(trigger.status, 201);
  const triggerJson = await asJson<{
    ok: boolean;
    data: { id: string };
    analysis: { nextStage: string; missingFields: string[]; completenessScore: number };
  }>(trigger);
  assert.equal(triggerJson.ok, true);
  assert.equal(triggerJson.analysis.nextStage, "stage_b_ready");
  assert.equal(triggerJson.analysis.missingFields.length, 0);
  assert.equal(triggerJson.analysis.completenessScore, 100);

  const detail = await fetch(`${baseUrl}/plugin/ai-workflows/runs/${encodeURIComponent(triggerJson.data.id)}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(detail.status, 200);
  const detailJson = await asJson<{
    data: { run: { inputJson: string } };
  }>(detail);
  const input = JSON.parse(detailJson.data.run.inputJson) as { briefAnalysis?: { nextStage: string } };
  assert.equal(input.briefAnalysis?.nextStage, "stage_b_ready");
});

test("ai workflows dispatch emits standardized guardrail and dispatch step sequence", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");

  const trigger = await fetch(`${baseUrl}/plugin/ai-workflows/triggers/trello`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      boardId: "arc-board",
      cardId: `card-sequence-${Date.now()}`,
      instruction: "dispatch-ready workflow",
      analyzeBrief: false,
      brief: {
        campaignName: "ARC Dispatch Sequence",
        campaignObjective: "Validate event ordering",
        dates: "2026-05-10",
        targetAudience: "Operators",
        locations: ["Leeds"],
        keyMessaging: "Sequence test",
        ctas: ["Run"],
        assetTier: "silver",
        requiredFormats: ["a4_poster"],
        deadlines: "2026-05-01",
      },
    }),
  });
  assert.equal(trigger.status, 201);
  const triggerJson = await asJson<{ ok: boolean; data: { id: string } }>(trigger);
  assert.equal(triggerJson.ok, true);

  const runId = triggerJson.data.id;
  const dispatch = await fetch(`${baseUrl}/plugin/ai-workflows/runs/${encodeURIComponent(runId)}/dispatch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      targetSystem: "canto",
      endpoint: "/assets",
      maxAttempts: 1,
      decision: {
        action: "sync_asset",
        destination: "canto",
        confidence: 0.92,
        rationale: "deterministic safe dispatch",
        requiresHumanApproval: false,
      },
      payload: {
        production: false,
        destructive: false,
      },
    }),
  });
  assert.equal(dispatch.status, 201);

  const eventsResponse = await fetch(`${baseUrl}/plugin/ai-workflows/runs/${encodeURIComponent(runId)}/events?limit=100`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(eventsResponse.status, 200);
  const eventsJson = await asJson<{
    ok: boolean;
    data: Array<{ eventType: string; stepId: string | null; createdAt: string }>;
  }>(eventsResponse);
  assert.equal(eventsJson.ok, true);

  const chronological = [...eventsJson.data].reverse();
  const indexBy = (eventType: string, stepId?: string): number =>
    chronological.findIndex((event) => event.eventType === eventType && (stepId ? event.stepId === stepId : true));

  const triggerReceivedIndex = indexBy("trigger.received");
  const triggerNormalizedIndex = indexBy("trigger.normalized");
  const profileResolvedIndex = indexBy("profile.resolved");
  const guardrailsStartedIndex = indexBy("workflow.step.started", "dispatch_guardrails");
  const policyEvaluatedIndex = indexBy("policy.evaluated", "dispatch_guardrails");
  const guardrailsCompletedIndex = indexBy("workflow.step.completed", "dispatch_guardrails");
  const dispatchStartedIndex = indexBy("workflow.step.started", "dispatch");
  const actionDispatchedIndex = indexBy("workflow.action.dispatched", "dispatch");
  const dispatchCompletedIndex = indexBy("workflow.step.completed", "dispatch");

  assert.ok(triggerReceivedIndex >= 0);
  assert.ok(triggerNormalizedIndex > triggerReceivedIndex);
  assert.ok(profileResolvedIndex > triggerNormalizedIndex);
  assert.ok(guardrailsStartedIndex > profileResolvedIndex);
  assert.ok(policyEvaluatedIndex > guardrailsStartedIndex);
  assert.ok(guardrailsCompletedIndex > policyEvaluatedIndex);
  assert.ok(dispatchStartedIndex > guardrailsCompletedIndex);
  assert.ok(actionDispatchedIndex > dispatchStartedIndex);
  assert.ok(dispatchCompletedIndex > actionDispatchedIndex);
});

test("capabilities registry denies unauthenticated request", async () => {
  const response = await fetch(`${baseUrl}/plugin/capabilities`);
  assert.equal(response.status, 401);
});

test("capabilities registry lists workflow-capable plugin descriptors for operator and supports detail route", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const list = await fetch(`${baseUrl}/plugin/capabilities`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(list.status, 200);
  const listJson = await asJson<{
    ok: boolean;
    data: Array<{
      pluginId: string;
      triggers: Array<{ key: string }>;
      actions: Array<{ key: string }>;
      healthChecks: Array<{ key: string }>;
      settingsSchema: { schema: string; version: string };
    }>;
  }>(list);
  assert.equal(listJson.ok, true);
  assert.equal(listJson.data.length >= 6, true);
  assert.ok(listJson.data.some((item) => item.pluginId === "ai-workflows"));
  const aiDescriptor = listJson.data.find((item) => item.pluginId === "ai-workflows");
  assert.ok(aiDescriptor);
  assert.ok((aiDescriptor?.triggers.length ?? 0) > 0);
  assert.ok((aiDescriptor?.actions.length ?? 0) > 0);
  assert.equal(typeof aiDescriptor?.settingsSchema.schema, "string");

  const detail = await fetch(`${baseUrl}/plugin/capabilities/ai-workflows`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(detail.status, 200);
  const detailJson = await asJson<{
    ok: boolean;
    data: { pluginId: string; version: string };
  }>(detail);
  assert.equal(detailJson.ok, true);
  assert.equal(detailJson.data.pluginId, "ai-workflows");
  assert.equal(detailJson.data.version, "1.0.0");

  const missing = await fetch(`${baseUrl}/plugin/capabilities/does-not-exist`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(missing.status, 404);
});

test("database explorer rows endpoint supports server-side filter and emits connector lifecycle audits", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const dbFilePath = path.join(tempDir, `database-explorer-${Date.now()}.sqlite`);
  const sourceDb = new DatabaseSync(dbFilePath);
  sourceDb.exec(`
    CREATE TABLE contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );
  `);
  sourceDb.close();

  const createConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: "SQLite Contacts",
      engine: "sqlite",
      path: dbFilePath,
    }),
  });
  assert.equal(createConnector.status, 201);
  const createJson = await asJson<{ ok: boolean; data: { id: string } }>(createConnector);
  assert.equal(createJson.ok, true);
  const connectorId = createJson.data.id;

  const connectorTest = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(connectorTest.status, 200);

  const updateConnector = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ name: "SQLite Contacts Updated" }),
    },
  );
  assert.equal(updateConnector.status, 200);

  for (const row of [
    { name: "Alice", email: "alice@company.local" },
    { name: "Bob", email: "bob@company.local" },
    { name: "Charlie", email: "charlie@company.local" },
  ]) {
    const createRow = await fetch(
      `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows?schema=main`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ values: row }),
      },
    );
    assert.equal(createRow.status, 201);
  }

  const filteredRows = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows?schema=main&limit=20&offset=0&sortBy=id&sortDir=asc&filter=alice`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(filteredRows.status, 200);
  const filteredJson = await asJson<{
    data: { rows: Array<{ name: string; email: string }>; total: number };
  }>(filteredRows);
  assert.equal(filteredJson.data.total, 1);
  assert.equal(filteredJson.data.rows.length, 1);
  assert.equal(filteredJson.data.rows[0]?.name, "Alice");

  const deleteConnector = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(deleteConnector.status, 200);

  const auditRows = withSqlite((db) =>
    db
      .prepare(
        `
          SELECT action, payload
          FROM activity_audit_logs
          WHERE action IN (
            'db.connector.created',
            'db.connector.updated',
            'db.connector.tested',
            'db.connector.deleted'
          )
          ORDER BY timestamp DESC
        `,
      )
      .all() as Array<{ action: string; payload: string }>,
  );

  const connectorActions = auditRows
    .map((row) => {
      try {
        return {
          action: row.action,
          payload: JSON.parse(row.payload) as Record<string, unknown>,
        };
      } catch {
        return null;
      }
    })
    .filter((row): row is { action: string; payload: Record<string, unknown> } => row !== null)
    .filter((row) => String(row.payload.connectorId ?? "") === connectorId)
    .map((row) => row.action);

  assert.ok(connectorActions.includes("db.connector.created"));
  assert.ok(connectorActions.includes("db.connector.updated"));
  assert.ok(connectorActions.includes("db.connector.tested"));
  assert.ok(connectorActions.includes("db.connector.deleted"));
});

test("database explorer row mutations are rate limited per actor+connector", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const dbFilePath = path.join(tempDir, `database-explorer-rate-limit-${Date.now()}.sqlite`);
  const sourceDb = new DatabaseSync(dbFilePath);
  sourceDb.exec(`
    CREATE TABLE events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      value TEXT NOT NULL
    );
  `);
  sourceDb.close();

  const createConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: "SQLite Rate Limit",
      engine: "sqlite",
      path: dbFilePath,
    }),
  });
  assert.equal(createConnector.status, 201);
  const createJson = await asJson<{ data: { id: string } }>(createConnector);
  const connectorId = createJson.data.id;

  let rateLimited = false;
  for (let index = 0; index < 50; index += 1) {
    const createRow = await fetch(
      `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/events/rows?schema=main`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ values: { value: `event-${index}` } }),
      },
    );
    if (createRow.status === 429) {
      rateLimited = true;
      break;
    }
    assert.equal(createRow.status, 201);
  }
  assert.equal(rateLimited, true);
});

test("database explorer sqlite connector supports CRUD lifecycle", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const dbFilePath = path.join(tempDir, `database-explorer-sqlite-crud-${Date.now()}.sqlite`);
  const sourceDb = new DatabaseSync(dbFilePath);
  sourceDb.exec(`
    CREATE TABLE contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );
  `);
  sourceDb.close();

  const createConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: "SQLite CRUD",
      engine: "sqlite",
      path: dbFilePath,
    }),
  });
  assert.equal(createConnector.status, 201);
  const connectorJson = await asJson<{ data: { id: string } }>(createConnector);
  const connectorId = connectorJson.data.id;

  const testConnector = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(testConnector.status, 200);

  const createRow = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows?schema=main`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ values: { name: "Alice", email: "alice@local" } }),
    },
  );
  assert.equal(createRow.status, 201);

  const listRows = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows?schema=main&limit=10&offset=0`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(listRows.status, 200);
  const listJson = await asJson<{ data: { rows: Array<{ id: number; name: string }> } }>(listRows);
  const rowId = listJson.data.rows[0]?.id ?? 0;
  assert.equal(listJson.data.rows[0]?.name, "Alice");

  const updateRow = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows/${encodeURIComponent(String(rowId))}?schema=main`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ values: { name: "Alice Updated" } }),
    },
  );
  assert.equal(updateRow.status, 200);

  const deleteRow = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows/${encodeURIComponent(String(rowId))}?schema=main`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(deleteRow.status, 200);

  const deleteConnector = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(deleteConnector.status, 200);
});

test("database explorer responses keep stable contract shape", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const dbFilePath = path.join(tempDir, `database-explorer-contract-${Date.now()}.sqlite`);
  const sourceDb = new DatabaseSync(dbFilePath);
  sourceDb.exec(`
    CREATE TABLE contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );
  `);
  sourceDb.close();

  const createConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: "SQLite Contract",
      engine: "sqlite",
      path: dbFilePath,
    }),
  });
  assert.equal(createConnector.status, 201);
  const connectorJson = await asJson<{ data: { id: string } }>(createConnector);
  const connectorId = connectorJson.data.id;

  const schemas = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/schemas`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(schemas.status, 200);
  const schemasJson = await asJson<{ data: string[] }>(schemas);
  assert.equal(Array.isArray(schemasJson.data), true);

  const tables = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables?schema=main`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(tables.status, 200);
  const tablesJson = await asJson<{ data: { schema: string; tables: string[] } }>(tables);
  assert.equal(typeof tablesJson.data.schema, "string");
  assert.equal(Array.isArray(tablesJson.data.tables), true);

  const columns = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/columns?schema=main`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(columns.status, 200);
  const columnsJson = await asJson<{ data: { schema: string; table: string; columns: Array<{ name: string; type: string }> } }>(columns);
  assert.equal(columnsJson.data.table, "contacts");
  assert.equal(Array.isArray(columnsJson.data.columns), true);
  assert.equal(typeof columnsJson.data.columns[0]?.name, "string");
  assert.equal(typeof columnsJson.data.columns[0]?.type, "string");

  const rows = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows?schema=main&limit=10&offset=0`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(rows.status, 200);
  const rowsJson = await asJson<{ data: { schema: string; table: string; rows: Array<Record<string, unknown>>; total: number; limit: number; offset: number } }>(rows);
  assert.equal(rowsJson.data.table, "contacts");
  assert.equal(Array.isArray(rowsJson.data.rows), true);
  assert.equal(typeof rowsJson.data.total, "number");
  assert.equal(typeof rowsJson.data.limit, "number");
  assert.equal(typeof rowsJson.data.offset, "number");

  const invalidColumns = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/invalid-table/columns?schema=main`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(invalidColumns.status, 400);
  const invalidColumnsJson = await asJson<{ ok: boolean; errorInfo?: { code?: string } }>(invalidColumns);
  assert.equal(invalidColumnsJson.ok, false);
  assert.equal(invalidColumnsJson.errorInfo?.code, "db_columns_invalid");
});

test(
  "database explorer mysql connector supports CRUD lifecycle",
  {
    skip: !process.env.E2E_MYSQL_HOST ||
      !process.env.E2E_MYSQL_USER ||
      !process.env.E2E_MYSQL_DB ||
      !isSafeIdentifier(process.env.E2E_MYSQL_DB),
  },
  async () => {
    const adminToken = await loginDirect("admin@test.local", "test-pass-123");
    const tableName = `dbex_contacts_${Date.now()}`;
    const mysqlConfig = {
      host: process.env.E2E_MYSQL_HOST ?? "",
      port: Number(process.env.E2E_MYSQL_PORT ?? 3306),
      user: process.env.E2E_MYSQL_USER ?? "",
      password: process.env.E2E_MYSQL_PASSWORD ?? "",
      database: process.env.E2E_MYSQL_DB ?? "",
      ssl: process.env.E2E_MYSQL_SSL === "require" ? {} : undefined,
    };

    const connection = await mysql.createConnection(mysqlConfig);
    try {
      await connection.query(
        `CREATE TABLE ${tableName} (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL)`,
      );

      const createConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          name: "MySQL CRUD",
          engine: "mysql",
          host: mysqlConfig.host,
          port: mysqlConfig.port,
          databaseName: mysqlConfig.database,
          username: mysqlConfig.user,
          password: mysqlConfig.password,
          sslMode: process.env.E2E_MYSQL_SSL === "require" ? "require" : "disable",
        }),
      });
      assert.equal(createConnector.status, 201);
      const connectorJson = await asJson<{ data: { id: string } }>(createConnector);
      const connectorId = connectorJson.data.id;

      const testConnector = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      assert.equal(testConnector.status, 200);

      const listTables = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables?schema=${encodeURIComponent(mysqlConfig.database)}`,
        { headers: { Authorization: `Bearer ${adminToken}` } },
      );
      assert.equal(listTables.status, 200);

      const createRow = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows?schema=${encodeURIComponent(mysqlConfig.database)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ values: { name: "Alice", email: "alice@local" } }),
        },
      );
      assert.equal(createRow.status, 201);

      const listRows = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows?schema=${encodeURIComponent(mysqlConfig.database)}&limit=10&offset=0`,
        { headers: { Authorization: `Bearer ${adminToken}` } },
      );
      assert.equal(listRows.status, 200);
      const listJson = await asJson<{ data: { rows: Array<{ id: number; name: string }> } }>(listRows);
      const rowId = listJson.data.rows[0]?.id ?? 0;
      assert.equal(listJson.data.rows[0]?.name, "Alice");

      const updateRow = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows/${encodeURIComponent(String(rowId))}?schema=${encodeURIComponent(mysqlConfig.database)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ values: { name: "Alice Updated" } }),
        },
      );
      assert.equal(updateRow.status, 200);

      const deleteRow = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows/${encodeURIComponent(String(rowId))}?schema=${encodeURIComponent(mysqlConfig.database)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      assert.equal(deleteRow.status, 200);

      const deleteConnector = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      assert.equal(deleteConnector.status, 200);
    } finally {
      try {
        await connection.query(`DROP TABLE IF EXISTS ${tableName}`);
      } finally {
        await connection.end();
      }
    }
  },
);

test(
  "database explorer postgres connector supports CRUD lifecycle",
  {
    skip: !process.env.E2E_PG_HOST ||
      !process.env.E2E_PG_USER ||
      !process.env.E2E_PG_DB,
  },
  async () => {
    const adminToken = await loginDirect("admin@test.local", "test-pass-123");
    const tableName = `dbex_contacts_${Date.now()}`;
    const pgClient = new PgClient({
      host: process.env.E2E_PG_HOST ?? "",
      port: Number(process.env.E2E_PG_PORT ?? 5432),
      user: process.env.E2E_PG_USER ?? "",
      password: process.env.E2E_PG_PASSWORD ?? "",
      database: process.env.E2E_PG_DB ?? "",
      ssl: process.env.E2E_PG_SSL === "require" ? { rejectUnauthorized: false } : undefined,
    });

    await pgClient.connect();
    try {
      await pgClient.query(
        `CREATE TABLE ${tableName} (id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL)`,
      );

      const createConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          name: "Postgres CRUD",
          engine: "postgres",
          host: process.env.E2E_PG_HOST ?? "",
          port: Number(process.env.E2E_PG_PORT ?? 5432),
          databaseName: process.env.E2E_PG_DB ?? "",
          username: process.env.E2E_PG_USER ?? "",
          password: process.env.E2E_PG_PASSWORD ?? "",
          sslMode: process.env.E2E_PG_SSL === "require" ? "require" : "disable",
        }),
      });
      assert.equal(createConnector.status, 201);
      const connectorJson = await asJson<{ data: { id: string } }>(createConnector);
      const connectorId = connectorJson.data.id;

      const testConnector = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      assert.equal(testConnector.status, 200);

      const createRow = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows?schema=public`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ values: { name: "Alice", email: "alice@local" } }),
        },
      );
      assert.equal(createRow.status, 201);

      const listRows = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows?schema=public&limit=10&offset=0`,
        { headers: { Authorization: `Bearer ${adminToken}` } },
      );
      assert.equal(listRows.status, 200);
      const listJson = await asJson<{ data: { rows: Array<{ id: number; name: string }> } }>(listRows);
      const rowId = listJson.data.rows[0]?.id ?? 0;
      assert.equal(listJson.data.rows[0]?.name, "Alice");

      const updateRow = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows/${encodeURIComponent(String(rowId))}?schema=public`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ values: { name: "Alice Updated" } }),
        },
      );
      assert.equal(updateRow.status, 200);

      const deleteRow = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(tableName)}/rows/${encodeURIComponent(String(rowId))}?schema=public`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      assert.equal(deleteRow.status, 200);

      const deleteConnector = await fetch(
        `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      assert.equal(deleteConnector.status, 200);
    } finally {
      try {
        await pgClient.query(`DROP TABLE IF EXISTS ${tableName}`);
      } finally {
        await pgClient.end();
      }
    }
  },
);

test(
  "database explorer error codes are consistent across mysql and postgres",
  {
    skip: !process.env.E2E_MYSQL_HOST ||
      !process.env.E2E_MYSQL_USER ||
      !process.env.E2E_MYSQL_DB ||
      !isSafeIdentifier(process.env.E2E_MYSQL_DB) ||
      !process.env.E2E_PG_HOST ||
      !process.env.E2E_PG_USER ||
      !process.env.E2E_PG_DB,
  },
  async () => {
    const adminToken = await loginDirect("admin@test.local", "test-pass-123");

    const mysqlConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: "MySQL Contract",
        engine: "mysql",
        host: process.env.E2E_MYSQL_HOST ?? "",
        port: Number(process.env.E2E_MYSQL_PORT ?? 3306),
        databaseName: process.env.E2E_MYSQL_DB ?? "",
        username: process.env.E2E_MYSQL_USER ?? "",
        password: process.env.E2E_MYSQL_PASSWORD ?? "",
        sslMode: process.env.E2E_MYSQL_SSL === "require" ? "require" : "disable",
      }),
    });
    assert.equal(mysqlConnector.status, 201);
    const mysqlJson = await asJson<{ data: { id: string } }>(mysqlConnector);

    const pgConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: "Postgres Contract",
        engine: "postgres",
        host: process.env.E2E_PG_HOST ?? "",
        port: Number(process.env.E2E_PG_PORT ?? 5432),
        databaseName: process.env.E2E_PG_DB ?? "",
        username: process.env.E2E_PG_USER ?? "",
        password: process.env.E2E_PG_PASSWORD ?? "",
        sslMode: process.env.E2E_PG_SSL === "require" ? "require" : "disable",
      }),
    });
    assert.equal(pgConnector.status, 201);
    const pgJson = await asJson<{ data: { id: string } }>(pgConnector);

    const mysqlInvalid = await fetch(
      `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(mysqlJson.data.id)}/tables/invalid-table/columns?schema=${encodeURIComponent(process.env.E2E_MYSQL_DB ?? "")}`,
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(mysqlInvalid.status, 400);
    const mysqlInvalidJson = await asJson<{ ok: boolean; errorInfo?: { code?: string } }>(mysqlInvalid);
    assert.equal(mysqlInvalidJson.ok, false);
    assert.equal(mysqlInvalidJson.errorInfo?.code, "db_columns_invalid");

    const pgInvalid = await fetch(
      `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(pgJson.data.id)}/tables/invalid-table/columns?schema=public`,
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(pgInvalid.status, 400);
    const pgInvalidJson = await asJson<{ ok: boolean; errorInfo?: { code?: string } }>(pgInvalid);
    assert.equal(pgInvalidJson.ok, false);
    assert.equal(pgInvalidJson.errorInfo?.code, "db_columns_invalid");
  },
);

test("admin user management endpoints support create, update, and delete", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = Date.now();
  const email = `user-${suffix}@test.local`;

  const createUser = await fetch(`${baseUrl}/admin/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      email,
      name: "Test User",
      role: "user",
      password: "temp-pass-123!",
    }),
  });
  assert.equal(createUser.status, 201);
  const createJson = await asJson<{ data: { id: string; email: string } }>(createUser);

  const listUsers = await fetch(
    `${baseUrl}/admin/users?limit=10&offset=0&search=${encodeURIComponent(email)}`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(listUsers.status, 200);
  const listJson = await asJson<{ data: Array<{ id: string; email: string }> }>(listUsers);
  assert.ok(listJson.data.some((user) => user.email === email));

  const updateUser = await fetch(`${baseUrl}/admin/users/${encodeURIComponent(createJson.data.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ name: "Updated User", password: "new-pass-123!" }),
  });
  assert.equal(updateUser.status, 200);

  const deleteUser = await fetch(`${baseUrl}/admin/users/${encodeURIComponent(createJson.data.id)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(deleteUser.status, 200);
});

test("admin password reset link flow resets direct user password", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const suffix = Date.now();
  const email = `reset-${suffix}@test.local`;

  const createUser = await fetch(`${baseUrl}/admin/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      email,
      name: "Reset User",
      role: "user",
      password: "temp-pass-123!",
    }),
  });
  assert.equal(createUser.status, 201);
  const createJson = await asJson<{ data: { id: string } }>(createUser);

  const linkResponse = await fetch(
    `${baseUrl}/admin/users/${encodeURIComponent(createJson.data.id)}/password-link`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(linkResponse.status, 200);
  const linkJson = await asJson<{ data: { url: string } }>(linkResponse);
  const token = new URL(linkJson.data.url).searchParams.get("token");
  assert.ok(token);

  const resetResponse = await fetch(`${baseUrl}/auth/password-reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password: "new-pass-456!" }),
  });
  assert.equal(resetResponse.status, 200);

  const loginToken = await loginDirect(email, "new-pass-456!");
  assert.ok(loginToken);
});

test("admin user management endpoints deny operator without users permissions", async () => {
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");

  const listDenied = await fetch(`${baseUrl}/admin/users`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(listDenied.status, 403);

  const createDenied = await fetch(`${baseUrl}/admin/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${operatorToken}` },
    body: JSON.stringify({
      email: "denied@test.local",
      name: "Denied User",
      role: "user",
      password: "denied-pass-123!",
    }),
  });
  assert.equal(createDenied.status, 403);

  const updateDenied = await fetch(`${baseUrl}/admin/users/user_denied`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${operatorToken}` },
    body: JSON.stringify({ name: "Denied" }),
  });
  assert.equal(updateDenied.status, 403);

  const deleteDenied = await fetch(`${baseUrl}/admin/users/user_denied`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(deleteDenied.status, 403);
});

test("database explorer endpoints enforce db permission gates for non-admin operator", async () => {
  const adminToken = await loginDirect("admin@test.local", "test-pass-123");
  const operatorToken = await loginDirect("operator@test.local", "operator-pass-123");
  const dbFilePath = path.join(tempDir, `database-explorer-authz-${Date.now()}.sqlite`);
  const sourceDb = new DatabaseSync(dbFilePath);
  sourceDb.exec(`
    CREATE TABLE contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );
  `);
  sourceDb.close();

  const createConnector = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: "SQLite Authz",
      engine: "sqlite",
      path: dbFilePath,
    }),
  });
  assert.equal(createConnector.status, 201);
  const createJson = await asJson<{ data: { id: string } }>(createConnector);
  const connectorId = createJson.data.id;

  const listDenied = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(listDenied.status, 403);

  const createDenied = await fetch(`${baseUrl}/plugin/database-explorer/connectors`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${operatorToken}` },
    body: JSON.stringify({ name: "Denied", engine: "sqlite", path: dbFilePath }),
  });
  assert.equal(createDenied.status, 403);

  const updateDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${operatorToken}` },
      body: JSON.stringify({ name: "Denied Update" }),
    },
  );
  assert.equal(updateDenied.status, 403);

  const deleteDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(deleteDenied.status, 403);

  const testDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(testDenied.status, 403);

  const schemasDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/schemas`,
    {
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(schemasDenied.status, 403);

  const tablesDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables?schema=main`,
    {
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(tablesDenied.status, 403);

  const columnsDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/columns?schema=main`,
    {
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(columnsDenied.status, 403);

  const rowsDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows?schema=main`,
    {
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(rowsDenied.status, 403);

  const createRowDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows?schema=main`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${operatorToken}` },
      body: JSON.stringify({ values: { name: "Denied", email: "denied@local" } }),
    },
  );
  assert.equal(createRowDenied.status, 403);

  const updateRowDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows/1?schema=main`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${operatorToken}` },
      body: JSON.stringify({ values: { name: "Denied" } }),
    },
  );
  assert.equal(updateRowDenied.status, 403);

  const deleteRowDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/contacts/rows/1?schema=main`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(deleteRowDenied.status, 403);

  const auditDenied = await fetch(
    `${baseUrl}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/audit-events`,
    {
      headers: { Authorization: `Bearer ${operatorToken}` },
    },
  );
  assert.equal(auditDenied.status, 403);
});
