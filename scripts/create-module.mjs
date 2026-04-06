#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();

const usage = () => {
  console.error(
    "Usage: npm run create:module -- <module-name> [--inactive] [--resource-name <value>] [--target custom|package]",
  );
  console.error("Example: npm run create:module -- billing-reports");
};

const toKebab = (value) =>
  value
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

const toPascal = (value) =>
  value
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

const toCamel = (value) => {
  const pascal = toPascal(value);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

const ensureFile = (filePath, content) => {
  if (existsSync(filePath)) {
    return false;
  }

  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
  return true;
};

const insertImport = (source, importLine) => {
  if (source.includes(importLine)) {
    return source;
  }

  const lines = source.split("\n");
  let insertAt = 0;

  while (insertAt < lines.length && lines[insertAt].startsWith("import ")) {
    insertAt += 1;
  }

  lines.splice(insertAt, 0, importLine);
  return lines.join("\n");
};

const appendArrayItem = (source, exportName, itemExpression, uniqueToken) => {
  const pattern = new RegExp(`export const ${exportName}:\\s*[^=]+\\s*=\\s*\\[(.*?)\\];`, "s");
  const match = source.match(pattern);

  if (!match) {
    throw new Error(`Could not find array export: ${exportName}`);
  }

  const fullMatch = match[0];
  const inner = match[1];

  if (inner.includes(uniqueToken)) {
    return source;
  }

  const withoutTrailing = inner.replace(/\s*$/, "");
  const hasItems = withoutTrailing.trim().length > 0;
  const withComma =
    hasItems && /,\s*$/.test(withoutTrailing)
      ? withoutTrailing
      : hasItems
        ? `${withoutTrailing},`
        : "";
  const nextInner = hasItems
    ? `${withComma}\n  ${itemExpression}\n`
    : `\n  ${itemExpression}\n`;

  return source.replace(fullMatch, fullMatch.replace(inner, nextInner));
};

const createWebPageTemplate = ({ pascalName, moduleLabel, kebabName }) =>
  `import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { getSession } from "../../auth/session";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

interface ${pascalName}HealthResponse {
  module: string;
  ok: boolean;
  timestamp: string;
}

export const ${pascalName}Page = () => {
  const [health, setHealth] = useState<${pascalName}HealthResponse | null>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const session = getSession();
    if (!session) {
      setError("No active session");
      return;
    }

    void fetch(\`\${API_URL}/plugin/${kebabName}/health\`, {
      headers: { Authorization: \`Bearer \${session.token}\` },
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(\`Failed to load module health (\${response.status})\`);
        }
        const json = (await response.json()) as ${pascalName}HealthResponse;
        setHealth(json);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load module health");
      });
  }, []);

  return (
    <div className="space-y-8">
      <SectionHeader
        title="${moduleLabel}"
        subtitle="Custom module scaffold generated in apps/web/src/custom and apps/api/src/custom."
      />

      <SurfaceCard className="p-6">
        <p className="text-sm text-ink-600 dark:text-slate-300">
          Module endpoint: <code>/plugin/${kebabName}/health</code>
        </p>
        {error ? <p className="mt-3 text-sm font-medium text-red-600">{error}</p> : null}
        {health ? (
          <div className="mt-3 text-sm text-ink-700 dark:text-slate-200">
            <p>Module: {health.module}</p>
            <p>Status: {health.ok ? "ok" : "down"}</p>
            <p>Timestamp: {health.timestamp}</p>
          </div>
        ) : null}
      </SurfaceCard>
    </div>
  );
};
`;

const createApiPluginTemplate = ({ kebabName, pascalName, apiPluginExportName }) =>
  `import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

const build${pascalName}Router = (context: ApiPluginContext) => {
  const router = Router();

  router.get("/health", context.requirePermission("workflows:list"), (_req, res) => {
    res.json({
      module: "${kebabName}",
      ok: true,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
};

export const ${apiPluginExportName}: ApiPluginDefinition = {
  id: "custom-${kebabName}",
  mountPath: "/plugin/${kebabName}",
  register: (app, context) => {
    app.use("/plugin/${kebabName}", build${pascalName}Router(context));
  },
};
`;

const createPackageJsonTemplate = ({ kebabName }) => `{
  "name": "@refine-dashboard/module-${kebabName}",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "api/index.ts",
  "exports": {
    "./api": "./api/index.ts",
    "./web": "./web/index.tsx"
  }
}
`;

const createModuleReadmeTemplate = ({ moduleLabel, kebabName, pascalName }) => `# ${moduleLabel} Module

Scaffolded package-style module for the Refine Enterprise Dashboard boilerplate.

## Structure

- \`api/index.ts\`: backend module entry
- \`web/index.tsx\`: frontend module entry
- \`web/pages/${pascalName}Page.tsx\`: starter module page

## Suggested Path

1. Implement API contract at \`/plugin/${kebabName}\`.
2. Implement module UI route at \`/${kebabName}\` or \`/plugins/${kebabName}\`.
3. Register module package in plugin/extension manifest.
`;

const createPackageApiEntryTemplate = ({ kebabName, moduleLabel }) => `export const moduleId = "custom-${kebabName}";
export const mountPath = "/plugin/${kebabName}";

export const registerApiModule = (app: { use: (...args: unknown[]) => unknown }) => {
  // TODO: replace with typed Express registration from host app context.
  app.use(mountPath, (_req: unknown, res: { json: (body: unknown) => void }) => {
    res.json({
      module: moduleId,
      name: "${moduleLabel}",
      ok: true,
      timestamp: new Date().toISOString(),
    });
  });
};
`;

const createPackageWebPageTemplate = ({ pascalName, moduleLabel }) => `export const ${pascalName}Page = () => {
  return (
    <div style={{ padding: 16 }}>
      <h2>${moduleLabel}</h2>
      <p>Scaffolded package module page. Replace with your module UI.</p>
    </div>
  );
};
`;

const createPackageWebEntryTemplate = ({ kebabName, pascalName, moduleLabel }) => `import { ${pascalName}Page } from "./pages/${pascalName}Page";

export const moduleDefinition = {
  id: "custom-${kebabName}",
  name: "${moduleLabel}",
  status: "inactive",
  description: "Package-scaffolded module for ${moduleLabel}.",
  route: {
    path: "/${kebabName}",
    render: () => <${pascalName}Page />,
  },
};
`;

const parseArgs = (argv) => {
  const positionals = [];
  let inactive = false;
  let resourceName;
  let target = "custom";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg) {
      continue;
    }

    if (arg === "--inactive") {
      inactive = true;
      continue;
    }

    if (arg === "--resource-name") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--resource-name requires a value");
      }
      resourceName = next;
      i += 1;
      continue;
    }

    if (arg.startsWith("--resource-name=")) {
      resourceName = arg.slice("--resource-name=".length);
      continue;
    }

    if (arg === "--target") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--target requires a value (custom|package)");
      }
      target = next.trim().toLowerCase();
      i += 1;
      continue;
    }

    if (arg.startsWith("--target=")) {
      target = arg.slice("--target=".length).trim().toLowerCase();
      continue;
    }

    if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    positionals.push(arg);
  }

  return {
    name: positionals[0],
    inactive,
    resourceName,
    target,
  };
};

