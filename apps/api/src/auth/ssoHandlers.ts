import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import type { AppUser, LoginInput, RuntimePublicConfig } from "@shared";
import { fetchOidcDiscoveryDocument, resolveOidcCallbackIdentity } from "./oidcCallback";
import { resolveSamlAcsIdentity } from "./samlAcs";
import { consumeSamlRelayState, registerSamlRelayState } from "./samlCallback";
import { completeSsoLogin } from "./ssoLoginSuccess";
import {
  resolveOidcCallbackFailure,
  resolveSamlCallbackFailure,
} from "./ssoFailure";
import {
  hasOidcCallbackCoreParams,
  parseOidcCallbackParams,
  parseSamlAcsPayload,
  resolveSamlAcsMode,
} from "./ssoRequestGuards";

type SsoUserStore = {
  upsertSsoUser: (input: {
    email: string;
    name: string;
    role: "admin" | "user";
    provider: "oidc" | "saml";
  }) => AppUser;
};

type DirectUserStore = {
  authenticateDirect: (email: string, password: string) => AppUser | null;
};

type ActivityAuditInput = {
  category: "auth";
  action: "auth.login.direct" | "auth.login.oidc" | "auth.login.saml";
  status: "success" | "failure";
  actor?: AppUser;
  targetUserId?: string;
  targetEmail?: string;
  payload?: Record<string, unknown>;
};

type SharedDeps = {
  userStore: SsoUserStore;
  finalizeLogin: (user: AppUser) => { token: string; user: AppUser };
  setAuthCookies: (res: Response, token: string) => void;
  createSsoRedirectUrl: (payload: { user: AppUser }, postLoginRedirectUrl: string) => string;
  createSsoErrorRedirectUrl: (message: string, postLoginRedirectUrl: string) => string;
  writeActivityAudit: (req: Request, input: ActivityAuditInput) => void;
};

type SendError = (res: Response, status: number, code: string, message: string) => void;

export const createDirectLoginHandler = (deps: {
  userStore: DirectUserStore;
  finalizeLogin: (user: AppUser) => { token: string; user: AppUser };
  setAuthCookies: (res: Response, token: string) => void;
  writeActivityAudit: (req: Request, input: ActivityAuditInput) => void;
  sendError: SendError;
}) => {
  return (req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
    if (!runtimeConfig.authProviders.direct.enabled) {
      deps.sendError(res, 403, "auth_direct_disabled", "Direct login is disabled");
      return;
    }

    const body = req.body as Partial<LoginInput>;

    if (body.provider !== "direct") {
      deps.sendError(res, 400, "auth_provider_unsupported", "Unsupported auth provider");
      return;
    }

    if (typeof body.email !== "string" || typeof body.password !== "string") {
      deps.sendError(res, 400, "auth_credentials_required", "Email and password are required");
      return;
    }

    const user = deps.userStore.authenticateDirect(body.email, body.password);
    if (!user) {
      deps.writeActivityAudit(req, {
        category: "auth",
        action: "auth.login.direct",
        status: "failure",
        targetEmail: body.email.trim().toLowerCase(),
        payload: { reason: "invalid_credentials" },
      });
      deps.sendError(res, 401, "auth_invalid_credentials", "Invalid credentials");
      return;
    }

    const payload = deps.finalizeLogin(user);
    deps.setAuthCookies(res, payload.token);
    deps.writeActivityAudit(req, {
      category: "auth",
      action: "auth.login.direct",
      status: "success",
      actor: user,
      targetUserId: user.id,
      targetEmail: user.email,
      payload: { provider: "direct" },
    });
    res.json(payload);
  };
};

