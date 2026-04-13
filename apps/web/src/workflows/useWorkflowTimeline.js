import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../auth/apiFetch";
export const useWorkflowTimeline = (options) => {
    const { endpoint, emptyOnEndpointChange = true, onError } = options;
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(false);
    const refresh = useCallback(async () => {
        if (!endpoint) {
            setEvents([]);
            return;
        }
        setLoading(true);
        try {
            const response = await apiFetch(endpoint);
            if (!response.ok) {
                throw new Error(`Failed to load timeline events (${response.status})`);
            }
            const json = (await response.json());
            setEvents(json.data ?? []);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : "Failed to load timeline events";
            onError?.(message);
        }
        finally {
            setLoading(false);
        }
    }, [endpoint, onError]);
    useEffect(() => {
        if (!endpoint) {
            setEvents([]);
            return;
        }
        if (emptyOnEndpointChange) {
            setEvents([]);
        }
        void refresh();
    }, [emptyOnEndpointChange, endpoint, refresh]);
    return { events, loading, refresh, setEvents };
};
