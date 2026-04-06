export const warnOnCsrfBypassAnalysis = (
  csrfBypassAnalysis: {
    enabled: boolean;
    tokenCount: number;
    weakCount: number;
  },
  deps?: {
    warn?: (message: string) => void;
  },
) => {
  if (!csrfBypassAnalysis.enabled) {
    return;
  }

  const warn = deps?.warn ?? ((message: string) => console.warn(message));
  warn(
    `CSRF bypass tokens enabled (${csrfBypassAnalysis.tokenCount}). Rotate regularly and limit use to trusted internal clients.`,
  );
  if (csrfBypassAnalysis.weakCount > 0) {
    warn(
      `Detected ${csrfBypassAnalysis.weakCount} weak CSRF bypass token(s). Use high-entropy tokens (>=24 chars, random).`,
    );
  }
};