export const createOidcStartHandler = (deps: {
  oidcPendingStates: Map<string, { createdAt: number; nonce: string }>;
  env: {
    redirectUri: string;
    scopes: string;
  };
  sendError: SendError;
  generateId?: () => string;
  nowMs?: () => number;
  fetchOidcDiscoveryDocument?: typeof fetchOidcDiscoveryDocument;
}) => {
  const generateId = deps.generateId ?? (() => randomUUID());
  const nowMs = deps.nowMs ?? (() => Date.now());
  const fetchDiscovery = deps.fetchOidcDiscoveryDocument ?? fetchOidcDiscoveryDocument;

  return async (_req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
    if (!runtimeConfig.authProviders.oidc.enabled) {
      deps.sendError(res, 403, "auth_oidc_disabled", "OIDC is disabled");
      return;
    }
    if (!runtimeConfig.oidc.discoveryUrl || !runtimeConfig.oidc.clientId) {
      deps.sendError(res, 400, "auth_oidc_config_missing", "OIDC discovery URL and client ID are required");
      return;
    }
    if (!deps.env.redirectUri) {
      deps.sendError(res, 400, "auth_oidc_redirect_missing", "OIDC redirect URI is not configured");
      return;
    }

    try {
      const discovery = await fetchDiscovery(runtimeConfig.oidc.discoveryUrl);
      const state = generateId();
      const nonce = generateId();
      const now = nowMs();
      deps.oidcPendingStates.set(state, { createdAt: now, nonce });

      for (const [key, value] of deps.oidcPendingStates.entries()) {
        if (now - value.createdAt > 10 * 60 * 1000) {
          deps.oidcPendingStates.delete(key);
        }
      }

      const redirect = new URL(discovery.authorization_endpoint);
      redirect.searchParams.set("response_type", "code");
      redirect.searchParams.set("client_id", runtimeConfig.oidc.clientId);
      redirect.searchParams.set("redirect_uri", deps.env.redirectUri);
      redirect.searchParams.set("scope", deps.env.scopes);
      redirect.searchParams.set("state", state);
      redirect.searchParams.set("nonce", nonce);
      res.json({ redirectUrl: redirect.toString() });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to start OIDC flow";
      deps.sendError(res, 400, "auth_oidc_start_failed", message);
    }
  };
};

export const createSamlStartHandler = (deps: {
  samlPendingStates: Map<string, { createdAt: number }>;
  env: {
    trustProxyAssertion: boolean;
    allowUnsignedAssertion: boolean;
    idpCert: string;
  };
  sendError: SendError;
  generateId?: () => string;
  nowMs?: () => number;
}) => {
  const generateId = deps.generateId ?? (() => randomUUID());
  const nowMs = deps.nowMs ?? (() => Date.now());

  return (_req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
    if (!runtimeConfig.authProviders.saml.enabled) {
      deps.sendError(res, 403, "auth_saml_disabled", "SAML is disabled");
      return;
    }

    const samlMode = resolveSamlAcsMode({
      trustProxyAssertion: deps.env.trustProxyAssertion,
      allowUnsignedAssertion: deps.env.allowUnsignedAssertion,
      idpCert: deps.env.idpCert,
    });
    if (!samlMode.hasValidationMode) {
      deps.sendError(
        res,
        400,
        "auth_saml_acs_mode_missing",
        "SAML ACS mode is not configured. Provide SAML_IDP_CERT(/PATH), or enable SAML_TRUST_PROXY_ASSERTION, or SAML_ALLOW_UNSIGNED_ASSERTION.",
      );
      return;
    }

    if (!runtimeConfig.saml.entryPoint) {
      deps.sendError(res, 400, "auth_saml_config_missing", "SAML is not configured");
      return;
    }

    const relayState = generateId();
    registerSamlRelayState({
      states: deps.samlPendingStates,
      relayState,
      nowMs: nowMs(),
      ttlMs: 10 * 60 * 1000,
    });

    const redirect = new URL(runtimeConfig.saml.entryPoint);
    redirect.searchParams.set("RelayState", relayState);
    res.json({ redirectUrl: redirect.toString() });
  };
};

