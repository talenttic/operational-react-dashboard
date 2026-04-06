export const analyzeCsrfBypassTokens = (tokens: string[]) => {
  const weakCount = tokens.filter((token) => {
    const trimmed = token.trim();
    if (trimmed.length < 24) {
      return true;
    }
    return new Set(trimmed).size < 10;
  }).length;
  return {
    enabled: tokens.length > 0,
    tokenCount: tokens.length,
    weakCount,
  };
};

export const resolveAllowedWebOrigin = (webUrl: string): string => {
  try {
    return new URL(webUrl).origin;
  } catch {
    return webUrl;
  }
};

export const isLocalDevOrigin = (origin: string): boolean => {
  try {
    const parsed = new URL(origin);
    const isHttp = parsed.protocol === "http:" || parsed.protocol === "https:";
    const isLocalHost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    return isHttp && isLocalHost;
  } catch {
    return false;
  }
};

export const createAllowedRequestOriginChecker = (deps: {
  allowedWebOrigin: string;
  nodeEnv: string | undefined;
}) => {
  return (origin: string): boolean => {
    if (origin === deps.allowedWebOrigin) {
      return true;
    }
    if (deps.nodeEnv !== "production" && isLocalDevOrigin(origin)) {
      return true;
    }
    return false;
  };
};