let parsed;
try {
  parsed = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Invalid arguments");
  usage();
  process.exit(1);
}

if (!parsed.name) {
  usage();
  process.exit(1);
}

const kebabName = toKebab(parsed.name);
if (!kebabName || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(kebabName)) {
  console.error("Invalid module name. Use letters, numbers, and hyphens.");
  process.exit(1);
}

const pascalName = toPascal(kebabName);
const moduleLabel = pascalName.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
const pageName = `${pascalName}Page`;
const apiPluginExportName = `${toCamel(kebabName)}ApiPlugin`;
const status = parsed.inactive ? "inactive" : "active";
const resourceName = (parsed.resourceName ?? kebabName.replace(/-/g, "")).trim();

if (!resourceName || !/^[a-zA-Z0-9_]+$/.test(resourceName)) {
  console.error("Invalid --resource-name. Use letters, numbers, or underscore.");
  process.exit(1);
}

if (parsed.target !== "custom" && parsed.target !== "package") {
  console.error("Invalid --target. Supported values: custom, package.");
  process.exit(1);
}

if (parsed.target === "package") {
  const moduleRoot = path.join(root, "plugins", kebabName);
  const packageJsonPath = path.join(moduleRoot, "package.json");
  const readmePath = path.join(moduleRoot, "README.md");
  const packageApiPath = path.join(moduleRoot, "api", "index.ts");
  const packageWebEntryPath = path.join(moduleRoot, "web", "index.tsx");
  const packageWebPagePath = path.join(moduleRoot, "web", "pages", `${pascalName}Page.tsx`);

  const createdPackageJson = ensureFile(packageJsonPath, createPackageJsonTemplate({ kebabName }));
  const createdReadme = ensureFile(
    readmePath,
    createModuleReadmeTemplate({ moduleLabel, kebabName, pascalName }),
  );
  const createdApi = ensureFile(
    packageApiPath,
    createPackageApiEntryTemplate({ kebabName, moduleLabel }),
  );
  const createdWebEntry = ensureFile(
    packageWebEntryPath,
    createPackageWebEntryTemplate({ kebabName, pascalName, moduleLabel }),
  );
  const createdWebPage = ensureFile(
    packageWebPagePath,
    createPackageWebPageTemplate({ pascalName, moduleLabel }),
  );

  console.log(`Module package scaffold complete: ${kebabName}`);
  console.log(`- Target: package`);
  console.log(`- Root: ${path.relative(root, moduleRoot)}`);
  console.log(`- Created files:`);
  console.log(`  - package.json: ${createdPackageJson ? "yes" : "no"}`);
  console.log(`  - README.md: ${createdReadme ? "yes" : "no"}`);
  console.log(`  - api/index.ts: ${createdApi ? "yes" : "no"}`);
  console.log(`  - web/index.tsx: ${createdWebEntry ? "yes" : "no"}`);
  console.log(`  - web/pages/${pascalName}Page.tsx: ${createdWebPage ? "yes" : "no"}`);
  console.log("No custom registry files were modified.");
  process.exit(0);
}

