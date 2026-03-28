import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { DatabaseSync } from "node:sqlite";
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
