import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";

export type SessionCookieSameSite = "lax" | "strict" | "none";

export type AuthHttpSessionConfig = {
  sessionCookieName: string;
  csrfCookieName: string;
  ttlMinutes: number;
  cookieSecure: boolean;
  cookieSameSite: SessionCookieSameSite;
};

export type ResolvedSessionToken = {
  token: string;
  source: "bearer" | "cookie";
};

const formatSameSite = (value: SessionCookieSameSite) => `${value[0].toUpperCase()}${value.slice(1)}`;

export const createAuthHttpSessionHelpers = (
  config: AuthHttpSessionConfig,
  deps?: {
    createCsrfToken?: () => string;
  },
) => {
  const createCsrfToken = deps?.createCsrfToken ?? (() => `${randomUUID()}${randomUUID()}`);

  const serializeSessionCookie = (token: string) => {
    const maxAgeSeconds = Math.max(60, config.ttlMinutes * 60);
    const parts = [
      `${config.sessionCookieName}=${encodeURIComponent(token)}`,
      "Path=/",
      "HttpOnly",
      `SameSite=${formatSameSite(config.cookieSameSite)}`,
      `Max-Age=${maxAgeSeconds}`,
    ];
    if (config.cookieSecure || config.cookieSameSite === "none") {
      parts.push("Secure");
    }
    return parts.join("; ");
  };

  const serializeCsrfCookie = (token: string) => {
    const maxAgeSeconds = Math.max(60, config.ttlMinutes * 60);
    const parts = [
      `${config.csrfCookieName}=${encodeURIComponent(token)}`,
      "Path=/",
      `SameSite=${formatSameSite(config.cookieSameSite)}`,
      `Max-Age=${maxAgeSeconds}`,
    ];
    if (config.cookieSecure || config.cookieSameSite === "none") {
      parts.push("Secure");
    }
    return parts.join("; ");
  };

  const serializeClearedSessionCookie = () => {
    const parts = [
      `${config.sessionCookieName}=`,
      "Path=/",
      "HttpOnly",
      `SameSite=${formatSameSite(config.cookieSameSite)}`,
      "Max-Age=0",
    ];
    if (config.cookieSecure || config.cookieSameSite === "none") {
      parts.push("Secure");
    }
    return parts.join("; ");
  };

  const serializeClearedCsrfCookie = () => {
    const parts = [
      `${config.csrfCookieName}=`,
      "Path=/",
      `SameSite=${formatSameSite(config.cookieSameSite)}`,
      "Max-Age=0",
    ];
    if (config.cookieSecure || config.cookieSameSite === "none") {
      parts.push("Secure");
    }
    return parts.join("; ");
  };

  const generateSecureCsrfToken = (): string => randomBytes(32).toString("hex");

  const validateCsrfToken = (provided: string | undefined, expected: string | undefined): boolean => {
    if (!provided || !expected) {
      return false;
    }

    const providedBuffer = Buffer.from(provided, "utf8");
    const expectedBuffer = Buffer.from(expected, "utf8");
    if (providedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return timingSafeEqual(providedBuffer, expectedBuffer);
  };

  const getBearerToken = (request: Request): string | null => {
    const header = request.header("authorization");
    if (!header || !header.toLowerCase().startsWith("bearer ")) {
      return null;
    }
    return header.slice(7);
  };

  const readCookieValue = (request: Request, name: string): string | null => {
    const header = request.header("cookie");
    if (!header) {
      return null;
    }

    const entries = header.split(";");
    for (const entry of entries) {
      const [rawKey, ...rest] = entry.split("=");
      if (!rawKey || rest.length === 0) {
        continue;
      }
      if (rawKey.trim() !== name) {
        continue;
      }
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return null;
      }
    }
    return null;
  };

  const getSessionToken = (request: Request): ResolvedSessionToken | null => {
    const bearer = getBearerToken(request);
    if (bearer) {
      return { token: bearer, source: "bearer" };
    }
    const cookie = readCookieValue(request, config.sessionCookieName);
    if (!cookie) {
      return null;
    }
    return { token: cookie, source: "cookie" };
  };

  const setAuthCookies = (res: Response, sessionToken: string) => {
    res.setHeader("Set-Cookie", [serializeSessionCookie(sessionToken), serializeCsrfCookie(createCsrfToken())]);
  };

  const clearAuthCookies = (res: Response) => {
    res.setHeader("Set-Cookie", [serializeClearedSessionCookie(), serializeClearedCsrfCookie()]);
  };

  return {
    serializeSessionCookie,
    serializeCsrfCookie,
    serializeClearedSessionCookie,
    serializeClearedCsrfCookie,
    generateSecureCsrfToken,
    validateCsrfToken,
    getBearerToken,
    readCookieValue,
    getSessionToken,
    setAuthCookies,
    clearAuthCookies,
  };
};