const webPagePath = path.join(root, "apps/web/src/custom/pages", `${pageName}.tsx`);
const webPluginsPath = path.join(root, "apps/web/src/custom/plugins/customPlugins.tsx");
const apiPluginFilePath = path.join(root, "apps/api/src/custom/plugins", `${kebabName}.ts`);
const apiPluginsPath = path.join(root, "apps/api/src/custom/plugins/customPlugins.ts");

const createdWebPage = ensureFile(
  webPagePath,
  createWebPageTemplate({ pascalName, moduleLabel, kebabName }),
);

const createdApiPlugin = ensureFile(
  apiPluginFilePath,
  createApiPluginTemplate({ kebabName, pascalName, apiPluginExportName }),
);

const webImportLine = `import { ${pageName} } from "../pages/${pageName}";`;
const webPluginObject = `{
    id: "custom-${kebabName}",
    name: "${moduleLabel}",
    status: "${status}",
    description: "Custom ${moduleLabel} module.",
    resource: { name: "${resourceName}", list: "/${kebabName}" },
    route: {
      path: "/${kebabName}",
      render: () => <${pageName} />,
    },
  }`;

const apiImportLine = `import { ${apiPluginExportName} } from "./${kebabName}";`;

const webPluginsSource = readFileSync(webPluginsPath, "utf8");
let nextWebPluginsSource = insertImport(webPluginsSource, webImportLine);
nextWebPluginsSource = appendArrayItem(
  nextWebPluginsSource,
  "customPlugins",
  webPluginObject,
  `id: "custom-${kebabName}"`,
);
if (nextWebPluginsSource !== webPluginsSource) {
  writeFileSync(webPluginsPath, nextWebPluginsSource, "utf8");
}

const apiPluginsSource = readFileSync(apiPluginsPath, "utf8");
let nextApiPluginsSource = insertImport(apiPluginsSource, apiImportLine);
nextApiPluginsSource = appendArrayItem(
  nextApiPluginsSource,
  "customApiPlugins",
  apiPluginExportName,
  apiPluginExportName,
);
if (nextApiPluginsSource !== apiPluginsSource) {
  writeFileSync(apiPluginsPath, nextApiPluginsSource, "utf8");
}

console.log(`Module scaffold complete: ${kebabName}`);
console.log(`- Web page: ${path.relative(root, webPagePath)}`);
console.log(`- API plugin: ${path.relative(root, apiPluginFilePath)}`);
console.log(`- Registered in: ${path.relative(root, webPluginsPath)}`);
console.log(`- Registered in: ${path.relative(root, apiPluginsPath)}`);
console.log(`- Created files: web=${createdWebPage ? "yes" : "no"}, api=${createdApiPlugin ? "yes" : "no"}`);
console.log(`- Status: ${status}`);
console.log(`- Resource name: ${resourceName}`);
console.log(`- Target: custom`);
