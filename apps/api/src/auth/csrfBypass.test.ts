import assert from "node:assert/strict";
import { test } from "node:test";
import { canBypassCsrf } from "./csrfBypass";

test("canBypassCsrf returns false when no bypass tokens configured", () => {
  const req = {
    header: () => "token_a",
  };
  assert.equal(canBypassCsrf(req, []), false);
});

test("canBypassCsrf returns false when header missing", () => {
  const req = {
    header: () => undefined,
  };
  assert.equal(canBypassCsrf(req, ["token_a"]), false);
});

test("canBypassCsrf matches presented token (string or header array)", () => {
  const reqString = {
    header: () => "token_a",
  };
  const reqArray = {
    header: () => ["token_b"],
  };

  assert.equal(canBypassCsrf(reqString, ["token_a", "token_b"]), true);
  assert.equal(canBypassCsrf(reqArray, ["token_a", "token_b"]), true);
  assert.equal(canBypassCsrf(reqString, ["token_c"]), false);
});
