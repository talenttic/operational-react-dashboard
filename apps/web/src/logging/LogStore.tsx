import { AppLogEvent } from "@shared/logging";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { ReactNode } from "react";

interface LogStoreValue {
  logs: AppLogEvent[];
  pushLog: (entry: AppLogEvent) => void;
  clearLogs: () => void;
}

const LogStoreContext = createContext<LogStoreValue | null>(null);

export const LogStoreProvider = ({ children }: { children: ReactNode }) => {
  const [logs, setLogs] = useState<AppLogEvent[]>([]);

  const pushLog = useCallback((entry: AppLogEvent) => {
    setLogs((current) => [entry, ...current].slice(0, 500));
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const value = useMemo(
    () => ({ logs, pushLog, clearLogs }),
    [logs, pushLog, clearLogs],
  );

  return <LogStoreContext.Provider value={value}>{children}</LogStoreContext.Provider>;
};

export const useLogStore = (): LogStoreValue => {
  const ctx = useContext(LogStoreContext);
  if (!ctx) {
    throw new Error("useLogStore must be used inside LogStoreProvider");
  }
  return ctx;
};
