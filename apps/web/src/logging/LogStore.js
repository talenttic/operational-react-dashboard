import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
const LogStoreContext = createContext(null);
export const LogStoreProvider = ({ children }) => {
    const [logs, setLogs] = useState([]);
    const pushLog = useCallback((entry) => {
        setLogs((current) => [entry, ...current].slice(0, 500));
    }, []);
    const clearLogs = useCallback(() => {
        setLogs([]);
    }, []);
    const value = useMemo(() => ({ logs, pushLog, clearLogs }), [logs, pushLog, clearLogs]);
    return _jsx(LogStoreContext.Provider, { value: value, children: children });
};
export const useLogStore = () => {
    const ctx = useContext(LogStoreContext);
    if (!ctx) {
        throw new Error("useLogStore must be used inside LogStoreProvider");
    }
    return ctx;
};
