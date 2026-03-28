import { spawn } from "node:child_process";

const children = [];
let shuttingDown = false;
const exitState = new Map();

const terminateAll = (signal = "SIGTERM") => {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
};

const shutdown = (exitCode = 0) => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  terminateAll("SIGTERM");
  setTimeout(() => terminateAll("SIGKILL"), 2000).unref();
  process.exit(exitCode);
};

const run = (name, args) => {
  const child = spawn("npm", args, {
    env: process.env,
    stdio: "inherit",
    shell: true,
  });

  children.push(child);

  child.on("exit", (code, signal) => {
    exitState.set(name, { code: code ?? 0, signal: signal ?? null });

    if (signal) {
      // eslint-disable-next-line no-console
      console.error(`[dev:all] ${name} stopped by ${signal}`);
    } else if (code && code !== 0) {
      // eslint-disable-next-line no-console
      console.error(`[dev:all] ${name} exited with code ${code}`);
    } else {
      // eslint-disable-next-line no-console
      console.error(`[dev:all] ${name} exited`);
    }

    if (shuttingDown) {
      return;
    }

    if (exitState.size === children.length) {
      const firstFailure = Array.from(exitState.values()).find((value) => value.code !== 0);
      shutdown(firstFailure ? firstFailure.code : 0);
    } else {
      // eslint-disable-next-line no-console
      console.error("[dev:all] one service stopped; remaining services are still running.");
      if (name === "api") {
        // eslint-disable-next-line no-console
        console.error("[dev:all] frontend may load, but API calls will fail until API is restarted.");
      }
    }
  });
};

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

run("api", ["run", "dev:api"]);
run("web", ["run", "dev:web"]);
