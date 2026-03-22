import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

let server: Server;
let baseUrl = "";
let tempDir = "";

before(async () => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), "enterprise-rate-limit-test-"));
  process.env.PORT = "0";
  process.env.ENABLE_DB_CONFIG = "false";
  process.env.SQLITE_PATH = path.join(tempDir, "test.sqlite");
  process.env.AUTH_PROVIDERS = "direct,oidc,saml";
  process.env.DIRECT_AUTH_EMAIL = "admin@rate-limit.local";
  process.env.DIRECT_AUTH_PASSWORD = "rate-limit-pass-123";
  process.env.DIRECT_AUTH_NAME = "Rate Limit Admin";
  process.env.DIRECT_AUTH_ROLE = "admin";
  process.env.RATE_LIMIT_ENABLED = "true";
  process.env.RATE_LIMIT_AUTH_WINDOW_MS = "60000";
  process.env.RATE_LIMIT_AUTH_MAX = "2";
  process.env.RATE_LIMIT_ADMIN_WINDOW_MS = "60000";
  process.env.RATE_LIMIT_ADMIN_MAX = "2";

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

test("auth login endpoint is rate-limited by source IP", async () => {
  const loginPayload = JSON.stringify({
    provider: "direct",
    email: "admin@rate-limit.local",
    password: "wrong-password",
  });

  const first = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "10.9.0.1",
    },
    body: loginPayload,
  });
  assert.equal(first.status, 401);

  const second = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "10.9.0.1",
    },
    body: loginPayload,
  });
  assert.equal(second.status, 401);

  const third = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "10.9.0.1",
    },
    body: loginPayload,
  });
  assert.equal(third.status, 429);
  assert.ok(third.headers.get("retry-after"));
});

test("admin config endpoints are rate-limited by source IP", async () => {
  const login = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "10.9.0.2",
    },
    body: JSON.stringify({
      provider: "direct",
      email: "admin@rate-limit.local",
      password: "rate-limit-pass-123",
    }),
  });
  assert.equal(login.status, 200);
  const loginJson = (await login.json()) as { token: string };

  const first = await fetch(`${baseUrl}/config/admin`, {
    headers: {
      Authorization: `Bearer ${loginJson.token}`,
      "x-forwarded-for": "10.9.0.2",
    },
  });
  assert.equal(first.status, 200);

  const second = await fetch(`${baseUrl}/config/admin`, {
    headers: {
      Authorization: `Bearer ${loginJson.token}`,
      "x-forwarded-for": "10.9.0.2",
    },
  });
  assert.equal(second.status, 200);

  const third = await fetch(`${baseUrl}/config/admin`, {
    headers: {
      Authorization: `Bearer ${loginJson.token}`,
      "x-forwarded-for": "10.9.0.2",
    },
  });
  assert.equal(third.status, 429);
  assert.ok(third.headers.get("retry-after"));
});
