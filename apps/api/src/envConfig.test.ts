import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadEnvConfig } from "./envConfig";

test("loadEnvConfig defaults to all auth providers enabled", () => {
  const env = {
    PORT: "3001",
  } as NodeJS.ProcessEnv;

  const config = loadEnvConfig("/repo", env);
  assert.equal(config.runtime.authProviders.direct.enabled, true);
  assert.equal(config.runtime.authProviders.oidc.enabled, true);
  assert.equal(config.runtime.authProviders.saml.enabled, true);
});

test("loadEnvConfig normalizes active/available config profiles", () => {
  const env = {
    CONFIG_PROFILE: "Dev",
    CONFIG_PROFILES: "prod, DEV ,prod",
  } as NodeJS.ProcessEnv;

  const config = loadEnvConfig("/repo", env);
  assert.equal(config.configProfiles.active, "dev");
  assert.deepEqual(config.configProfiles.available, ["prod", "dev"]);
});

test("loadEnvConfig reads cert from raw string or cert path", () => {
  const withRaw = loadEnvConfig("/repo", {
    SAML_IDP_CERT: "line1\\nline2",
  } as NodeJS.ProcessEnv);
  assert.equal(withRaw.samlRuntime.idpCert, "line1\nline2");

  const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "env-config-"));
  try {
    const certPath = path.join(tmpRoot, "idp.crt");
    writeFileSync(certPath, "CERT_FROM_FILE\n");
    const withPath = loadEnvConfig(tmpRoot, {
      SAML_IDP_CERT_PATH: "idp.crt",
    } as NodeJS.ProcessEnv);
    assert.equal(withPath.samlRuntime.idpCert, "CERT_FROM_FILE");
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});