export const createOidcCallbackHandler = (deps: SharedDeps & {
  oidcPendingStates: Map<string, { createdAt: number; nonce: string }>;
  env: {
    redirectUri: string;
    postLoginRedirectUrl: string;
    clientSecret: string;
    adminEmails: string[];
    roleClaimKeys: string[];
    adminRoleValues: string[];
  };
  resolveRoleFromOidcClaims: (
    claims: Record<string, unknown>,
    email: string,
    options: { adminEmails: string[]; roleClaimKeys: string[]; adminRoleValues: string[] },
  ) => "admin" | "user";
}) => {
  return async (req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
    const auditFailure = (reason: string, payload?: unknown) => {
      deps.writeActivityAudit(req, {
        category: "auth",
        action: "auth.login.oidc",
        status: "failure",
        payload: {
          reason,
          ...(payload === undefined ? {} : { details: payload }),
        },
      });
    };
    const redirectFailure = (failure: ReturnType<typeof resolveOidcCallbackFailure>) => {
      auditFailure(failure.audit.reason, failure.audit.details);
      res.redirect(deps.createSsoErrorRedirectUrl(failure.redirectMessage, deps.env.postLoginRedirectUrl));
    };

    const oidcParams = parseOidcCallbackParams(req.query as Record<string, unknown>);
    if (oidcParams.error) {
      redirectFailure(resolveOidcCallbackFailure({ code: "provider_error", providerError: oidcParams.error }));
      return;
    }
    if (!hasOidcCallbackCoreParams(oidcParams)) {
      redirectFailure(resolveOidcCallbackFailure({ code: "missing_state_or_code" }));
      return;
    }

    const pendingState = deps.oidcPendingStates.get(oidcParams.state);
    if (!pendingState) {
      redirectFailure(resolveOidcCallbackFailure({ code: "invalid_or_expired_state" }));
      return;
    }
    deps.oidcPendingStates.delete(oidcParams.state);

    if (!runtimeConfig.oidc.discoveryUrl || !runtimeConfig.oidc.clientId) {
      redirectFailure(resolveOidcCallbackFailure({ code: "incomplete_runtime_config" }));
      return;
    }

    try {
      const oidcResolution = await resolveOidcCallbackIdentity({
        discoveryUrl: runtimeConfig.oidc.discoveryUrl,
        code: oidcParams.code,
        redirectUri: deps.env.redirectUri,
        clientId: runtimeConfig.oidc.clientId,
        clientSecret: deps.env.clientSecret,
        pendingNonce: pendingState.nonce,
      });

      if (!oidcResolution.ok) {
        if (oidcResolution.code === "token_exchange_failed") {
          redirectFailure(
            resolveOidcCallbackFailure({
              code: "token_exchange_failed",
              tokenStatus: oidcResolution.tokenStatus,
            }),
          );
          return;
        }
        if (oidcResolution.code === "nonce_validation_failed") {
          redirectFailure(resolveOidcCallbackFailure({ code: "nonce_validation_failed" }));
          return;
        }
        redirectFailure(resolveOidcCallbackFailure({ code: "missing_email_claim" }));
        return;
      }

      const role = deps.resolveRoleFromOidcClaims(oidcResolution.claims, oidcResolution.identity.email, {
        adminEmails: deps.env.adminEmails,
        roleClaimKeys: deps.env.roleClaimKeys,
        adminRoleValues: deps.env.adminRoleValues,
      });
      const user = deps.userStore.upsertSsoUser({
        email: oidcResolution.identity.email,
        name: oidcResolution.identity.name,
        role,
        provider: "oidc",
      });
      const login = completeSsoLogin({
        provider: "oidc",
        user,
        postLoginRedirectUrl: deps.env.postLoginRedirectUrl,
        finalizeLogin: deps.finalizeLogin,
        createSsoRedirectUrl: deps.createSsoRedirectUrl,
      });
      deps.setAuthCookies(res, login.token);
      deps.writeActivityAudit(req, login.audit);
      res.redirect(login.redirectUrl);
    } catch (error) {
      const message = error instanceof Error ? error.message : "OIDC callback failed";
      redirectFailure(resolveOidcCallbackFailure({ code: "callback_exception", message }));
    }
  };
};

