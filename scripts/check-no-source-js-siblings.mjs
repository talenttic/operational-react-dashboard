#!/usr/bin/env node

import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const sourceDirs = [
  path.join(root, "apps/web/src"),
  path.join(root, "packages/shared/src"),
];

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(absolutePath, out);
      continue;
    }
    out.push(absolutePath);
  }
  return out;
};

const violations = [];

for (const sourceDir of sourceDirs) {
  if (!existsSync(sourceDir) || !statSync(sourceDir).isDirectory()) {
    continue;
  }

  const files = walk(sourceDir);
  for (const filePath of files) {
    if (!filePath.endsWith(".ts") && !filePath.endsWith(".tsx")) {
      continue;
    }

    const siblingJsPath = filePath.replace(/\.(ts|tsx)$/u, ".js");
    if (existsSync(siblingJsPath)) {
      violations.push({
        ts: path.relative(root, filePath),
        js: path.relative(root, siblingJsPath),
      });
    }
  }
}

if (violations.length > 0) {
  console.error("Found TS/TSX source files with sibling JS files in source directories:");
  for (const violation of violations) {
    console.error(`- ${violation.ts} <-> ${violation.js}`);
  }
  process.exit(1);
}

console.log("No TS/JS sibling drift detected in source directories.");
