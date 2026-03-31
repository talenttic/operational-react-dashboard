# Plugin Distribution Architecture

**Version**: 1.0  
**Last Updated**: 2026-03-30  
**Status**: Draft - Pending Implementation

---

## Executive Summary

This document defines the plugin distribution architecture for the Enterprise Control Plane Template. It provides multiple installation methods to support different use cases and deployment scenarios.

**Critical Rule**: Core template updates must not affect installed plugins.

---

## Architecture Overview

### Core Components

1. **Core Template**: The base system (auth, RBAC, config, etc.)
2. **Plugin Registry**: Manages plugin discovery and loading
3. **Plugin Loader**: Loads plugins from multiple sources
4. **Plugin Installer**: Handles plugin installation and updates

### Plugin Sources

1. **Local Plugins**: Plugins in `plugins/` directory
2. **npm Packages**: Plugins installed via npm
3. **Git Submodules**: Plugins as git submodules
4. **Dynamic Loading**: Plugins loaded from configuration

---

## Directory Structure

```
refine-react-dashboard/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── core/                    # Core API code
│   │   │   │   ├── auth/                # Authentication
│   │   │   │   ├── rbac/                # Role-Based Access Control
│   │   │   │   ├── config/              # Configuration management
│   │   │   │   ├── audit/               # Audit logging
│   │   │   │   └── plugins/             # Plugin registry
│   │   │   └── plugins/                 # Plugin directory
│   │   │       ├── registry.ts          # Plugin registry
│   │   │       ├── loader.ts            # Plugin loader
│   │   │       └── installer.ts         # Plugin installer
│   │   └── package.json
│   └── web/
│       ├── src/
│       │   ├── core/                    # Core Web code
│       │   │   ├── auth/                # Authentication UI
│       │   │   ├── rbac/                # RBAC UI
│       │   │   ├── config/              # Configuration UI
│       │   │   └── plugins/             # Plugin registry
│       │   └── plugins/                 # Plugin directory
│       │       ├── registry.tsx         # Plugin registry
│       │       ├── loader.tsx           # Plugin loader
│       │       └── installer.tsx        # Plugin installer
│       └── package.json
├── plugins/                             # Plugin directory
│   ├── rag/                             # RAG Knowledge plugin
│   │   ├── api/                         # Backend plugin
│   │   ├── web/                         # Frontend plugin
│   │   ├── package.json                 # Plugin package
│   │   └── README.md                    # Plugin documentation
│   ├── incidents/                       # Incident Management plugin
│   │   ├── api/
│   │   ├── web/
│   │   ├── package.json
│   │   └── README.md
│   └── ...                              # Other plugins
├── packages/
│   └── shared/                          # Shared contracts
├── docs/                                # Documentation
├── scripts/                             # Installation scripts
│   ├── install-plugins.sh               # Plugin installer
│   ├── bootstrap.sh                     # Bootstrap script
│   └── dev-all.sh                       # Development script
├── package.json                         # Core package
└── AGENT.md                             # AI agent instructions
```

---

## Plugin Registry

### API Plugin Registry

**File**: `apps/api/src/plugins/registry.ts`

```typescript
import type { ApiPluginDefinition } from "./types";

export interface PluginSource {
  type: "local" | "npm" | "git" | "dynamic";
  path: string;
  version?: string;
  enabled: boolean;
}

export interface PluginRegistry {
  discover(): Promise<ApiPluginDefinition[]>;
  load(source: PluginSource): Promise<ApiPluginDefinition>;
  install(source: PluginSource): Promise<void>;
  uninstall(pluginId: string): Promise<void>;
  enable(pluginId: string): Promise<void>;
  disable(pluginId: string): Promise<void>;
}

export class LocalPluginRegistry implements PluginRegistry {
  private plugins: Map<string, ApiPluginDefinition> = new Map();
  
  async discover(): Promise<ApiPluginDefinition[]> {
    // Scan plugins/ directory
    // Load package.json from each plugin
    // Import and register plugins
    return Array.from(this.plugins.values());
  }
  
  async load(source: PluginSource): Promise<ApiPluginDefinition> {
    // Load plugin from source
    // Validate plugin interface
    // Register plugin
    return plugin;
  }
  
  async install(source: PluginSource): Promise<void> {
    // Install plugin from source
    // Copy to plugins/ directory
    // Register plugin
  }
  
  async uninstall(pluginId: string): Promise<void> {
    // Remove plugin from registry
    // Delete plugin files
  }
  
  async enable(pluginId: string): Promise<void> {
    // Enable plugin
    // Update configuration
  }
  
  async disable(pluginId: string): Promise<void> {
    // Disable plugin
    // Update configuration
  }
}
```

### Web Plugin Registry

**File**: `apps/web/src/plugins/registry.tsx`

