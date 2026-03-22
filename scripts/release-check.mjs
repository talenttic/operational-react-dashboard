#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const errors = [];

const requiredFiles = [
  "CHANGELOG.md",
  "README.md",
  "docs/upgrade-notes.md",
  "docs/starter-packs.md",
  "docs/clone-configure-deploy.md",
];

for (const relativeFile of requiredFiles) {
  const filePath = path.join(rootDir, relativeFile);
  if (!existsSync(filePath)) {
    errors.push(`Missing required file: ${relativeFile}`);
  }
}

const readText = (relativeFile) => {
  const filePath = path.join(rootDir, relativeFile);
  if (!existsSync(filePath)) {
    return "";
  }
  return readFileSync(filePath, "utf8");
};

const changelog = readText("CHANGELOG.md");
if (!changelog.includes("## [Unreleased]")) {
  errors.push("CHANGELOG.md must contain an [Unreleased] section.");
}

const envExample = readText(".env.example");
if (!envExample.includes("TEMPLATE_MODE=true")) {
  errors.push(".env.example must set TEMPLATE_MODE=true for template baseline.");
}
if (!envExample.includes("VITE_TEMPLATE_MODE=true")) {
  errors.push(".env.example must set VITE_TEMPLATE_MODE=true for template baseline.");
}
if (!envExample.includes("AUTH_PROVIDERS=direct")) {
  errors.push(".env.example should default to AUTH_PROVIDERS=direct.");
}

if (errors.length > 0) {
  // eslint-disable-next-line no-console
  console.error("Release check failed:");
  for (const issue of errors) {
    // eslint-disable-next-line no-console
    console.error(`- ${issue}`);
  }
  process.exit(1);
}

// eslint-disable-next-line no-console
console.log("Release check passed.");
