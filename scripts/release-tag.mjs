#!/usr/bin/env node

import { spawnSync } from "node:child_process";

const tagName = process.argv[2] ?? "v1";
const message = process.argv[3] ?? `Template release ${tagName}`;

const run = (cmd, args, options = {}) => {
  const result = spawnSync(cmd, args, {
    stdio: "pipe",
    encoding: "utf8",
    env: process.env,
    ...options,
  });
  return result;
};

const inGitRepo = run("git", ["rev-parse", "--is-inside-work-tree"]);
if (inGitRepo.status !== 0 || !inGitRepo.stdout.trim().includes("true")) {
  // eslint-disable-next-line no-console
  console.error("Cannot create git tag: current directory is not a git repository.");
  process.exit(1);
}

const check = run("npm", ["run", "release:check"], { stdio: "inherit" });
if (check.status !== 0) {
  process.exit(check.status ?? 1);
}

const dirty = run("git", ["status", "--porcelain"]);
if (dirty.status !== 0) {
  // eslint-disable-next-line no-console
  console.error("Unable to verify git status.");
  process.exit(1);
}
if (dirty.stdout.trim().length > 0) {
  // eslint-disable-next-line no-console
  console.error("Working tree is not clean. Commit or stash changes before tagging.");
  process.exit(1);
}

const existingTag = run("git", ["tag", "--list", tagName]);
if (existingTag.status !== 0) {
  // eslint-disable-next-line no-console
  console.error("Unable to query existing tags.");
  process.exit(1);
}
if (existingTag.stdout.trim() === tagName) {
  // eslint-disable-next-line no-console
  console.error(`Tag '${tagName}' already exists.`);
  process.exit(1);
}

const createTag = run("git", ["tag", "-a", tagName, "-m", message], { stdio: "inherit" });
if (createTag.status !== 0) {
  process.exit(createTag.status ?? 1);
}

// eslint-disable-next-line no-console
console.log(`Created tag '${tagName}'.`);
// eslint-disable-next-line no-console
console.log(`Next: git push origin ${tagName}`);
