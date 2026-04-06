import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequestedConfigProfileReader } from "./configProfile";

test("createRequestedConfigProfileReader falls back to default profile", () => {
  const readProfile = createRequestedConfigProfileReader("default");
  assert.equal(readProfile(undefined), "default");
  assert.equal(readProfile(""), "default");
  assert.equal(readProfile("   "), "default");
});

test("createRequestedConfigProfileReader normalizes requested profile", () => {
  const readProfile = createRequestedConfigProfileReader("default");
  assert.equal(readProfile("Prod_Profile"), "prod_profile");
  assert.equal(readProfile(["QA-Team"]), "qa-team");
  assert.equal(readProfile("___"), "default");
});