export const createSamlAcsHandler = (deps: SharedDeps & {
  samlPendingStates: Map<string, { createdAt: number }>;
  env: {
    trustProxyAssertion: boolean;
    allowUnsignedAssertion: boolean;
    idpCert: string;
    roleAttributeNames: string[];
    adminEmails: string[];
    adminRoleValues: string[];
    postLoginRedirectUrl: string;
  };
  resolveRoleFromSamlIdentity: (
    email: string,
    roleHints: string[],
    options: { adminEmails: string[]; adminRoleValues: string[] },
  ) => "admin" | "user";
  validateSignedAssertion: (assertion: string, runtimeConfig: RuntimePublicConfig) => Promise<unknown>;
}) => {
  return async (req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
    const auditFailure = (reason: string, payload?: unknown) => {
      deps.writeActivityAudit(req, {
        category: "auth",
        action: "auth.login.saml",
        status: "failure",
        payload: {
          reason,
          ...(payload === undefined ? {} : { details: payload }),
        },
      });
    };
    const redirectFailure = (failure: ReturnType<typeof resolveSamlCallbackFailure>) => {
      auditFailure(failure.audit.reason, failure.audit.details);
      res.redirect(deps.createSsoErrorRedirectUrl(failure.redirectMessage, deps.env.postLoginRedirectUrl));
    };

    const samlMode = resolveSamlAcsMode({
      trustProxyAssertion: deps.env.trustProxyAssertion,
      allowUnsignedAssertion: deps.env.allowUnsignedAssertion,
      idpCert: deps.env.idpCert,
    });
    const canUseProxyHeaders = samlMode.canUseProxyHeaders;
    const canUseUnsignedAssertion = samlMode.canUseUnsignedAssertion;
    const canUseSignedValidation = samlMode.canUseSignedValidation;

    const samlPayload = parseSamlAcsPayload(req.body);
    if (samlPayload.relayState) {
      if (!consumeSamlRelayState({ states: deps.samlPendingStates, relayState: samlPayload.relayState })) {
        redirectFailure(resolveSamlCallbackFailure({ code: "invalid_or_expired_relay_state" }));
        return;
      }
    }

    const samlIdentity = await resolveSamlAcsIdentity({
      canUseProxyHeaders,
      canUseSignedValidation,
      canUseUnsignedAssertion,
      rawAssertion: samlPayload.rawAssertion,
      roleAttributeNames: deps.env.roleAttributeNames,
      proxyHeaders: {
        email: req.header("x-saml-email") ?? "",
        name: req.header("x-saml-name") ?? "",
        role: req.header("x-saml-role") ?? "",
      },
      validateSignedAssertion: (assertion) => deps.validateSignedAssertion(assertion, runtimeConfig),
    });

    if (!samlIdentity.ok) {
      if (samlIdentity.code === "missing_saml_response") {
        redirectFailure(resolveSamlCallbackFailure({ code: "missing_saml_response" }));
        return;
      }
      if (samlIdentity.code === "signed_validation_failed") {
        redirectFailure(
          resolveSamlCallbackFailure({
            code: "signed_validation_failed",
            message: samlIdentity.message,
          }),
        );
        return;
      }
      if (samlIdentity.code === "unable_to_decode_assertion") {
        redirectFailure(resolveSamlCallbackFailure({ code: "unable_to_decode_assertion" }));
        return;
      }
      redirectFailure(resolveSamlCallbackFailure({ code: "missing_email_claim" }));
      return;
    }

    const role = deps.resolveRoleFromSamlIdentity(samlIdentity.email, samlIdentity.roleHints, {
      adminEmails: deps.env.adminEmails,
      adminRoleValues: deps.env.adminRoleValues,
    });
    const user = deps.userStore.upsertSsoUser({
      email: samlIdentity.email,
      name: samlIdentity.name || samlIdentity.email,
      role,
      provider: "saml",
    });
    const login = completeSsoLogin({
      provider: "saml",
      user,
      postLoginRedirectUrl: deps.env.postLoginRedirectUrl,
      finalizeLogin: deps.finalizeLogin,
      createSsoRedirectUrl: deps.createSsoRedirectUrl,
    });
    deps.setAuthCookies(res, login.token);
    deps.writeActivityAudit(req, login.audit);
    res.redirect(login.redirectUrl);
  };
};
