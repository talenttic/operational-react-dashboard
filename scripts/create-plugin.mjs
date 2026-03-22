#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();

const usage = () => {
  console.error("Usage: npm run create:plugin -- <plugin-name> [--inactive] [--resource-name <value>]");
  console.error("Example: npm run create:plugin -- approvals");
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

const createWebPageTemplate = ({ pascalName, label, slug }) => `import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { getSession } from "../../auth/session";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

interface ${pascalName}PluginStatus {
  plugin: string;
  ok: boolean;
  timestamp: string;
}

export const ${pascalName}PluginPage = () => {
  const [status, setStatus] = useState<${pascalName}PluginStatus | null>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const session = getSession();
    if (!session) {
      setError("No active session");
      return;
    }

    void fetch(\`\${API_URL}/plugin/${slug}/status\`, {
      headers: { Authorization: \`Bearer \${session.token}\` },
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(\`Failed to load plugin status (\${response.status})\`);
        }
        setStatus((await response.json()) as ${pascalName}PluginStatus);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Unable to load plugin status");
      });
  }, []);

  return (
    <div className="space-y-8">
      <SectionHeader
        title="${label} Plugin"
        subtitle="Generated plugin page stub. Replace this with your feature UI."
      />

      <SurfaceCard className="p-6">
        <p className="text-sm text-ink-600 dark:text-slate-300">
          Health endpoint: <code>/plugin/${slug}/status</code>
        </p>
        {error ? <p className="mt-3 text-sm font-medium text-red-600">{error}</p> : null}
        {status ? (
          <div className="mt-3 text-sm text-ink-700 dark:text-slate-200">
            <p>Plugin: {status.plugin}</p>
            <p>Status: {status.ok ? "ok" : "down"}</p>
            <p>Timestamp: {status.timestamp}</p>
          </div>
        ) : null}
      </SurfaceCard>
    </div>
  );
};
`;

const createApiPluginTemplate = ({ slug, pascalName, exportName }) => `import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

const build${pascalName}PluginRouter = (context: ApiPluginContext) => {
  const router = Router();

  router.get("/status", context.requirePermission("workflows:list"), (_req, res) => {
    res.json({
      plugin: "${slug}",
      ok: true,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
};

export const ${exportName}: ApiPluginDefinition = {
  id: "custom-plugin-${slug}",
  mountPath: "/plugin/${slug}",
  register: (app, context) => {
    app.use("/plugin/${slug}", build${pascalName}PluginRouter(context));
  },
};
`;

const parseArgs = (argv) => {
  const positionals = [];
  let inactive = false;
  let resourceName;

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

    if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    positionals.push(arg);
  }

  return {
    name: positionals[0],
    inactive,
    resourceName,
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

const slug = toKebab(parsed.name);
if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error("Invalid plugin name. Use letters, numbers, and hyphens.");
  process.exit(1);
}

const pascalName = toPascal(slug);
const label = pascalName.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
const pageName = `${pascalName}PluginPage`;
const apiExportName = `${toCamel(slug)}PluginApiPlugin`;
const apiFileName = `${slug}-plugin`;
const routePath = `/plugins/${slug}`;
const status = parsed.inactive ? "inactive" : "active";
const resourceName = (parsed.resourceName ?? `${slug.replace(/-/g, "")}Plugin`).trim();

if (!resourceName || !/^[a-zA-Z0-9_]+$/.test(resourceName)) {
  console.error("Invalid --resource-name. Use letters, numbers, or underscore.");
  process.exit(1);
}

const webPagePath = path.join(root, "apps/web/src/custom/pages", `${pageName}.tsx`);
const webPluginsPath = path.join(root, "apps/web/src/custom/plugins/customPlugins.tsx");
const apiPluginPath = path.join(root, "apps/api/src/custom/plugins", `${apiFileName}.ts`);
const apiPluginsPath = path.join(root, "apps/api/src/custom/plugins/customPlugins.ts");

const createdWebPage = ensureFile(webPagePath, createWebPageTemplate({ pascalName, label, slug }));
const createdApiPlugin = ensureFile(
  apiPluginPath,
  createApiPluginTemplate({ slug, pascalName, exportName: apiExportName }),
);

const webImportLine = `import { ${pageName} } from "../pages/${pageName}";`;
const webPluginObject = `{
    id: "custom-plugin-${slug}",
    name: "${label} Plugin",
    status: "${status}",
    description: "Generated plugin scaffold for ${label}.",
    resource: { name: "${resourceName}", list: "${routePath}" },
    route: {
      path: "${routePath}",
      render: () => <${pageName} />,
    },
  }`;
const apiImportLine = `import { ${apiExportName} } from "./${apiFileName}";`;

const webPluginsSource = readFileSync(webPluginsPath, "utf8");
let nextWebPluginsSource = insertImport(webPluginsSource, webImportLine);
nextWebPluginsSource = appendArrayItem(
  nextWebPluginsSource,
  "customPlugins",
  webPluginObject,
  `id: "custom-plugin-${slug}"`,
);
if (nextWebPluginsSource !== webPluginsSource) {
  writeFileSync(webPluginsPath, nextWebPluginsSource, "utf8");
}

const apiPluginsSource = readFileSync(apiPluginsPath, "utf8");
let nextApiPluginsSource = insertImport(apiPluginsSource, apiImportLine);
nextApiPluginsSource = appendArrayItem(
  nextApiPluginsSource,
  "customApiPlugins",
  apiExportName,
  apiExportName,
);
if (nextApiPluginsSource !== apiPluginsSource) {
  writeFileSync(apiPluginsPath, nextApiPluginsSource, "utf8");
}

console.log(`Plugin scaffold complete: ${slug}`);
console.log(`- Web page: ${path.relative(root, webPagePath)}`);
console.log(`- API plugin: ${path.relative(root, apiPluginPath)}`);
console.log(`- Registered in: ${path.relative(root, webPluginsPath)}`);
console.log(`- Registered in: ${path.relative(root, apiPluginsPath)}`);
console.log(`- Created files: web=${createdWebPage ? "yes" : "no"}, api=${createdApiPlugin ? "yes" : "no"}`);
console.log(`- Default plugin status: ${status}`);
console.log(`- Resource name: ${resourceName}`);
