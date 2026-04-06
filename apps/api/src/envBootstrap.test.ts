import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import {
  loadEnvFromKnownRoots,
  resolveEnvFileCandidates,
  resolveProjectRoot,
} from "./envBootstrap";

test("resolveProjectRoot prefers INIT_CWD and falls back to process cwd", () => {
  assert.equal(resolveProjectRoot({ INIT_CWD: "/repo" }), path.resolve("/repo"));
  assert.equal(resolveProjectRoot({}), process.cwd());
});

test("resolveEnvFileCandidates returns INIT_CWD and cwd candidates", () => {
  const candidates = resolveEnvFileCandidates(
    { INIT_CWD: "/repo" },
    "/workdir",
  );
  assert.deepEqual(candidates, [
    path.resolve("/repo", ".env"),
    path.resolve("/workdir", ".env"),
  ]);
});

test("loadEnvFromKnownRoots stops at first successful env file load", () => {
  const attempted: string[] = [];
  loadEnvFromKnownRoots({
    env: { INIT_CWD: "/repo" },
    cwd: "/workdir",
    loadEnvFile: (filePath) => {
      attempted.push(filePath);
      if (filePath.includes("/repo/")) {
        throw new Error("missing");
      }
    },
  });

  assert.deepEqual(attempted, [
    path.resolve("/repo", ".env"),
    path.resolve("/workdir", ".env"),
  ]);
});
