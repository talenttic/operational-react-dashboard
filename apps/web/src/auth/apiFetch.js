import { clearSession } from "./session";
const CSRF_COOKIE_NAME = "enterprise_csrf";
const readCookie = (name) => {
    if (typeof document === "undefined") {
        return null;
    }
    const parts = document.cookie.split(";");
    for (const part of parts) {
        const [rawKey, ...rest] = part.split("=");
        if (!rawKey || rest.length === 0) {
            continue;
        }
        if (rawKey.trim() !== name) {
            continue;
        }
        try {
            return decodeURIComponent(rest.join("="));
        }
        catch {
            return null;
        }
    }
    return null;
};
const isUnsafeMethod = (method) => {
    const normalized = method.toUpperCase();
    return normalized === "POST" || normalized === "PUT" || normalized === "PATCH" || normalized === "DELETE";
};
export const apiFetch = async (input, init = {}) => {
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers);
    if (isUnsafeMethod(method) && !headers.has("x-csrf-token")) {
        const csrf = readCookie(CSRF_COOKIE_NAME);
        if (csrf) {
            headers.set("x-csrf-token", csrf);
        }
    }
    const response = await fetch(input, {
        ...init,
        headers,
        credentials: "include",
    });
    if (response.status === 401) {
        clearSession();
    }
    return response;
};
