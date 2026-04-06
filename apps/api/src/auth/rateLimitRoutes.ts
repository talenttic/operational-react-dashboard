import type { Request } from "express";

export const isAuthRateLimitedRoute = (request: Pick<Request, "method" | "path">): boolean => {
  if (request.method === "POST" && request.path === "/auth/login") {
    return true;
  }
  if (request.method === "POST" && request.path === "/auth/sso/start") {
    return true;
  }
  if (request.method === "GET" && request.path === "/auth/oidc/callback") {
    return true;
  }
  if (request.method === "POST" && request.path === "/auth/saml/acs") {
    return true;
  }
  if (request.method === "POST" && request.path === "/auth/password-reset") {
    return true;
  }
  return false;
};

export const isAdminRateLimitedRoute = (request: Pick<Request, "path">): boolean => {
  if (request.path.startsWith("/config/admin")) {
    return true;
  }
  if (request.path.startsWith("/rbac")) {
    return true;
  }
  return false;
};
