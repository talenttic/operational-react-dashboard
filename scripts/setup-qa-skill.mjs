#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const sourceDir = path.join(repoRoot, "tools", "skills", "qa-implementation");

if (!existsSync(sourceDir)) {
  console.error(`qa-implementation skill not found at ${sourceDir}`);
  process.exit(1);
}

const codexHome = process.env.CODEX_HOME?.trim() || path.join(os.homedir(), ".codex");
const targetSkillsDir = path.join(codexHome, "skills");
const targetDir = path.join(targetSkillsDir, "qa-implementation");

mkdirSync(targetSkillsDir, { recursive: true });
cpSync(sourceDir, targetDir, { recursive: true, force: true });

console.log(`Installed qa-implementation skill to ${targetDir}`);
console.log("Restart your Codex session to ensure the new skill is discoverable.");