```typescript
import type { AppPluginDefinition } from "./types";

export interface PluginRegistry {
  discover(): Promise<AppPluginDefinition[]>;
  load(source: PluginSource): Promise<AppPluginDefinition>;
  install(source: PluginSource): Promise<void>;
  uninstall(pluginId: string): Promise<void>;
  enable(pluginId: string): Promise<void>;
  disable(pluginId: string): Promise<void>;
}

export class LocalPluginRegistry implements PluginRegistry {
  private plugins: Map<string, AppPluginDefinition> = new Map();
  
  async discover(): Promise<AppPluginDefinition[]> {
    // Scan plugins/ directory
    // Load package.json from each plugin
    // Import and register plugins
    return Array.from(this.plugins.values());
  }
  
  // ... other methods
}
```

---

## Installation Methods

### Method 1: Install All Plugins (Default)

**Use Case**: Development, testing, full-featured deployment

```bash
# Clone repository
git clone <repository-url>
cd refine-react-dashboard

# Run bootstrap script (installs core + all plugins)
npm run bootstrap

# Start application
npm run dev:all
```

**What This Does**:
1. Installs core dependencies
2. Discovers all plugins in `plugins/` directory
3. Installs plugin dependencies
4. Registers all plugins
5. Starts application with all plugins enabled

### Method 2: Install Specific Plugins

**Use Case**: Production deployment, selective feature set

```bash
# Clone repository
git clone <repository-url>
cd refine-react-dashboard

# Install core only
npm install

# Install specific plugins
npm run install-plugins -- rag,incidents,approvals

# Start application
npm run dev:all
```

**What This Does**:
1. Installs core dependencies
2. Installs only specified plugins
3. Registers specified plugins
4. Starts application with specified plugins

### Method 3: Install via npm

**Use Case**: Plugin distribution, version management

```bash
# Clone repository
git clone <repository-url>
cd refine-react-dashboard

# Install core
npm install

# Install plugins from npm
npm install @refine-dashboard/plugin-rag
npm install @refine-dashboard/plugin-incidents

# Start application
npm run dev:all
```

**What This Does**:
1. Installs core dependencies
2. Installs plugins from npm registry
3. Registers installed plugins
4. Starts application with installed plugins

### Method 4: Install via Git Submodules

**Use Case**: Plugin development, custom plugins

```bash
# Clone repository
git clone <repository-url>
cd refine-react-dashboard

# Add plugin as submodule
git submodule add <plugin-repo-url> plugins/rag

# Install dependencies
npm install

# Start application
npm run dev:all
```

**What This Does**:
1. Installs core dependencies
2. Adds plugin as git submodule
3. Registers plugin
4. Starts application with plugin

### Method 5: Dynamic Loading

**Use Case**: Runtime configuration, feature flags

```bash
# Clone repository
git clone <repository-url>
cd refine-react-dashboard

# Install core
npm install

# Configure enabled plugins in .env
echo "ENABLED_PLUGINS=rag,incidents,approvals" >> .env

# Start application
npm run dev:all
```

**What This Does**:
1. Installs core dependencies
2. Reads enabled plugins from .env
3. Loads only enabled plugins
4. Starts application with enabled plugins

---

## Plugin Package Structure

### Plugin package.json

```json
{
  "name": "@refine-dashboard/plugin-rag",
  "version": "1.0.0",
  "description": "RAG Knowledge plugin for Enterprise Control Plane Template",
  "main": "api/index.ts",
  "web": "web/index.tsx",
  "types": "api/index.d.ts",
  "scripts": {
    "build": "tsc",
    "test": "jest",
    "lint": "eslint . --ext .ts,.tsx"
  },
  "dependencies": {
    "express": "^4.18.0",
    "react": "^18.2.0"
  },
  "peerDependencies": {
    "@refine-dashboard/core": "^1.0.0"
  },
  "keywords": ["refine-dashboard", "plugin", "rag", "knowledge"],
  "author": "Your Name",
  "license": "MIT",
  "repository": {
    "type": "git",
    "url": "https://github.com/your-org/plugin-rag.git"
  }
}
```

### Plugin Directory Structure

```
plugins/rag/
├── api/                          # Backend plugin
│   ├── index.ts                  # Plugin entry point
│   ├── routes.ts                 # API routes
│   ├── services.ts               # Business logic
│   ├── models.ts                 # Data models
│   └── types.ts                  # TypeScript types
├── web/                          # Frontend plugin
│   ├── index.tsx                 # Plugin entry point
│   ├── pages/                    # Plugin pages
│   ├── components/               # Plugin components
│   └── types.ts                  # TypeScript types
├── package.json                  # Plugin package
├── README.md                     # Plugin documentation
├── tsconfig.json                 # TypeScript configuration
└── tests/                        # Plugin tests
    ├── api/                      # Backend tests
    └── web/                      # Frontend tests
```

