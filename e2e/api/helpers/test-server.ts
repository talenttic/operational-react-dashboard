import { beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { spawn, type ChildProcess } from 'node:child_process';

let serverProcess: ChildProcess | null = null;
let baseUrl = '';
let tempDir = '';

export const getBaseUrl = () => baseUrl;
export const getTempDir = () => tempDir;

const reserveFreePort = async (): Promise<number> =>
  await new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Failed to reserve a free port'));
        return;
      }
      const { port } = address;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
    server.on('error', reject);
  });

beforeAll(async () => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), 'api-e2e-'));
  const port = await reserveFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  
  const env = {
    ...process.env,
    PORT: String(port),
    ENABLE_DB_CONFIG: 'true',
    ALLOW_CONFIG_WRITES: 'true',
    CONFIG_PROFILE: 'default',
    CONFIG_PROFILES: 'default,staging',
    RATE_LIMIT_ENABLED: 'false',
    AUTH_PROVIDERS: 'direct,oidc,saml',
    DATABASE_PROVIDER: 'sqlite',
    SQLITE_PATH: path.join(tempDir, 'e2e.sqlite'),
    DIRECT_AUTH_EMAIL: 'admin@e2e.local',
    DIRECT_AUTH_PASSWORD: 'e2e-test-pass-123',
    DIRECT_AUTH_NAME: 'E2E Test Admin',
    DIRECT_AUTH_ROLE: 'admin',
    DISCOVERY_AI_ASSIST_ENABLED: 'true',
  };

  // Start the API server using Node's loader hook for tsx.
  // This avoids tsx CLI IPC pipe usage, which can be restricted in sandboxed environments.
  // Run from root directory to ensure proper workspace resolution for @shared module.
  serverProcess = spawn('node', ['--import', 'tsx', 'apps/api/src/index.ts'], {
    cwd: path.resolve(process.cwd(), '../..'),
    env: {
      ...env,
      TSX_TSCONFIG_PATH: 'apps/api/tsconfig.json',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: false,
  });

  // Wait for server to start by checking stdout
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Server failed to start within 30 seconds'));
    }, 30000);

    serverProcess?.stdout?.on('data', (data: Buffer) => {
      const output = data.toString();
      if (output.includes('API listening on http://localhost:')) {
        process.env.TEST_BASE_URL = baseUrl;
        clearTimeout(timeout);
        resolve();
      }
    });

    serverProcess?.stderr?.on('data', (data: Buffer) => {
      console.error('API Server Error:', data.toString());
    });

    serverProcess?.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });

    serverProcess?.on('exit', (code) => {
      if (code !== 0) {
        clearTimeout(timeout);
        reject(new Error(`Server exited with code ${code}`));
      }
    });
  });
});

afterAll(async () => {
  if (serverProcess) {
    serverProcess.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      serverProcess?.on('exit', () => resolve());
      setTimeout(() => {
        serverProcess?.kill('SIGKILL');
        resolve();
      }, 5000);
    });
  }
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
