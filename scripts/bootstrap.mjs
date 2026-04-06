#!/usr/bin/env node

import { copyFileSync, existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const rootDir = process.cwd();
const args = new Set(process.argv.slice(2));
const skipInstall = args.has("--skip-install");
const skipMigrate = args.has("--skip-migrate");
const skipSeed = args.has("--skip-seed");
const forceInstall = args.has("--force-install");

const run = (cmd, cmdArgs) => {
  const result = spawnSync(cmd, cmdArgs, {
    cwd: rootDir,
    stdio: "inherit",
    env: process.env,
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

const envPath = path.join(rootDir, ".env");
const envExamplePath = path.join(rootDir, ".env.example");
if (!existsSync(envPath) && existsSync(envExamplePath)) {
  copyFileSync(envExamplePath, envPath);
  // eslint-disable-next-line no-console
  console.log("Created .env from .env.example");
}

const nodeModulesPath = path.join(rootDir, "node_modules");
const shouldInstall = forceInstall || (!skipInstall && !existsSync(nodeModulesPath));
if (shouldInstall) {
  run("npm", ["install"]);
}

if (!skipMigrate) {
  run("npm", ["run", "db:migrate"]);
}

if (!skipSeed) {
  run("npm", ["run", "seed"]);
}

// eslint-disable-next-line no-console
console.log("Bootstrap complete.");
// eslint-disable-next-line no-console
console.log("Next steps:");
// eslint-disable-next-line no-console
console.log("1. npm run dev:all");
