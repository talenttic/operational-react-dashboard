import { isAuthPermissionsResponse, isLoginSuccessResponse, } from "@shared";
import { createLogEvent } from "@shared";
import { clearSession, getSession, setSession } from "../auth/session";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
const asBoolean = (value, fallback) => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value === "boolean") {
        return value;
    }
    const normalized = value.trim().toLowerCase();
    return normalized === "1" || normalized === "true" || normalized === "yes";
};
const assumeAdminInE2E = asBoolean(import.meta.env?.VITE_E2E_ASSUME_ADMIN, false);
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
            const response = await apiFetch(`${API_URL}/auth/login`, {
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
            if (!isLoginSuccessResponse(json)) {
                return {
                    success: false,
                    error: {
                        name: "AuthProviderError",
                        message: "Login response shape mismatch",
                    },
                };
            }
            setSession({
                user: json.user,
            });
            return { success: true, redirectTo: "/" };
        },
        logout: async () => {
            await apiFetch(`${API_URL}/auth/logout`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ allSessions: false }),
            }).catch(() => {
                // Best-effort logout.
            });
            clearSession();
            onLog(createLogEvent({
                direction: "out",
                source: "authProvider",
                event: "logout",
            }));
            return { success: true, redirectTo: "/login" };
        },
        check: async () => {
            if (assumeAdminInE2E) {
                const session = getSession();
                if (session?.user) {
                    return { authenticated: true };
                }
            }
            const response = await apiFetch(`${API_URL}/auth/me`);
            if (!response.ok) {
                clearSession();
                return {
                    authenticated: false,
                    redirectTo: "/login",
                };
            }
            const json = (await response.json().catch(() => ({})));
            if (json.user) {
                setSession({ user: json.user });
            }
            return { authenticated: true };
        },
        getPermissions: async () => {
            if (assumeAdminInE2E) {
                const session = getSession();
                if (session?.user) {
                    return ["*"];
                }
            }
            const response = await apiFetch(`${API_URL}/auth/permissions`);
            if (!response.ok) {
                if (response.status === 401) {
                    clearSession();
                }
                return [];
            }
            const json = (await response.json());
            if (!isAuthPermissionsResponse(json)) {
                return [];
            }
            return json.permissions;
        },
        getIdentity: async () => {
            const session = getSession();
            if (session?.user) {
                const user = session.user;
                return {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                };
            }
            const response = await apiFetch(`${API_URL}/auth/me`);
            if (!response.ok) {
                clearSession();
                return null;
            }
            const json = (await response.json().catch(() => ({})));
            if (!json.user) {
                return null;
            }
            setSession({ user: json.user });
            const user = json.user;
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
