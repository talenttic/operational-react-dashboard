import type { AuthProviderKey, UserRole } from "./config";

export interface AppUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface DirectLoginInput {
  provider: "direct";
  email: string;
  password: string;
}

export interface SsoStartInput {
  provider: Exclude<AuthProviderKey, "direct">;
}

export type LoginInput = DirectLoginInput;

export interface LoginSuccessResponse {
  token: string;
  user: AppUser;
}

export interface SsoStartResponse {
  redirectUrl: string;
}
