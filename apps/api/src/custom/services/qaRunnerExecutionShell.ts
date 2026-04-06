import { exec } from "node:child_process";

export const runQaShellCommand = (
  command: string,
  input: {
    cwd: string;
    timeoutMs: number;
  },
): Promise<{ stdout: string; stderr: string; exitCode: number | null }> =>
  new Promise((resolve, reject) => {
    const child = exec(
      command,
      {
        cwd: input.cwd,
        timeout: input.timeoutMs,
        maxBuffer: 5 * 1024 * 1024,
        env: {
          ...process.env,
          CI: process.env.CI ?? "1",
        },
      },
      (error, stdout, stderr) => {
        if (error) {
          const exitCode = typeof (error as { code?: unknown }).code === "number" ? Number((error as { code?: unknown }).code) : null;
          reject(new Error(`playwright_command_failed:${exitCode ?? "unknown"}:${(stderr || stdout || error.message).trim()}`));
          return;
        }
        resolve({ stdout, stderr, exitCode: 0 });
      },
    );
    child.on("error", (error) => {
      reject(new Error(`playwright_spawn_failed:${error.message}`));
    });
  });
