import type { AppUser } from "@shared";

export type SsoProvider = "oidc" | "saml";

export type SsoLoginSuccessResult = {
  token: string;
  user: AppUser;
  redirectUrl: string;
  audit: {
    category: "auth";
    action: "auth.login.oidc" | "auth.login.saml";
    status: "success";
    actor: AppUser;
    targetUserId: string;
    targetEmail: string;
    payload: { provider: SsoProvider };
  };
};

export const completeSsoLogin = (input: {
  provider: SsoProvider;
  user: AppUser;
  postLoginRedirectUrl: string;
  finalizeLogin: (user: AppUser) => { token: string; user: AppUser };
  createSsoRedirectUrl: (payload: { user: AppUser }, postLoginRedirectUrl: string) => string;
}): SsoLoginSuccessResult => {
  const loginPayload = input.finalizeLogin(input.user);
  const action = input.provider === "oidc" ? "auth.login.oidc" : "auth.login.saml";

  return {
    token: loginPayload.token,
    user: loginPayload.user,
    redirectUrl: input.createSsoRedirectUrl({ user: loginPayload.user }, input.postLoginRedirectUrl),
    audit: {
      category: "auth",
      action,
      status: "success",
      actor: input.user,
      targetUserId: input.user.id,
      targetEmail: input.user.email,
      payload: {
        provider: input.provider,
      },
    },
  };
};
