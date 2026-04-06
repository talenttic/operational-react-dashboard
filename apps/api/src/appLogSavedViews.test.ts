import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSavedViewFilters } from "./appLogSavedViews";

test("normalizeSavedViewFilters returns null for non-object filters", () => {
  assert.equal(normalizeSavedViewFilters(null), null);
  assert.equal(normalizeSavedViewFilters(["a"]), null);
  assert.equal(normalizeSavedViewFilters("bad"), null);
});

test("normalizeSavedViewFilters keeps only string values with non-empty keys", () => {
  assert.deepEqual(
    normalizeSavedViewFilters({
      level: "info",
      " ": "skip",
      retries: 3,
      actor: "admin@example.com",
    }),
    {
      level: "info",
      actor: "admin@example.com",
    },
  );
});