---

## Plugin Loader

### API Plugin Loader

**File**: `apps/api/src/plugins/loader.ts`

```typescript
import { readdir, readFile } from "fs/promises";
import { join } from "path";
import type { ApiPluginDefinition } from "./types";

export class PluginLoader {
  private pluginsDir: string;
  
  constructor(pluginsDir: string = "plugins") {
    this.pluginsDir = pluginsDir;
  }
  
  async discoverPlugins(): Promise<ApiPluginDefinition[]> {
    const plugins: ApiPluginDefinition[] = [];
    
    try {
      const entries = await readdir(this.pluginsDir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const plugin = await this.loadPlugin(entry.name);
          if (plugin) {
            plugins.push(plugin);
          }
        }
      }
    } catch (error) {
      console.error("Error discovering plugins:", error);
    }
    
    return plugins;
  }
  
  async loadPlugin(pluginName: string): Promise<ApiPluginDefinition | null> {
    try {
      const pluginDir = join(this.pluginsDir, pluginName);
      const packageJsonPath = join(pluginDir, "package.json");
      
      const packageJson = JSON.parse(
        await readFile(packageJsonPath, "utf-8")
      );
      
      // Import plugin
      const pluginModule = await import(join(pluginDir, packageJson.main));
      
      // Validate plugin interface
      if (this.validatePlugin(pluginModule.default)) {
        return pluginModule.default;
      }
      
      return null;
    } catch (error) {
      console.error(`Error loading plugin ${pluginName}:`, error);
      return null;
    }
  }
  
  private validatePlugin(plugin: any): plugin is ApiPluginDefinition {
    return (
      plugin &&
      typeof plugin.id === "string" &&
      typeof plugin.mountPath === "string" &&
      typeof plugin.register === "function"
    );
  }
}
```

---

## Plugin Installer

### API Plugin Installer

**File**: `apps/api/src/plugins/installer.ts`

```typescript
import { exec } from "child_process";
import { promisify } from "util";
import { readdir, mkdir, rm } from "fs/promises";
import { join } from "path";

const execAsync = promisify(exec);

export class PluginInstaller {
  private pluginsDir: string;
  
  constructor(pluginsDir: string = "plugins") {
    this.pluginsDir = pluginsDir;
  }
  
  async installFromNpm(packageName: string): Promise<void> {
    console.log(`Installing plugin from npm: ${packageName}`);
    
    // Install package
    await execAsync(`npm install ${packageName}`);
    
    // Copy to plugins directory
    const packageDir = join("node_modules", packageName);
    const pluginDir = join(this.pluginsDir, packageName.split("/").pop()!);
    
    await execAsync(`cp -r ${packageDir} ${pluginDir}`);
    
    console.log(`Plugin installed: ${packageName}`);
  }
  
  async installFromGit(repoUrl: string, pluginName: string): Promise<void> {
    console.log(`Installing plugin from git: ${repoUrl}`);
    
    // Clone repository
    const pluginDir = join(this.pluginsDir, pluginName);
    await execAsync(`git clone ${repoUrl} ${pluginDir}`);
    
    // Install dependencies
    await execAsync(`cd ${pluginDir} && npm install`);
    
    console.log(`Plugin installed: ${pluginName}`);
  }
  
  async installLocal(pluginPath: string, pluginName: string): Promise<void> {
    console.log(`Installing local plugin: ${pluginPath}`);
    
    // Copy plugin to plugins directory
    const pluginDir = join(this.pluginsDir, pluginName);
    await execAsync(`cp -r ${pluginPath} ${pluginDir}`);
    
    console.log(`Plugin installed: ${pluginName}`);
  }
  
  async uninstall(pluginName: string): Promise<void> {
    console.log(`Uninstalling plugin: ${pluginName}`);
    
    // Remove plugin directory
    const pluginDir = join(this.pluginsDir, pluginName);
    await rm(pluginDir, { recursive: true, force: true });
    
    console.log(`Plugin uninstalled: ${pluginName}`);
  }
  
  async listInstalled(): Promise<string[]> {
    try {
      const entries = await readdir(this.pluginsDir, { withFileTypes: true });
      return entries
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name);
    } catch (error) {
      return [];
    }
  }
}
```

---

## Configuration

### Environment Variables

```bash
# Plugin Configuration
ENABLED_PLUGINS=rag,incidents,approvals
PLUGIN_DIR=plugins
PLUGIN_AUTO_DISCOVER=true
PLUGIN_AUTO_INSTALL=false

# Plugin-specific Configuration
RAG_ENABLED=true
INCIDENTS_ENABLED=true
APPROVALS_ENABLED=true
```

### Plugin Configuration File

