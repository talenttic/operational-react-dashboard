import assert from "node:assert/strict";
import { test } from "node:test";
import { readProfilePatchOrDefault, resolveRequestedProfile } from "./configProfileAccess";

test("resolveRequestedProfile delegates to provided resolver", () => {
  const profile = resolveRequestedProfile(" staging ", (raw) => {
    return String(raw).trim().toLowerCase();
  });
  assert.equal(profile, "staging");
});

test("readProfilePatchOrDefault returns stored patch or empty object fallback", () => {
  const withPatch = readProfilePatchOrDefault(
    {
      readPatch: () => ({ dbConfigEnabled: true }),
    },
    "default",
  );
  assert.deepEqual(withPatch, { dbConfigEnabled: true });

  const withoutPatch = readProfilePatchOrDefault(
    {
      readPatch: () => null,
    },
    "default",
  );
  assert.deepEqual(withoutPatch, {});
});
