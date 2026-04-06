import path from "node:path";

export const resolveProjectRoot = (env: NodeJS.ProcessEnv = process.env): string => {
  return env.INIT_CWD ? path.resolve(env.INIT_CWD) : process.cwd();
};

export const resolveEnvFileCandidates = (
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): string[] => {
  const rootFromNpm = env.INIT_CWD;
  return [
    rootFromNpm ? path.resolve(rootFromNpm, ".env") : null,
    path.resolve(cwd, ".env"),
  ].filter((candidate): candidate is string => Boolean(candidate));
};

export const loadEnvFromKnownRoots = (
  deps?: {
    env?: NodeJS.ProcessEnv;
    cwd?: string;
    loadEnvFile?: (filePath: string) => void;
  },
) => {
  const candidates = resolveEnvFileCandidates(deps?.env, deps?.cwd);
  const loadEnvFile = deps?.loadEnvFile ?? ((filePath: string) => process.loadEnvFile(filePath));

  for (const candidate of candidates) {
    try {
      loadEnvFile(candidate);
      return;
    } catch {
      // Try the next candidate path.
    }
  }
};
