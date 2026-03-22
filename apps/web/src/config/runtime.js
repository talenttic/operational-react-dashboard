export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
export const fetchPublicRuntimeConfig = async () => {
    const response = await fetch(`${API_URL}/config/public`);
    if (!response.ok) {
        throw new Error(`Failed to load runtime config (${response.status})`);
    }
    return (await response.json());
};
