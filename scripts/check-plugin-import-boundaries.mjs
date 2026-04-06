#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiPluginsDir = path.join(root, "apps/api/src/custom/plugins");

if (!existsSync(apiPluginsDir) || !statSync(apiPluginsDir).isDirectory()) {
  console.log("Plugin directory not found; skipping plugin import boundary check.");
  process.exit(0);
}

const allowedEdges = new Set([
  // Temporary compatibility edge. Migrate this to an adapter/event bus path.
  "qaRunner.ts->webhooks.ts",
]);

const resolveImportTarget = (fromFile, importPath) => {
  const base = path.resolve(path.dirname(fromFile), importPath);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
    path.join(base, "index.js"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }

  return null;
};

const pluginFiles = readdirSync(apiPluginsDir)
  .filter((name) => name.endsWith(".ts"))
  .filter((name) => name !== "customPlugins.ts")
  .map((name) => path.join(apiPluginsDir, name));

const violations = [];

for (const pluginFile of pluginFiles) {
  const source = readFileSync(pluginFile, "utf8");
  const importMatches = source.matchAll(/from\s+"(\.{1,2}\/[^\"]+)"/g);

  for (const match of importMatches) {
    const importPath = match[1];
    const resolved = resolveImportTarget(pluginFile, importPath);
    if (!resolved) {
      continue;
    }

    if (path.dirname(resolved) !== apiPluginsDir) {
      continue;
    }

    if (resolved === pluginFile) {
      continue;
    }

    const edge = `${path.basename(pluginFile)}->${path.basename(resolved)}`;
    if (allowedEdges.has(edge)) {
      continue;
    }

    violations.push({
      from: path.relative(root, pluginFile),
      to: path.relative(root, resolved),
      importPath,
    });
  }
}

if (violations.length > 0) {
  console.error("Plugin boundary violations detected (direct plugin-to-plugin imports):");
  for (const violation of violations) {
    console.error(`- ${violation.from} imports ${violation.importPath} -> ${violation.to}`);
  }
  console.error("Use shared services/adapters or emitted events instead of direct plugin imports.");
  process.exit(1);
}

console.log("Plugin import boundary check passed.");
