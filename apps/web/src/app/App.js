import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Refine, useCan, useIsAuthenticated, useLogout } from "@refinedev/core";
import routerBindings, { CatchAllNavigate, DocumentTitleHandler, UnsavedChangesNotifier, } from "@refinedev/react-router-v6";
import { useEffect, useMemo, useState } from "react";
import { Link, matchPath, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { useLogStore } from "../logging/LogStore";
import { buildDataProvider } from "../providers/buildDataProvider";
import { buildAuthProvider } from "../providers/authProvider";
import { accessControlProvider } from "../providers/accessControlProvider";
import { API_URL, fetchPublicRuntimeConfig } from "../config/runtime";
import { getActivePlugins, getAllPlugins } from "../plugins/registry";
import { getSession } from "../auth/session";
import { apiFetch } from "../auth/apiFetch";
import { LoginPage } from "../pages/LoginPage";
import { PasswordResetPage } from "../pages/PasswordResetPage";
import { SettingsPage } from "../pages/SettingsPage";
import { AdminPage } from "../pages/AdminPage";
import { UserManagementPanel } from "../components/UserManagementPanel";
import { SystemPage } from "../pages/SystemPage";
import { RbacPage } from "../pages/RbacPage";
import { RbacAuditPage } from "../pages/RbacAuditPage";
import { AuthDiagnosticsPage } from "../pages/AuthDiagnosticsPage";
import { StakeholderDocsPage } from "../pages/StakeholderDocsPage";
import { DeveloperDocsPage } from "../pages/DeveloperDocsPage";
import { DeveloperExamplesPage } from "../pages/DeveloperExamplesPage";
import { ManualOnlyTestingPage } from "../pages/ManualTestingPage";
import { AiTestingPage } from "../pages/AiTestingPage";
import { ThemeToggle } from "../theme/ThemeToggle";
import { buildThemeStyle, defaultBranding } from "../theme/themeBranding";
import { DiscoveryStudioPage } from "../custom/pages/DiscoveryStudioPage";
import { DiscoveryPrivacyPage } from "../custom/pages/DiscoveryPrivacyPage";
import { DiscoveryLogoutPage } from "../custom/pages/DiscoveryLogoutPage";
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
const forcePluginsActive = asBoolean(import.meta.env
    ?.VITE_E2E_FORCE_PLUGINS_ACTIVE, false);
const DashboardIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M4 4.75A1.75 1.75 0 0 1 5.75 3h4.5A1.75 1.75 0 0 1 12 4.75v4.5A1.75 1.75 0 0 1 10.25 11h-4.5A1.75 1.75 0 0 1 4 9.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 3h4.5A1.75 1.75 0 0 1 20 4.75v4.5A1.75 1.75 0 0 1 18.25 11h-4.5A1.75 1.75 0 0 1 12 9.25v-4.5Zm-8 10A1.75 1.75 0 0 1 5.75 13h4.5A1.75 1.75 0 0 1 12 14.75v4.5A1.75 1.75 0 0 1 10.25 21h-4.5A1.75 1.75 0 0 1 4 19.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 13h4.5A1.75 1.75 0 0 1 20 14.75v4.5A1.75 1.75 0 0 1 18.25 21h-4.5A1.75 1.75 0 0 1 12 19.25v-4.5Z" }) }));
const WorkflowsIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M6.25 4a2.25 2.25 0 1 1 0 4.5A2.25 2.25 0 0 1 6.25 4Zm11.5 0a2.25 2.25 0 1 1 0 4.5A2.25 2.25 0 0 1 17.75 4ZM6.25 15.5a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5ZM8.5 6.25a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5a.75.75 0 0 1-.75-.75Zm7.72 1.22a.75.75 0 0 1 1.06 0l1.72 1.72a.75.75 0 1 1-1.06 1.06l-1.72-1.72a.75.75 0 0 1 0-1.06ZM8.78 13.22a.75.75 0 0 1 1.06 0l2.16 2.16a.75.75 0 1 1-1.06 1.06L8.78 14.28a.75.75 0 0 1 0-1.06Zm4.22 2.03a.75.75 0 0 1 .75-.75h4a.75.75 0 0 1 0 1.5h-4a.75.75 0 0 1-.75-.75Z" }) }));
const LogsIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M5.75 3A2.75 2.75 0 0 0 3 5.75v12.5A2.75 2.75 0 0 0 5.75 21h12.5A2.75 2.75 0 0 0 21 18.25V5.75A2.75 2.75 0 0 0 18.25 3H5.75Zm.75 5.25a.75.75 0 0 1 .75-.75h9.5a.75.75 0 0 1 0 1.5h-9.5a.75.75 0 0 1-.75-.75Zm0 4a.75.75 0 0 1 .75-.75h9.5a.75.75 0 0 1 0 1.5h-9.5a.75.75 0 0 1-.75-.75Zm.75 3.25a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Z" }) }));
const SettingsIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M9.92 3.25a1.75 1.75 0 0 1 2.16 0l.82.67a1 1 0 0 0 .91.2l1.01-.27a1.75 1.75 0 0 1 2.03 1.12l.37.98a1 1 0 0 0 .72.62l1.03.25a1.75 1.75 0 0 1 1.24 1.77l-.07 1.06a1 1 0 0 0 .37.85l.82.67a1.75 1.75 0 0 1 0 2.16l-.67.82a1 1 0 0 0-.2.91l.27 1.01a1.75 1.75 0 0 1-1.12 2.03l-.98.37a1 1 0 0 0-.62.72l-.25 1.03a1.75 1.75 0 0 1-1.77 1.24l-1.06-.07a1 1 0 0 0-.85.37l-.67.82a1.75 1.75 0 0 1-2.16 0l-.82-.67a1 1 0 0 0-.91-.2l-1.01.27a1.75 1.75 0 0 1-2.03-1.12l-.37-.98a1 1 0 0 0-.72-.62l-1.03-.25a1.75 1.75 0 0 1-1.24-1.77l.07-1.06a1 1 0 0 0-.37-.85l-.82-.67a1.75 1.75 0 0 1 0-2.16l.67-.82a1 1 0 0 0 .2-.91l-.27-1.01a1.75 1.75 0 0 1 1.12-2.03l.98-.37a1 1 0 0 0 .62-.72l.25-1.03a1.75 1.75 0 0 1 1.77-1.24l1.06.07a1 1 0 0 0 .85-.37l.67-.82ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" }) }));
const AdminIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M12 2.5a.75.75 0 0 1 .67.41l2.18 4.4 4.85.7a.75.75 0 0 1 .42 1.28l-3.51 3.42.83 4.83a.75.75 0 0 1-1.09.79L12 16.03l-4.35 2.3a.75.75 0 0 1-1.09-.8l.83-4.82-3.51-3.42a.75.75 0 0 1 .42-1.28l4.85-.7 2.18-4.4A.75.75 0 0 1 12 2.5Z" }) }));
const StarIcon = ({ filled = false }) => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4", children: _jsx("path", { d: "M12 2.5a.75.75 0 0 1 .67.41l2.18 4.4 4.85.7a.75.75 0 0 1 .42 1.28l-3.51 3.42.83 4.83a.75.75 0 0 1-1.09.79L12 16.03l-4.35 2.3a.75.75 0 0 1-1.09-.8l.83-4.82-3.51-3.42a.75.75 0 0 1 .42-1.28l4.85-.7 2.18-4.4A.75.75 0 0 1 12 2.5Z", fill: filled ? "currentColor" : "none", stroke: "currentColor", strokeWidth: "1.5" }) }));
const RbacIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M12 2.5c.17 0 .34.05.49.14l7 4a1 1 0 0 1 .51.87v4.98c0 4.74-3.04 8.84-7.55 10.2a1.7 1.7 0 0 1-.9 0C7.04 21.33 4 17.23 4 12.49V7.51a1 1 0 0 1 .51-.87l7-4c.15-.09.32-.14.49-.14Zm0 2.02L6 7.95v4.54c0 3.89 2.47 7.25 6 8.49 3.53-1.24 6-4.6 6-8.49V7.95l-6-3.43Zm0 3.48a2.25 2.25 0 1 1 0 4.5A2.25 2.25 0 0 1 12 8Zm0 1.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm-.75 4.75a.75.75 0 0 1 1.5 0v2.25a.75.75 0 0 1-1.5 0v-2.25Z" }) }));
const SystemIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M5.25 5a2.25 2.25 0 0 0-2.25 2.25v9.5A2.25 2.25 0 0 0 5.25 19h13.5A2.25 2.25 0 0 0 21 16.75v-9.5A2.25 2.25 0 0 0 18.75 5H5.25Zm.25 3a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H6.25A.75.75 0 0 1 5.5 8Zm0 4a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5A.75.75 0 0 1 5.5 12Zm7.5 0a.75.75 0 0 1 .75-.75h4a.75.75 0 0 1 0 1.5h-4A.75.75 0 0 1 13 12Zm-7.5 4a.75.75 0 0 1 .75-.75h4a.75.75 0 0 1 0 1.5h-4A.75.75 0 0 1 5.5 16Zm6 0a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5a.75.75 0 0 1-.75-.75Z" }) }));
const PlugIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M7 3.75a.75.75 0 0 1 1.5 0V8h7V3.75a.75.75 0 0 1 1.5 0V8h1.25a.75.75 0 0 1 0 1.5H17v2.75A5.75 5.75 0 0 1 11.25 18H11v2.25a.75.75 0 0 1-1.5 0V18h-.25A5.75 5.75 0 0 1 3.5 12.25V9.5H2.75a.75.75 0 0 1 0-1.5H4V3.75a.75.75 0 0 1 1.5 0V8H7V3.75Zm-2 8.5a4.25 4.25 0 0 0 4.25 4.25h2.5A4.25 4.25 0 0 0 16 12.25V9.5H5v2.75Z" }) }));
const BellIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M12 3.25A5.75 5.75 0 0 0 6.25 9v3.2c0 .58-.16 1.15-.46 1.65l-.76 1.27a1.75 1.75 0 0 0 1.5 2.63h11a1.75 1.75 0 0 0 1.5-2.63l-.76-1.27a3.25 3.25 0 0 1-.46-1.66V9A5.75 5.75 0 0 0 12 3.25Zm0 17.5a3.1 3.1 0 0 0 2.86-1.9.75.75 0 0 0-1.38-.58 1.6 1.6 0 0 1-2.96 0 .75.75 0 1 0-1.38.58 3.1 3.1 0 0 0 2.86 1.9Z" }) }));
const ShieldIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M12 2.5c.16 0 .33.05.47.14l7 4a1 1 0 0 1 .53.88v4.97c0 4.74-3.04 8.84-7.55 10.2a1.7 1.7 0 0 1-.9 0C7.04 21.33 4 17.23 4 12.49V7.52a1 1 0 0 1 .53-.88l7-4A.96.96 0 0 1 12 2.5Zm3.03 7.97a.75.75 0 1 0-1.06-1.06l-2.72 2.72-1.22-1.22a.75.75 0 0 0-1.06 1.06l1.75 1.75a.75.75 0 0 0 1.06 0l3.25-3.25Z" }) }));
const ClockIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm.75 4.5a.75.75 0 0 0-1.5 0V12c0 .2.08.39.22.53l3 3a.75.75 0 1 0 1.06-1.06l-2.78-2.78V7.5Z" }) }));
const SparkIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M11.54 2.77a.75.75 0 0 1 1.42 0l1.05 2.9c.11.32.36.56.68.68l2.9 1.05a.75.75 0 0 1 0 1.42l-2.9 1.05a1.12 1.12 0 0 0-.68.68l-1.05 2.9a.75.75 0 0 1-1.42 0l-1.05-2.9a1.12 1.12 0 0 0-.68-.68L6.9 8.82a.75.75 0 0 1 0-1.42l2.9-1.05c.32-.12.56-.36.68-.68l1.05-2.9Zm-6.26 11.5a.75.75 0 0 1 1.4 0l.44 1.22c.06.17.2.31.37.37l1.22.44a.75.75 0 0 1 0 1.4l-1.22.44a.62.62 0 0 0-.37.37l-.44 1.22a.75.75 0 0 1-1.4 0l-.44-1.22a.62.62 0 0 0-.37-.37l-1.22-.44a.75.75 0 0 1 0-1.4l1.22-.44a.62.62 0 0 0 .37-.37l.44-1.22Zm12 3a.75.75 0 0 1 1.4 0l.34.95c.05.14.16.25.3.3l.95.34a.75.75 0 0 1 0 1.4l-.95.34a.5.5 0 0 0-.3.3l-.34.95a.75.75 0 0 1-1.4 0l-.34-.95a.5.5 0 0 0-.3-.3l-.95-.34a.75.75 0 0 1 0-1.4l.95-.34a.5.5 0 0 0 .3-.3l.34-.95Z" }) }));
const ServerIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M4.75 4A2.75 2.75 0 0 0 2 6.75v3.5A2.75 2.75 0 0 0 4.75 13h14.5A2.75 2.75 0 0 0 22 10.25v-3.5A2.75 2.75 0 0 0 19.25 4H4.75Zm0 7A2.75 2.75 0 0 0 2 13.75v3.5A2.75 2.75 0 0 0 4.75 20h14.5A2.75 2.75 0 0 0 22 17.25v-3.5A2.75 2.75 0 0 0 19.25 11H4.75Zm1.5-4a.75.75 0 0 0 0 1.5h2a.75.75 0 0 0 0-1.5h-2Zm0 7a.75.75 0 0 0 0 1.5h2a.75.75 0 0 0 0-1.5h-2Z" }) }));
const BookIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-5 w-5 fill-current", children: _jsx("path", { d: "M5.5 4A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20H19a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1.25A2.75 2.75 0 0 0 15 2.25H6.25A2.25 2.25 0 0 0 4 4.5V18h-.5A1.5 1.5 0 0 1 2 16.5V6.5A3.5 3.5 0 0 1 5.5 3H15a.75.75 0 0 1 0 1.5H5.5ZM6.25 4.5a.75.75 0 0 1 .75-.75H15A1.25 1.25 0 0 1 16.25 5v13H6.25A.75.75 0 0 1 5.5 17.25V4.5h.75Zm2.25 3a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5H9.25a.75.75 0 0 1-.75-.75Zm0 3a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5H9.25a.75.75 0 0 1-.75-.75Z" }) }));
const ACCESS_CHECK_TIMEOUT_MS = 10_000;
const AccessStatusGate = ({ loadingLabel, timeoutLabel, }) => {
    const [timedOut, setTimedOut] = useState(false);
    useEffect(() => {
        const timeout = window.setTimeout(() => setTimedOut(true), ACCESS_CHECK_TIMEOUT_MS);
        return () => window.clearTimeout(timeout);
    }, []);
    if (!timedOut) {
        return (_jsx("div", { className: "flex min-h-screen items-center justify-center", children: _jsx("div", { className: "rounded-2xl border border-surface-200 bg-white px-5 py-3 text-center text-lg font-medium text-ink-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300", children: loadingLabel }) }));
    }
    return (_jsx("div", { className: "flex min-h-screen items-center justify-center px-4", children: _jsxs("div", { className: "w-full max-w-xl rounded-2xl border border-amber-200 bg-white p-5 text-center text-ink-700 shadow-soft dark:border-amber-800/40 dark:bg-slate-900 dark:text-slate-200", children: [_jsx("h2", { className: "text-lg font-semibold text-ink-900 dark:text-white", children: "Temporarily unavailable" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: timeoutLabel }), _jsx("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: "The service may be under maintenance. Please try again later." }), _jsxs("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: ["Backend target: ", _jsx("span", { className: "font-semibold", children: API_URL })] }), _jsxs("div", { className: "mt-4 flex flex-wrap items-center justify-center gap-2", children: [_jsx("button", { type: "button", className: "rounded-xl bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-600", onClick: () => window.location.reload(), children: "Retry" }), _jsx("button", { type: "button", className: "rounded-xl border border-surface-300 px-3 py-1.5 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", onClick: () => window.location.assign("/login"), children: "Go to sign in" })] })] }) }));
};
const RequireAuth = ({ children }) => {
    const { data, isLoading } = useIsAuthenticated();
    if (isLoading) {
        return (_jsx(AccessStatusGate, { loadingLabel: "Checking access...", timeoutLabel: "We could not confirm your session in time." }));
    }
    if (!data?.authenticated) {
        return _jsx(Navigate, { to: "/login", replace: true });
    }
    return _jsx(_Fragment, { children: children });
};
const RequirePermission = ({ children, resource, action, }) => {
    const { data: auth, isLoading: authLoading } = useIsAuthenticated();
    const { data, isLoading } = useCan({ resource, action });
    if (authLoading) {
        return (_jsx(AccessStatusGate, { loadingLabel: "Checking session...", timeoutLabel: "We could not verify your sign-in state in time." }));
    }
    if (!auth?.authenticated) {
        return _jsx(Navigate, { to: "/login", replace: true });
    }
    if (isLoading) {
        return (_jsx(AccessStatusGate, { loadingLabel: "Checking access...", timeoutLabel: "We could not verify your permissions in time." }));
    }
    if (!data?.can) {
        return _jsx(Navigate, { to: "/", replace: true });
    }
    return _jsx(_Fragment, { children: children });
};
const AuthCatchAll = () => {
    const { data, isLoading } = useIsAuthenticated();
    if (isLoading) {
        return (_jsx(AccessStatusGate, { loadingLabel: "Checking access...", timeoutLabel: "We could not confirm your access route in time." }));
    }
    return data?.authenticated ? _jsx(CatchAllNavigate, { to: "/" }) : _jsx(CatchAllNavigate, { to: "/login" });
};
const sidebarLinkClass = ({ isActive, isCollapsed, }) => [
    "flex items-center rounded-xl py-2 text-sm font-medium transition",
    isCollapsed ? "justify-center px-2" : "gap-2 px-3",
    isActive
        ? "text-white shadow-float"
        : "text-ink-600 hover:bg-surface-100 hover:text-ink-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
].join(" ");
const corePluginPaths = new Set(["/", "/workflows", "/logs"]);
const isAuxiliaryPluginRoute = (path) => /\/(settings|info)$/.test(path);
const SIDEBAR_COLLAPSED_KEY = "admin_sidebar_collapsed";
const SIDEBAR_SECTION_STATE_KEY = "admin_sidebar_section_state";
const runtimeEnv = import.meta.env;
const envFlagEnabled = (value) => {
    if (!value) {
        return false;
    }
    const normalized = value.trim().toLowerCase();
    return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
};
const manualTestingDocsEnabled = envFlagEnabled(runtimeEnv?.VITE_ENABLE_MANUAL_TEST_DOCS);
const aiTestingDocsEnabled = manualTestingDocsEnabled && envFlagEnabled(runtimeEnv?.VITE_QA_RUNNER_AI_ENABLED);
const PINNED_NAV_KEY = "admin_sidebar_pins";
const SIDEBAR_OVERFLOW_KEY = "admin_sidebar_overflow";
const OVERFLOW_VISIBLE_COUNT = 6;
const MAX_PINNED_ITEMS = 6;
const getPluginNavMeta = (plugin) => {
    const id = plugin.id;
    if (id.includes("discovery-studio"))
        return { section: "Studios", icon: _jsx(SparkIcon, {}) };
    if (id.includes("rag"))
        return { section: "Data", icon: _jsx(SparkIcon, {}) };
    if (id.includes("database-explorer"))
        return { section: "Data", icon: _jsx(ServerIcon, {}) };
    if (id.includes("ai-workflow"))
        return { section: "Automation", icon: _jsx(WorkflowsIcon, {}) };
    if (id.includes("campaign"))
        return { section: "Automation", icon: _jsx(WorkflowsIcon, {}) };
    if (id.includes("incident"))
        return { section: "Operations", icon: _jsx(DashboardIcon, {}) };
    if (id.includes("approval"))
        return { section: "Governance", icon: _jsx(RbacIcon, {}) };
    if (id.includes("policy"))
        return { section: "Governance", icon: _jsx(ShieldIcon, {}) };
    if (id.includes("queue"))
        return { section: "Operations", icon: _jsx(WorkflowsIcon, {}) };
    if (id.includes("cron"))
        return { section: "Operations", icon: _jsx(ClockIcon, {}) };
    if (id.includes("change"))
        return { section: "Operations", icon: _jsx(SettingsIcon, {}) };
    if (id.includes("webhook"))
        return { section: "Integrations", icon: _jsx(PlugIcon, {}) };
    if (id.includes("notification"))
        return { section: "Operations", icon: _jsx(BellIcon, {}) };
    if (id.includes("retention"))
        return { section: "Governance", icon: _jsx(LogsIcon, {}) };
    if (id.includes("compliance"))
        return { section: "Governance", icon: _jsx(ShieldIcon, {}) };
    if (id.includes("credential"))
        return { section: "Tools", icon: _jsx(RbacIcon, {}) };
    if (id.includes("tenant"))
        return { section: "Governance", icon: _jsx(SystemIcon, {}) };
    if (id.includes("integration"))
        return { section: "Integrations", icon: _jsx(PlugIcon, {}) };
    if (id.includes("api-gateway"))
        return { section: "Integrations", icon: _jsx(PlugIcon, {}) };
    if (id.includes("workflow-interop"))
        return { section: "Integrations", icon: _jsx(PlugIcon, {}) };
    if (id.includes("email-provider"))
        return { section: "Tools", icon: _jsx(SettingsIcon, {}) };
    if (id.includes("qa"))
        return { section: "Tools", icon: _jsx(SettingsIcon, {}) };
    if (id.includes("pdf"))
        return { section: "Reporting", icon: _jsx(LogsIcon, {}) };
    if (id.includes("automations"))
        return { section: "Integrations", icon: _jsx(ServerIcon, {}) };
    return { section: "Automation", icon: _jsx(ServerIcon, {}) };
};
const navSectionOrder = [
    "Core",
    "Studios",
    "Automation",
    "Operations",
    "Governance",
    "Integrations",
    "Data",
    "Tools",
    "Reporting",
];
const AppShell = ({ children, activePlugins, branding, }) => {
    const session = getSession();
    const { mutate: logout } = useLogout();
    const { data: canAdmin } = useCan({ resource: "admin", action: "list" });
    const { data: canUsersList } = useCan({ resource: "users", action: "list" });
    const { data: canRbac } = useCan({ resource: "rbac.roles", action: "list" });
    const { data: canLogs } = useCan({ resource: "logs", action: "list" });
    const { data: canNotifications } = useCan({ resource: "notifications", action: "list" });
    const location = useLocation();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        try {
            return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
        }
        catch {
            return false;
        }
    });
    const [collapsedSections, setCollapsedSections] = useState(() => {
        try {
            const raw = window.localStorage.getItem(SIDEBAR_SECTION_STATE_KEY);
            if (!raw) {
                return {};
            }
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === "object" ? parsed : {};
        }
        catch {
            return {};
        }
    });
    const [pinnedItems, setPinnedItems] = useState(() => {
        try {
            const raw = window.localStorage.getItem(PINNED_NAV_KEY);
            if (!raw) {
                return [];
            }
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                return [];
            }
            return parsed.filter((item) => typeof item?.to === "string" && typeof item?.label === "string");
        }
        catch {
            return [];
        }
    });
    const [expandedOverflowSections, setExpandedOverflowSections] = useState(() => {
        try {
            const raw = window.localStorage.getItem(SIDEBAR_OVERFLOW_KEY);
            if (!raw) {
                return {};
            }
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === "object" ? parsed : {};
        }
        catch {
            return {};
        }
    });
    const environment = import.meta.env.MODE ?? "development";
    const [notificationBadgeCount, setNotificationBadgeCount] = useState(0);
    const themeStyle = useMemo(() => buildThemeStyle(branding), [branding]);
    useEffect(() => {
        const root = document.documentElement;
        for (const [key, value] of Object.entries(themeStyle)) {
            root.style.setProperty(key, String(value));
        }
        return () => {
            for (const key of Object.keys(themeStyle)) {
                root.style.removeProperty(key);
            }
        };
    }, [themeStyle]);
    useEffect(() => {
        try {
            window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? "1" : "0");
        }
        catch {
            // Ignore storage errors in restricted environments.
        }
    }, [sidebarCollapsed]);
    useEffect(() => {
        try {
            window.localStorage.setItem(SIDEBAR_SECTION_STATE_KEY, JSON.stringify(collapsedSections));
        }
        catch {
            // Ignore storage errors in restricted environments.
        }
    }, [collapsedSections]);
    useEffect(() => {
        try {
            window.localStorage.setItem(PINNED_NAV_KEY, JSON.stringify(pinnedItems));
        }
        catch {
            // Ignore storage errors in restricted environments.
        }
    }, [pinnedItems]);
    useEffect(() => {
        try {
            window.localStorage.setItem(SIDEBAR_OVERFLOW_KEY, JSON.stringify(expandedOverflowSections));
        }
        catch {
            // Ignore storage errors in restricted environments.
        }
    }, [expandedOverflowSections]);
    const coreNavItems = useMemo(() => [
        { label: branding.navLabels.dashboard, to: "/", icon: _jsx(DashboardIcon, {}) },
        { label: branding.navLabels.workflows, to: "/workflows", icon: _jsx(WorkflowsIcon, {}) },
    ], [branding.navLabels.dashboard, branding.navLabels.workflows]);
    const pinItem = (item) => {
        setPinnedItems((prev) => {
            if (prev.some((pinned) => pinned.to === item.to)) {
                return prev;
            }
            if (prev.length >= MAX_PINNED_ITEMS) {
                return prev;
            }
            return [...prev, { label: item.label, to: item.to }];
        });
    };
    const unpinItem = (item) => {
        setPinnedItems((prev) => prev.filter((pinned) => pinned.to !== item.to));
    };
    const isPinned = (item) => pinnedItems.some((pinned) => pinned.to === item.to);
    const toggleOverflow = (sectionTitle) => {
        setExpandedOverflowSections((prev) => ({ ...prev, [sectionTitle]: !prev[sectionTitle] }));
    };
    const notificationsRoute = useMemo(() => activePlugins.find((plugin) => plugin.id.includes("notification"))?.route.path ?? "/plugins/notifications", [activePlugins]);
    const pluginNavSections = useMemo(() => {
        const sections = new Map();
        const sortedPlugins = [...activePlugins]
            .filter((plugin) => !corePluginPaths.has(plugin.route.path))
            .filter((plugin) => !isAuxiliaryPluginRoute(plugin.route.path))
            .filter((plugin) => !plugin.route.path.includes(":"))
            .sort((a, b) => a.name.localeCompare(b.name));
        for (const plugin of sortedPlugins) {
            const { section, icon } = getPluginNavMeta(plugin);
            const list = sections.get(section) ?? [];
            list.push({
                label: plugin.name,
                to: plugin.route.path,
                icon,
            });
            sections.set(section, list);
        }
        return Array.from(sections.entries())
            .sort(([a], [b]) => {
            const indexA = navSectionOrder.indexOf(a);
            const indexB = navSectionOrder.indexOf(b);
            if (indexA === -1 && indexB === -1)
                return a.localeCompare(b);
            if (indexA === -1)
                return 1;
            if (indexB === -1)
                return -1;
            return indexA - indexB;
        })
            .map(([title, items]) => ({
            title,
            items: items.sort((left, right) => left.label.localeCompare(right.label)),
        }));
    }, [activePlugins]);
    const pinnedNavSection = useMemo(() => {
        if (pinnedItems.length === 0) {
            return null;
        }
        const allItems = [...coreNavItems, ...pluginNavSections.flatMap((section) => section.items)];
        const resolved = pinnedItems
            .map((pinned) => allItems.find((item) => item.to === pinned.to) ?? { ...pinned, icon: _jsx(StarIcon, {}) })
            .filter(Boolean);
        return { title: "Pinned", items: resolved };
    }, [pinnedItems, coreNavItems, pluginNavSections]);
    const moduleNavSections = useMemo(() => [
        ...(pinnedNavSection ? [pinnedNavSection] : []),
        { title: "Core", items: coreNavItems },
        ...pluginNavSections,
    ], [coreNavItems, pluginNavSections, pinnedNavSection]);
    const adminNavItems = useMemo(() => {
        const items = [
            { label: branding.navLabels.settings, to: "/settings", icon: _jsx(SettingsIcon, {}) },
            { label: "System", to: "/system", icon: _jsx(SystemIcon, {}) },
            ...(canLogs?.can ? [{ label: branding.navLabels.logs, to: "/logs", icon: _jsx(LogsIcon, {}) }] : []),
            { label: branding.navLabels.authDiagnostics, to: "/admin/auth-diagnostics", icon: _jsx(SettingsIcon, {}) },
        ];
        if (canAdmin?.can) {
            items.push({ label: branding.navLabels.admin, to: "/admin", icon: _jsx(AdminIcon, {}) });
        }
        if (canUsersList?.can) {
            items.push({ label: branding.navLabels.users, to: "/admin/users", icon: _jsx(AdminIcon, {}) });
        }
        if (canRbac?.can) {
            items.push({ label: branding.navLabels.rbac, to: "/admin/rbac", icon: _jsx(RbacIcon, {}) });
            items.push({ label: branding.navLabels.rbacAudit, to: "/admin/rbac/audit", icon: _jsx(LogsIcon, {}) });
        }
        return items;
    }, [
        branding.navLabels.admin,
        branding.navLabels.authDiagnostics,
        branding.navLabels.users,
        branding.navLabels.rbac,
        branding.navLabels.rbacAudit,
        branding.navLabels.settings,
        canAdmin?.can,
        canUsersList?.can,
        canRbac?.can,
    ]);
    const pageTitle = useMemo(() => {
        const staticTitles = {
            "/": branding.navLabels.dashboard,
            "/workflows": branding.navLabels.workflows,
            "/logs": branding.navLabels.logs,
            "/settings": branding.navLabels.settings,
            "/system": "System",
            "/system/health": "System Health",
            "/system/plugins": "System Plugins",
            "/system/config": "System Config",
            "/admin": branding.navLabels.admin,
            "/admin/users": branding.navLabels.users,
            "/admin/rbac": branding.navLabels.rbac,
            "/admin/rbac/users": "RBAC User Assignments",
            "/admin/rbac/files": "RBAC File Access",
            "/admin/rbac/audit": branding.navLabels.rbacAudit,
            "/admin/auth-diagnostics": branding.navLabels.authDiagnostics,
            "/stakeholder-docs": "Stakeholder Docs",
            "/developer-docs": "Developer Docs",
            "/developer-docs/examples": "Developer Examples",
            "/manual-testing": "Manual Testing",
            "/ai-testing": "AI Testing",
            "/settings/rbac": branding.navLabels.rbac,
            "/settings/rbac/users": "RBAC User Assignments",
            "/settings/rbac/files": "RBAC File Access",
            "/settings/rbac/audit": branding.navLabels.rbacAudit,
        };
        if (staticTitles[location.pathname]) {
            return staticTitles[location.pathname];
        }
        const plugin = activePlugins.find((item) => Boolean(matchPath({ path: item.route.path, end: true }, location.pathname)));
        return plugin?.name ?? "Operations";
    }, [
        activePlugins,
        branding.navLabels.admin,
        branding.navLabels.authDiagnostics,
        branding.navLabels.dashboard,
        branding.navLabels.logs,
        branding.navLabels.users,
        branding.navLabels.rbac,
        branding.navLabels.rbacAudit,
        branding.navLabels.settings,
        branding.navLabels.workflows,
        location.pathname,
    ]);
    useEffect(() => {
        document.title = `${branding.appName} · ${pageTitle}`;
    }, [branding.appName, pageTitle]);
    useEffect(() => {
        if (sidebarOpen) {
            setSidebarOpen(false);
        }
        // Close mobile sidebar whenever route changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname]);
    useEffect(() => {
        if (!canNotifications?.can) {
            setNotificationBadgeCount(0);
            return;
        }
        let cancelled = false;
        const loadNotificationBadge = async () => {
            const response = await apiFetch(`${API_URL}/plugin/notifications/deliveries/unread-count`);
            if (!response.ok) {
                return;
            }
            const payload = (await response.json());
            if (cancelled) {
                return;
            }
            setNotificationBadgeCount(Number(payload.data?.unreadCount ?? 0));
        };
        void loadNotificationBadge().catch(() => setNotificationBadgeCount(0));
        const timer = window.setInterval(() => {
            void loadNotificationBadge().catch(() => setNotificationBadgeCount(0));
        }, 20_000);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [canNotifications?.can]);
    return (_jsxs("div", { className: "min-h-screen bg-surface-50 dark:bg-slate-950", children: [_jsx("aside", { className: [
                    "fixed inset-y-0 left-0 z-40 w-72 border-r border-surface-200 bg-white/95 p-4 shadow-lg transition-transform dark:border-slate-800 dark:bg-slate-900/95 md:translate-x-0",
                    sidebarCollapsed ? "md:w-20" : "md:w-72",
                    sidebarOpen ? "translate-x-0" : "-translate-x-full",
                ].join(" "), children: _jsxs("div", { className: "flex h-full flex-col", children: [_jsxs("div", { className: ["mb-4 flex items-center", sidebarCollapsed ? "justify-center px-0" : "justify-between px-2"].join(" "), children: [sidebarCollapsed ? (branding.logoUrl ? (_jsx("img", { src: branding.logoUrl, alt: branding.appName, className: "h-8 w-8 rounded-md object-cover" })) : (_jsx("p", { className: "text-xl font-bold text-ink-900 dark:text-white", title: branding.appName, children: branding.appName.slice(0, 2).toUpperCase() }))) : (_jsxs("div", { children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Template" }), _jsxs("div", { className: "mt-1 flex items-center gap-2", children: [branding.logoUrl ? (_jsx("img", { src: branding.logoUrl, alt: branding.appName, className: "h-7 w-7 rounded-md object-cover" })) : null, _jsx("p", { className: "text-xl font-bold text-ink-900 dark:text-white", children: branding.appName })] })] })), _jsx("button", { type: "button", className: "hidden rounded-lg border border-surface-200 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 md:inline-flex", onClick: () => setSidebarCollapsed((prev) => !prev), title: sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar", children: sidebarCollapsed ? ">" : "<" })] }), _jsxs("div", { className: "mt-3 flex-1 space-y-6 overflow-y-auto", children: [moduleNavSections.map((section) => (_jsxs("div", { children: [!sidebarCollapsed ? (_jsxs("button", { type: "button", onClick: () => setCollapsedSections((prev) => ({
                                                ...prev,
                                                [section.title]: !prev[section.title],
                                            })), className: "flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide text-ink-500 hover:bg-surface-100 dark:text-slate-400 dark:hover:bg-slate-800", children: [_jsx("span", { children: section.title }), _jsx("span", { children: collapsedSections[section.title] ? "+" : "-" })] })) : null, sidebarCollapsed || !collapsedSections[section.title] ? (_jsxs("nav", { className: "mt-2 space-y-1", children: [(expandedOverflowSections[section.title]
                                                    ? section.items
                                                    : section.items.slice(0, OVERFLOW_VISIBLE_COUNT)).map((item) => {
                                                    const pinned = isPinned(item);
                                                    return (_jsxs("div", { className: "group flex items-center gap-1", children: [_jsxs(NavLink, { to: item.to, className: (state) => `${sidebarLinkClass({ isActive: state.isActive, isCollapsed: sidebarCollapsed })} flex-1`, style: ({ isActive }) => (isActive ? { backgroundColor: "var(--brand-primary)" } : undefined), end: item.to === "/", onClick: () => setSidebarOpen(false), title: item.label, children: [item.icon, !sidebarCollapsed ? _jsx("span", { children: item.label }) : null] }), !sidebarCollapsed ? (_jsx("button", { type: "button", className: "rounded-lg px-2 py-1 text-ink-500 hover:bg-surface-100 hover:text-ink-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white", title: pinned ? "Unpin" : "Pin", onClick: (event) => {
                                                                    event.preventDefault();
                                                                    event.stopPropagation();
                                                                    if (pinned) {
                                                                        unpinItem(item);
                                                                    }
                                                                    else {
                                                                        pinItem(item);
                                                                    }
                                                                }, children: _jsx(StarIcon, { filled: pinned }) })) : null] }, item.to));
                                                }), section.items.length > OVERFLOW_VISIBLE_COUNT ? (_jsx("button", { type: "button", onClick: () => toggleOverflow(section.title), className: "mt-1 w-full rounded-lg px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide text-ink-500 hover:bg-surface-100 dark:text-slate-400 dark:hover:bg-slate-800", children: expandedOverflowSections[section.title]
                                                        ? "Show less"
                                                        : `Show ${section.items.length - OVERFLOW_VISIBLE_COUNT} more` })) : null] })) : null, section.title === "Pinned" && !sidebarCollapsed && pinnedItems.length > 0 ? (_jsx("button", { type: "button", onClick: () => setPinnedItems([]), className: "mt-2 w-full rounded-lg px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide text-ink-500 hover:bg-surface-100 dark:text-slate-400 dark:hover:bg-slate-800", children: "Reset pins" })) : null] }, section.title))), _jsxs("div", { children: [!sidebarCollapsed ? (_jsxs("button", { type: "button", onClick: () => setCollapsedSections((prev) => ({
                                                ...prev,
                                                Administration: !prev.Administration,
                                            })), className: "flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide text-ink-500 hover:bg-surface-100 dark:text-slate-400 dark:hover:bg-slate-800", children: [_jsx("span", { children: "Administration" }), _jsx("span", { children: collapsedSections.Administration ? "+" : "-" })] })) : null, sidebarCollapsed || !collapsedSections.Administration ? (_jsx("nav", { className: "mt-2 space-y-1", children: adminNavItems.map((item) => (_jsxs(NavLink, { to: item.to, className: (state) => sidebarLinkClass({ isActive: state.isActive, isCollapsed: sidebarCollapsed }), style: ({ isActive }) => (isActive ? { backgroundColor: "var(--brand-primary)" } : undefined), onClick: () => setSidebarOpen(false), title: item.label, children: [item.icon, !sidebarCollapsed ? _jsx("span", { children: item.label }) : null] }, item.to))) })) : null] }), _jsxs("div", { children: [!sidebarCollapsed ? (_jsx("p", { className: "px-2 py-1 text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Documentation" })) : null, _jsxs("nav", { className: "mt-2 space-y-1", children: [_jsxs(NavLink, { to: "/developer-docs", className: (state) => sidebarLinkClass({ isActive: state.isActive, isCollapsed: sidebarCollapsed }), style: ({ isActive }) => (isActive ? { backgroundColor: "var(--brand-primary)" } : undefined), onClick: () => setSidebarOpen(false), title: "Developer Docs", children: [_jsx(BookIcon, {}), !sidebarCollapsed ? _jsx("span", { children: "Developer Docs" }) : null] }), _jsxs(NavLink, { to: "/developer-docs/examples", className: (state) => sidebarLinkClass({ isActive: state.isActive, isCollapsed: sidebarCollapsed }), style: ({ isActive }) => (isActive ? { backgroundColor: "var(--brand-primary)" } : undefined), onClick: () => setSidebarOpen(false), title: "Developer Examples", children: [_jsx(BookIcon, {}), !sidebarCollapsed ? _jsx("span", { children: "Developer Examples" }) : null] }), _jsxs(NavLink, { to: "/stakeholder-docs", className: (state) => sidebarLinkClass({ isActive: state.isActive, isCollapsed: sidebarCollapsed }), style: ({ isActive }) => (isActive ? { backgroundColor: "var(--brand-primary)" } : undefined), onClick: () => setSidebarOpen(false), title: "Stakeholder Docs", children: [_jsx(BookIcon, {}), !sidebarCollapsed ? _jsx("span", { children: "Stakeholder Docs" }) : null] })] })] })] }), _jsxs("div", { className: ["mt-4 border-t border-surface-200 pt-4 dark:border-slate-800", sidebarCollapsed ? "px-0 text-center" : "px-2"].join(" "), children: [!sidebarCollapsed ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: "Signed in as" }), _jsx("p", { className: "mt-1 text-sm font-semibold text-ink-900 dark:text-white", children: session?.user.name }), _jsx("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: session?.user.email })] })) : null, _jsx("p", { className: ["mt-2 inline-flex rounded-full bg-surface-100 py-1 text-xs font-semibold text-ink-600 dark:bg-slate-800 dark:text-slate-300", sidebarCollapsed ? "px-2" : "px-2.5"].join(" "), title: `Environment: ${environment}`, children: sidebarCollapsed ? environment.slice(0, 3).toUpperCase() : environment })] })] }) }), sidebarOpen ? (_jsx("button", { type: "button", "aria-label": "Close sidebar", className: "fixed inset-0 z-30 bg-black/35 md:hidden", onClick: () => setSidebarOpen(false) })) : null, _jsxs("div", { className: sidebarCollapsed ? "md:pl-20" : "md:pl-72", children: [_jsx("header", { className: "sticky top-0 z-20 border-b border-surface-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90", children: _jsxs("div", { className: "flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8", children: [_jsxs("div", { className: "flex min-w-0 items-center gap-3", children: [_jsx("button", { type: "button", className: "hidden rounded-xl border border-surface-200 px-2 py-1 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 md:inline-flex", onClick: () => setSidebarCollapsed((prev) => !prev), title: sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar", children: sidebarCollapsed ? "Expand" : "Collapse" }), _jsx("button", { type: "button", className: "inline-flex rounded-xl border border-surface-200 px-2 py-1 text-sm font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200 md:hidden", onClick: () => setSidebarOpen(true), children: "Menu" }), _jsxs("div", { className: "min-w-0", children: [_jsxs("p", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: ["Home / ", pageTitle] }), _jsx("h1", { className: "truncate text-lg font-semibold text-ink-900 dark:text-white", children: pageTitle })] })] }), _jsxs("div", { className: "flex items-center gap-2 sm:gap-3", children: [_jsx("input", { type: "search", placeholder: "Search modules, logs, settings...", className: "hidden w-72 rounded-xl border border-surface-200 bg-white px-3 py-1.5 text-sm text-ink-900 focus:border-brand-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white lg:block" }), canNotifications?.can ? (_jsxs(NavLink, { to: notificationsRoute, className: "relative inline-flex cursor-pointer items-center rounded-xl border border-surface-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-800 transition hover:border-brand-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", title: "Notification Center", children: [_jsx(BellIcon, {}), notificationBadgeCount > 0 ? (_jsx("span", { className: "absolute -right-1.5 -top-1.5 inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white", children: notificationBadgeCount > 99 ? "99+" : notificationBadgeCount })) : null] })) : null, _jsx(ThemeToggle, {}), _jsx("button", { type: "button", onClick: () => logout(), className: "inline-flex items-center rounded-xl border border-surface-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-800 transition hover:border-brand-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Logout" })] })] }) }), _jsx("main", { className: "mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8", children: children })] })] }));
};
const DiscoveryClientShell = ({ children, branding, mode = "admin", inviteToken, showLogout = true, }) => {
    const { mutate: logout } = useLogout();
    const navigate = useNavigate();
    const session = getSession();
    const themeStyle = useMemo(() => buildThemeStyle(branding), [branding]);
    useEffect(() => {
        const root = document.documentElement;
        for (const [key, value] of Object.entries(themeStyle)) {
            root.style.setProperty(key, String(value));
        }
        return () => {
            for (const key of Object.keys(themeStyle)) {
                root.style.removeProperty(key);
            }
        };
    }, [themeStyle]);
    const handleDiscoveryLogout = async () => {
        if (!inviteToken) {
            navigate("/discovery/logout");
            return;
        }
        const key = `discovery_access_${inviteToken}`;
        const accessToken = localStorage.getItem(key);
        localStorage.removeItem(key);
        if (accessToken) {
            await apiFetch(`${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/logout`, {
                method: "POST",
                headers: {
                    "x-discovery-access-token": accessToken,
                },
            }).catch(() => undefined);
        }
        navigate(`/discovery/invite/${inviteToken}/logout`);
    };
    return (_jsxs("div", { className: "min-h-screen bg-surface-50 dark:bg-slate-950", children: [_jsx("header", { className: "border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900", children: _jsxs("div", { className: "mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white font-semibold", children: "DS" }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-slate-900 dark:text-white", children: branding.appName || "Discovery Studio" }), _jsx("p", { className: "text-xs text-slate-500 dark:text-slate-400", children: "Client Discovery Portal" })] })] }), _jsxs("div", { className: "flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400", children: [session?.user?.email ? (_jsxs("span", { className: "flex items-center gap-2", children: [_jsx("span", { className: "text-xs uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500", children: "Signed in as" }), _jsx("span", { className: "truncate max-w-[220px] text-slate-700 dark:text-slate-200", children: session.user.email })] })) : null, _jsx(Link, { to: "/discovery/privacy", className: "rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200", "data-testid": "discovery-privacy-link", children: "Privacy" }), _jsx(ThemeToggle, {}), showLogout ? (_jsx("button", { className: "rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200", onClick: () => (mode === "invite" ? handleDiscoveryLogout() : logout()), "data-testid": "discovery-logout-button", children: "Sign out" })) : null] })] }) }), _jsx("main", { children: children })] }));
};
const DiscoveryInviteRoute = ({ branding, allowClientSessionCreation, verificationCodeLength, }) => {
    const params = useParams();
    const token = params.token;
    if (!token) {
        return _jsx(Navigate, { to: "/login", replace: true });
    }
    return (_jsx(DiscoveryClientShell, { branding: branding, mode: "invite", inviteToken: token, children: _jsx(DiscoveryStudioPage, { variant: "client", inviteToken: token, allowClientSessionCreation: allowClientSessionCreation, verificationCodeLength: verificationCodeLength }) }));
};
const DiscoveryPrivacyRoute = ({ branding }) => (_jsx(DiscoveryClientShell, { branding: branding, mode: "invite", showLogout: false, children: _jsx(DiscoveryPrivacyPage, {}) }));
const DiscoveryLogoutRoute = ({ branding }) => (_jsx(DiscoveryClientShell, { branding: branding, mode: "invite", showLogout: false, children: _jsx(DiscoveryLogoutPage, {}) }));
export const App = () => {
    const { pushLog } = useLogStore();
    const location = useLocation();
    const [runtimeConfig, setRuntimeConfig] = useState(null);
    const [pluginStatuses, setPluginStatuses] = useState({});
    const onLog = (entry) => {
        pushLog(entry);
    };
    const activePlugins = getActivePlugins(pluginStatuses);
    const allPlugins = getAllPlugins(pluginStatuses);
    const branding = runtimeConfig?.branding ?? defaultBranding;
    const allowClientSessionCreation = runtimeConfig?.discovery?.allowClientSessionCreation ?? false;
    const inviteVerificationCodeLength = runtimeConfig?.discovery?.verificationCodeLength;
    useEffect(() => {
        void fetchPublicRuntimeConfig()
            .then((config) => setRuntimeConfig(config))
            .catch(() => setRuntimeConfig(null));
    }, []);
    useEffect(() => {
        if (location.pathname === "/login") {
            return;
        }
        if (!getSession()?.user) {
            return;
        }
        if (forcePluginsActive) {
            setPluginStatuses({});
            return;
        }
        void apiFetch(`${API_URL}/plugins/status`)
            .then(async (response) => {
            if (!response.ok) {
                throw new Error("Failed to load plugin statuses");
            }
            return (await response.json());
        })
            .then((payload) => setPluginStatuses(payload.statuses ?? {}))
            .catch(() => setPluginStatuses({}));
    }, [location.pathname]);
    const updatePluginStatus = async (pluginId, status) => {
        const response = await apiFetch(`${API_URL}/plugins/status/${encodeURIComponent(pluginId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status }),
        });
        if (!response.ok) {
            const payload = (await response.json().catch(() => ({})));
            throw new Error(payload.error ?? "Failed to update plugin status");
        }
        const payload = (await response.json());
        setPluginStatuses(payload.statuses ?? {});
    };
    return (_jsxs(Refine, { routerProvider: routerBindings, dataProvider: buildDataProvider(onLog), authProvider: buildAuthProvider(onLog), accessControlProvider: accessControlProvider, resources: activePlugins
            .map((plugin) => plugin.resource)
            .filter((resource) => Boolean(resource)), options: {
            syncWithLocation: true,
            warnWhenUnsavedChanges: true,
        }, children: [_jsxs(Routes, { children: [_jsx(Route, { path: "/login", element: _jsx(LoginPage, {}) }), _jsx(Route, { path: "/reset-password", element: _jsx(PasswordResetPage, {}) }), _jsx(Route, { path: "/discovery/privacy", element: _jsx(DiscoveryPrivacyRoute, { branding: branding }) }), _jsx(Route, { path: "/discovery/invite/:token/logout", element: _jsx(DiscoveryLogoutRoute, { branding: branding }) }), _jsx(Route, { path: "/discovery/logout", element: _jsx(DiscoveryLogoutRoute, { branding: branding }) }), _jsx(Route, { path: "/discovery/*", element: _jsx(RequirePermission, { resource: "discovery", action: "list", children: _jsx(DiscoveryClientShell, { branding: branding, mode: "admin", children: _jsx(DiscoveryStudioPage, { variant: "client" }) }) }) }), _jsx(Route, { path: "/discovery/invite/:token", element: _jsx(DiscoveryInviteRoute, { branding: branding, allowClientSessionCreation: allowClientSessionCreation, verificationCodeLength: inviteVerificationCodeLength }) }), _jsx(Route, { path: "/settings", element: _jsx(RequirePermission, { resource: "settings", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(SettingsPage, {}) }) }) }), _jsx(Route, { path: "/settings/rbac", element: _jsx(RequirePermission, { resource: "rbac.roles", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacPage, {}) }) }) }), _jsx(Route, { path: "/settings/rbac/users", element: _jsx(RequirePermission, { resource: "rbac.permissions", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacPage, {}) }) }) }), _jsx(Route, { path: "/settings/rbac/files", element: _jsx(RequirePermission, { resource: "files", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacPage, {}) }) }) }), _jsx(Route, { path: "/settings/rbac/audit", element: _jsx(RequirePermission, { resource: "rbac.permissions", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacAuditPage, {}) }) }) }), _jsx(Route, { path: "/system", element: _jsx(RequirePermission, { resource: "settings", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(SystemPage, { allPlugins: allPlugins, onUpdatePluginStatus: updatePluginStatus }) }) }) }), _jsx(Route, { path: "/system/health", element: _jsx(RequirePermission, { resource: "settings", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(SystemPage, { allPlugins: allPlugins, section: "health", onUpdatePluginStatus: updatePluginStatus }) }) }) }), _jsx(Route, { path: "/system/plugins", element: _jsx(RequirePermission, { resource: "plugins", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(SystemPage, { allPlugins: allPlugins, section: "plugins", onUpdatePluginStatus: updatePluginStatus }) }) }) }), _jsx(Route, { path: "/system/config", element: _jsx(RequirePermission, { resource: "settings", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(SystemPage, { allPlugins: allPlugins, section: "config", onUpdatePluginStatus: updatePluginStatus }) }) }) }), _jsx(Route, { path: "/admin", element: _jsx(RequirePermission, { resource: "admin", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(AdminPage, {}) }) }) }), _jsx(Route, { path: "/admin/users", element: _jsx(RequirePermission, { resource: "users", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(UserManagementPanel, {}) }) }) }), _jsx(Route, { path: "/admin/rbac", element: _jsx(RequirePermission, { resource: "rbac.roles", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacPage, {}) }) }) }), _jsx(Route, { path: "/admin/rbac/users", element: _jsx(RequirePermission, { resource: "rbac.permissions", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacPage, {}) }) }) }), _jsx(Route, { path: "/admin/rbac/files", element: _jsx(RequirePermission, { resource: "files", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacPage, {}) }) }) }), _jsx(Route, { path: "/admin/rbac/audit", element: _jsx(RequirePermission, { resource: "rbac.permissions", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(RbacAuditPage, {}) }) }) }), _jsx(Route, { path: "/developer-docs", element: _jsx(RequireAuth, { children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(DeveloperDocsPage, {}) }) }) }), _jsx(Route, { path: "/developer-docs/examples", element: _jsx(RequireAuth, { children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(DeveloperExamplesPage, {}) }) }) }), _jsx(Route, { path: "/stakeholder-docs", element: _jsx(RequireAuth, { children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(StakeholderDocsPage, { activePlugins: activePlugins }) }) }) }), manualTestingDocsEnabled ? (_jsx(Route, { path: "/manual-testing", element: _jsx(RequireAuth, { children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(ManualOnlyTestingPage, {}) }) }) })) : null, aiTestingDocsEnabled ? (_jsx(Route, { path: "/ai-testing", element: _jsx(RequireAuth, { children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(AiTestingPage, {}) }) }) })) : null, _jsx(Route, { path: "/admin/auth-diagnostics", element: _jsx(RequirePermission, { resource: "settings", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: _jsx(AuthDiagnosticsPage, {}) }) }) }), activePlugins.map((plugin) => (_jsx(Route, { path: plugin.route.path, element: plugin.route.path === "/logs" ? (_jsx(RequirePermission, { resource: "logs", action: "list", children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: plugin.route.render(activePlugins) }) })) : (_jsx(RequireAuth, { children: _jsx(AppShell, { activePlugins: activePlugins, branding: branding, children: plugin.route.render(activePlugins) }) })) }, plugin.id))), _jsx(Route, { path: "*", element: _jsx(AuthCatchAll, {}) })] }), _jsx(UnsavedChangesNotifier, {}), _jsx(DocumentTitleHandler, {})] }));
};
