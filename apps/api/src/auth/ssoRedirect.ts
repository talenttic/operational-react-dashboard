import type { AppUser } from "@shared";

export const createSsoRedirectUrl = (payload: { user: AppUser }, postLoginRedirectUrl: string) => {
  const redirect = new URL(postLoginRedirectUrl);
  redirect.searchParams.set(
    "ssoUser",
    Buffer.from(JSON.stringify(payload.user), "utf8").toString("base64url"),
  );
  return redirect.toString();
};

export const createSsoErrorRedirectUrl = (message: string, postLoginRedirectUrl: string) => {
  const redirect = new URL(postLoginRedirectUrl);
  redirect.searchParams.set("ssoError", message);
  return redirect.toString();
};