**File**: `plugins.config.json`

```json
{
  "plugins": {
    "rag": {
      "enabled": true,
      "version": "1.0.0",
      "source": "local",
      "config": {
        "vectorDbProvider": "sqlite_local",
        "embeddingProvider": "openai"
      }
    },
    "incidents": {
      "enabled": true,
      "version": "1.0.0",
      "source": "npm",
      "config": {
        "slaDefaultHours": 24
      }
    },
    "approvals": {
      "enabled": false,
      "version": "1.0.0",
      "source": "local"
    }
  }
}
```

---

## Installation Scripts

### Bootstrap Script

**File**: `scripts/bootstrap.sh`

```bash
#!/bin/bash

set -e

echo "Starting bootstrap..."

# Install core dependencies
echo "Installing core dependencies..."
npm install

# Discover and install plugins
echo "Discovering plugins..."
if [ -d "plugins" ]; then
  for plugin in plugins/*/; do
    if [ -f "$plugin/package.json" ]; then
      echo "Installing plugin: $(basename $plugin)"
      cd "$plugin"
      npm install
      cd ../..
    fi
  done
fi

echo "Bootstrap complete!"
```

### Plugin Installer Script

**File**: `scripts/install-plugins.sh`

```bash
#!/bin/bash

set -e

PLUGINS="$@"

if [ -z "$PLUGINS" ]; then
  echo "Usage: npm run install-plugins -- <plugin1,plugin2,...>"
  exit 1
fi

echo "Installing plugins: $PLUGINS"

# Split plugins by comma
IFS=',' read -ra PLUGIN_ARRAY <<< "$PLUGINS"

for plugin in "${PLUGIN_ARRAY[@]}"; do
  echo "Installing plugin: $plugin"
  
  # Check if plugin exists locally
  if [ -d "plugins/$plugin" ]; then
    echo "Installing local plugin: $plugin"
    cd "plugins/$plugin"
    npm install
    cd ../..
  else
    # Install from npm
    echo "Installing from npm: @refine-dashboard/plugin-$plugin"
    npm install "@refine-dashboard/plugin-$plugin"
    
    # Copy to plugins directory
    cp -r "node_modules/@refine-dashboard/plugin-$plugin" "plugins/$plugin"
  fi
done

echo "Plugins installed!"
```

---

## Migration Guide

### From Current Structure to New Structure

1. **Move plugins from `custom/` to `plugins/`**
   ```bash
   # Create plugins directory
   mkdir -p plugins
   
   # Move API plugins
   mv apps/api/src/custom/plugins/* plugins/
   
   # Move Web plugins
   mv apps/web/src/custom/plugins/* plugins/
   ```

2. **Create plugin package.json files**
   ```bash
   # For each plugin, create package.json
   cd plugins/rag
   npm init -y
   # Edit package.json with plugin metadata
   ```

3. **Update plugin imports**
   ```typescript
   // Before
   import { ragApiPlugin } from "../custom/plugins/rag";
   
   // After
   import { ragApiPlugin } from "../../plugins/rag/api";
   ```

4. **Update plugin registry**
   ```typescript
   // Update to use new plugin loader
   const loader = new PluginLoader();
   const plugins = await loader.discoverPlugins();
   ```

5. **Update installation scripts**
   ```bash
   # Update bootstrap.sh to use new structure
   # Update install-plugins.sh to use new structure
   ```

---

## Benefits

### For Users
1. **Flexible Installation**: Choose what to install
2. **Easy Updates**: Core updates don't affect plugins
3. **Plugin Management**: Enable/disable plugins easily
4. **Version Control**: Manage plugin versions independently

### For Developers
1. **Plugin Development**: Easy to develop and test plugins
2. **Plugin Distribution**: Distribute plugins via npm or git
3. **Plugin Isolation**: Plugins are isolated from core
4. **Plugin Testing**: Test plugins independently

### For Operations
1. **Deployment Flexibility**: Deploy only what you need
2. **Resource Optimization**: Reduce resource usage
3. **Security**: Reduce attack surface
4. **Maintenance**: Easier to maintain and update

---

## Next Steps

1. **Create plugin registry** for dynamic loading
2. **Create plugin loader** for plugin discovery
3. **Create plugin installer** for plugin installation
4. **Update installation scripts** for flexible installation
5. **Update documentation** for plugin development
6. **Migrate existing plugins** to new structure
7. **Test plugin installation** with all methods
8. **Deploy and validate** plugin distribution

---

## Notes

- **Core Updates**: Core updates must not affect installed plugins
- **Plugin Isolation**: Plugins must be isolated from core
- **Version Management**: Plugins must support version management
- **Dependency Management**: Plugins must manage their own dependencies
- **Configuration**: Plugins must support configuration
- **Documentation**: Plugins must include documentation