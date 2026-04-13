import { isRuntimePublicConfig } from "@shared";
const runtimeEnv = import.meta.env;
export const API_URL = runtimeEnv?.VITE_API_URL ?? "http://localhost:3001";
export const fetchPublicRuntimeConfig = async () => {
    const response = await fetch(`${API_URL}/config/public`);
    if (!response.ok) {
        throw new Error(`Failed to load runtime config (${response.status})`);
    }
    const payload = (await response.json());
    if (!isRuntimePublicConfig(payload)) {
        throw new Error("Runtime config response shape mismatch");
    }
    return payload;
};
