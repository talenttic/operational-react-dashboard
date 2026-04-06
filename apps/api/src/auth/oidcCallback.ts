import { resolveOidcIdentityFromClaims, type SsoIdentity } from "./ssoIdentity";
import { parseIdTokenPayload } from "./ssoParsing";

export interface OidcDiscoveryDocument {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
}

export const fetchOidcDiscoveryDocument = async (
  discoveryUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OidcDiscoveryDocument> => {
  const response = await fetchImpl(discoveryUrl);
  if (!response.ok) {
    throw new Error(`Failed discovery fetch (${response.status})`);
  }

  const json = (await response.json()) as Partial<OidcDiscoveryDocument>;
  if (!json.authorization_endpoint || !json.token_endpoint) {
    throw new Error("Discovery document missing required endpoints");
  }

  return {
    authorization_endpoint: json.authorization_endpoint,
    token_endpoint: json.token_endpoint,
    userinfo_endpoint: json.userinfo_endpoint,
  };
};

export type ResolveOidcCallbackIdentityResult =
  | {
      ok: true;
      claims: Record<string, unknown>;
      identity: SsoIdentity;
    }
  | {
      ok: false;
      code: "token_exchange_failed" | "nonce_validation_failed" | "missing_email_claim";
      tokenStatus?: number;
    };

export const resolveOidcCallbackIdentity = async (input: {
  discoveryUrl: string;
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
  pendingNonce: string;
  fetchImpl?: typeof fetch;
}): Promise<ResolveOidcCallbackIdentityResult> => {
  const fetchImpl = input.fetchImpl ?? fetch;
  const discovery = await fetchOidcDiscoveryDocument(input.discoveryUrl, fetchImpl);

  const tokenPayload = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
  });

  if (input.clientSecret) {
    tokenPayload.set("client_secret", input.clientSecret);
  }

  const tokenResponse = await fetchImpl(discovery.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenPayload.toString(),
  });

  if (!tokenResponse.ok) {
    return {
      ok: false,
      code: "token_exchange_failed",
      tokenStatus: tokenResponse.status,
    };
  }

  const tokenJson = (await tokenResponse.json()) as {
    access_token?: string;
    id_token?: string;
  };

  const claimsFromIdToken = tokenJson.id_token ? parseIdTokenPayload(tokenJson.id_token) : null;
  if (claimsFromIdToken && typeof claimsFromIdToken.nonce === "string") {
    if (claimsFromIdToken.nonce !== input.pendingNonce) {
      return {
        ok: false,
        code: "nonce_validation_failed",
      };
    }
  }

  let claims: Record<string, unknown> = claimsFromIdToken ?? {};
  if (discovery.userinfo_endpoint && tokenJson.access_token) {
    const userInfoResponse = await fetchImpl(discovery.userinfo_endpoint, {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });

    if (userInfoResponse.ok) {
      claims = (await userInfoResponse.json()) as Record<string, unknown>;
    }
  }

  const identity = resolveOidcIdentityFromClaims(claims);
  if (!identity) {
    return {
      ok: false,
      code: "missing_email_claim",
    };
  }

  return {
    ok: true,
    claims,
    identity,
  };
};
