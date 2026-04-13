import { exec, execSync } from "node:child_process";

const XVFB_RUN_CHECK_COMMAND = "command -v xvfb-run >/dev/null 2>&1";
let cachedXvfbRunAvailable: boolean | null = null;

const isXvfbRunAvailable = (): boolean => {
  if (cachedXvfbRunAvailable !== null) {
    return cachedXvfbRunAvailable;
  }
  try {
    execSync(XVFB_RUN_CHECK_COMMAND, { stdio: "ignore" });
    cachedXvfbRunAvailable = true;
    return true;
  } catch {
    cachedXvfbRunAvailable = false;
    return false;
  }
};

export const shouldWrapQaCommandWithXvfb = (input: {
  platform: NodeJS.Platform;
  display?: string;
  xvfbRunAvailable: boolean;
}): boolean => input.platform === "linux" && !input.display && input.xvfbRunAvailable;

export const wrapQaCommandWithXvfb = (command: string): string =>
  `xvfb-run -a sh -lc ${JSON.stringify(command)}`;

export const runQaShellCommand = (
  command: string,
  input: {
    cwd: string;
    timeoutMs: number;
  },
): Promise<{ stdout: string; stderr: string; exitCode: number | null }> =>
  new Promise((resolve, reject) => {
    const resolvedCommand = shouldWrapQaCommandWithXvfb({
      platform: process.platform,
      display: process.env.DISPLAY,
      xvfbRunAvailable: isXvfbRunAvailable(),
    })
      ? wrapQaCommandWithXvfb(command)
      : command;
    const child = exec(
      resolvedCommand,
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
