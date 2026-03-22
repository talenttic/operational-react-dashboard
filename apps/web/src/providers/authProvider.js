import { createLogEvent } from "@shared";
import { clearSession, getSession, setSession } from "../auth/session";
import { API_URL } from "../config/runtime";
export const buildAuthProvider = (onLog) => {
    return {
        login: async (params) => {
            onLog(createLogEvent({
                direction: "out",
                source: "authProvider",
                event: "login",
                payload: params,
            }));
            if (params?.provider !== "direct") {
                return {
                    success: false,
                    error: {
                        name: "AuthProviderError",
                        message: "Use OIDC/SAML buttons for SSO sign-in.",
                    },
                };
            }
            const response = await fetch(`${API_URL}/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(params),
            });
            if (!response.ok) {
                const json = (await response.json().catch(() => ({})));
                return {
                    success: false,
                    error: {
                        name: "AuthProviderError",
                        message: json.error ?? "Login failed",
                    },
                };
            }
            const json = (await response.json());
            setSession({
                token: json.token,
                user: json.user,
            });
            return { success: true, redirectTo: "/" };
        },
        logout: async () => {
            const session = getSession();
            if (session) {
                await fetch(`${API_URL}/auth/logout`, {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${session.token}`,
                    },
                }).catch(() => {
                    // Best-effort logout.
                });
            }
            clearSession();
            onLog(createLogEvent({
                direction: "out",
                source: "authProvider",
                event: "logout",
            }));
            return { success: true, redirectTo: "/login" };
        },
        check: async () => {
            const session = getSession();
            if (!session) {
                return {
                    authenticated: false,
                    redirectTo: "/login",
                };
            }
            const response = await fetch(`${API_URL}/auth/me`, {
                headers: {
                    Authorization: `Bearer ${session.token}`,
                },
            });
            if (!response.ok) {
                clearSession();
                return {
                    authenticated: false,
                    redirectTo: "/login",
                };
            }
            return { authenticated: true };
        },
        getPermissions: async () => {
            const session = getSession();
            return session ? [session.user.role] : [];
        },
        getIdentity: async () => {
            const session = getSession();
            if (!session) {
                return null;
            }
            const user = session.user;
            return {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
            };
        },
        onError: async (error) => {
            onLog(createLogEvent({
                direction: "in",
                source: "authProvider",
                event: "auth_error",
                payload: error,
                status: "error",
            }));
            return { error };
        },
    };
};
