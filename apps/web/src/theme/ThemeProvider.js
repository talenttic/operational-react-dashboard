import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
const STORAGE_KEY = "enterprise_theme_mode";
const ThemeContext = createContext(undefined);
const resolveInitialTheme = () => {
    if (typeof window === "undefined") {
        return "light";
    }
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
        return saved;
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};
export const ThemeProvider = ({ children }) => {
    const [theme, setTheme] = useState(() => resolveInitialTheme());
    useEffect(() => {
        const root = document.documentElement;
        root.classList.toggle("dark", theme === "dark");
        window.localStorage.setItem(STORAGE_KEY, theme);
    }, [theme]);
    const value = useMemo(() => ({
        theme,
        setTheme,
        toggleTheme: () => setTheme((prev) => (prev === "light" ? "dark" : "light")),
    }), [theme]);
    return _jsx(ThemeContext.Provider, { value: value, children: children });
};
export const useThemeMode = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error("useThemeMode must be used within ThemeProvider");
    }
    return context;
};
