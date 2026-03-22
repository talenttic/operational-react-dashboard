import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Refine, useLogout } from "@refinedev/core";
import routerBindings, { CatchAllNavigate, DocumentTitleHandler, UnsavedChangesNotifier, } from "@refinedev/react-router-v6";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { useLogStore } from "../logging/LogStore";
import { buildDataProvider } from "../providers/buildDataProvider";
import { buildAuthProvider } from "../providers/authProvider";
import { accessControlProvider } from "../providers/accessControlProvider";
import { getActivePlugins } from "../plugins/registry";
import { getSession } from "../auth/session";
import { LoginPage } from "../pages/LoginPage";
import { SettingsPage } from "../pages/SettingsPage";
import { AdminPage } from "../pages/AdminPage";
import { ThemeToggle } from "../theme/ThemeToggle";
const DashboardIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M4 4.75A1.75 1.75 0 0 1 5.75 3h4.5A1.75 1.75 0 0 1 12 4.75v4.5A1.75 1.75 0 0 1 10.25 11h-4.5A1.75 1.75 0 0 1 4 9.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 3h4.5A1.75 1.75 0 0 1 20 4.75v4.5A1.75 1.75 0 0 1 18.25 11h-4.5A1.75 1.75 0 0 1 12 9.25v-4.5Zm-8 10A1.75 1.75 0 0 1 5.75 13h4.5A1.75 1.75 0 0 1 12 14.75v4.5A1.75 1.75 0 0 1 10.25 21h-4.5A1.75 1.75 0 0 1 4 19.25v-4.5Zm8 0A1.75 1.75 0 0 1 13.75 13h4.5A1.75 1.75 0 0 1 20 14.75v4.5A1.75 1.75 0 0 1 18.25 21h-4.5A1.75 1.75 0 0 1 12 19.25v-4.5Z" }) }));
const WorkflowsIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M6.25 4a2.25 2.25 0 1 1 0 4.5A2.25 2.25 0 0 1 6.25 4Zm11.5 0a2.25 2.25 0 1 1 0 4.5A2.25 2.25 0 0 1 17.75 4ZM6.25 15.5a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5ZM8.5 6.25a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5a.75.75 0 0 1-.75-.75Zm7.72 1.22a.75.75 0 0 1 1.06 0l1.72 1.72a.75.75 0 1 1-1.06 1.06l-1.72-1.72a.75.75 0 0 1 0-1.06ZM8.78 13.22a.75.75 0 0 1 1.06 0l2.16 2.16a.75.75 0 1 1-1.06 1.06L8.78 14.28a.75.75 0 0 1 0-1.06Zm4.22 2.03a.75.75 0 0 1 .75-.75h4a.75.75 0 0 1 0 1.5h-4a.75.75 0 0 1-.75-.75Z" }) }));
const LogsIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M5.75 3A2.75 2.75 0 0 0 3 5.75v12.5A2.75 2.75 0 0 0 5.75 21h12.5A2.75 2.75 0 0 0 21 18.25V5.75A2.75 2.75 0 0 0 18.25 3H5.75Zm.75 5.25a.75.75 0 0 1 .75-.75h9.5a.75.75 0 0 1 0 1.5h-9.5a.75.75 0 0 1-.75-.75Zm0 4a.75.75 0 0 1 .75-.75h9.5a.75.75 0 0 1 0 1.5h-9.5a.75.75 0 0 1-.75-.75Zm.75 3.25a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Z" }) }));
const SettingsIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M9.92 3.25a1.75 1.75 0 0 1 2.16 0l.82.67a1 1 0 0 0 .91.2l1.01-.27a1.75 1.75 0 0 1 2.03 1.12l.37.98a1 1 0 0 0 .72.62l1.03.25a1.75 1.75 0 0 1 1.24 1.77l-.07 1.06a1 1 0 0 0 .37.85l.82.67a1.75 1.75 0 0 1 0 2.16l-.67.82a1 1 0 0 0-.2.91l.27 1.01a1.75 1.75 0 0 1-1.12 2.03l-.98.37a1 1 0 0 0-.62.72l-.25 1.03a1.75 1.75 0 0 1-1.77 1.24l-1.06-.07a1 1 0 0 0-.85.37l-.67.82a1.75 1.75 0 0 1-2.16 0l-.82-.67a1 1 0 0 0-.91-.2l-1.01.27a1.75 1.75 0 0 1-2.03-1.12l-.37-.98a1 1 0 0 0-.72-.62l-1.03-.25a1.75 1.75 0 0 1-1.24-1.77l.07-1.06a1 1 0 0 0-.37-.85l-.82-.67a1.75 1.75 0 0 1 0-2.16l.67-.82a1 1 0 0 0 .2-.91l-.27-1.01a1.75 1.75 0 0 1 1.12-2.03l.98-.37a1 1 0 0 0 .62-.72l.25-1.03a1.75 1.75 0 0 1 1.77-1.24l1.06.07a1 1 0 0 0 .85-.37l.67-.82ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" }) }));
const AdminIcon = () => (_jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", className: "h-4 w-4 fill-current", children: _jsx("path", { d: "M12 2.5a.75.75 0 0 1 .67.41l2.18 4.4 4.85.7a.75.75 0 0 1 .42 1.28l-3.51 3.42.83 4.83a.75.75 0 0 1-1.09.79L12 16.03l-4.35 2.3a.75.75 0 0 1-1.09-.8l.83-4.82-3.51-3.42a.75.75 0 0 1 .42-1.28l4.85-.7 2.18-4.4A.75.75 0 0 1 12 2.5Z" }) }));
const RequireAuth = ({ children }) => {
    const session = getSession();
    if (!session) {
        return _jsx(Navigate, { to: "/login", replace: true });
    }
    return _jsx(_Fragment, { children: children });
};
const RequireAdmin = ({ children }) => {
    const session = getSession();
    if (!session) {
        return _jsx(Navigate, { to: "/login", replace: true });
    }
    if (session.user.role !== "admin") {
        return _jsx(Navigate, { to: "/", replace: true });
    }
    return _jsx(_Fragment, { children: children });
};
const shellLinkClass = ({ isActive }) => [
    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition",
    isActive
        ? "bg-brand-500 text-white shadow-float"
        : "text-ink-500 hover:bg-white hover:text-ink-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
].join(" ");
const AppShell = ({ children }) => {
    const session = getSession();
    const { mutate: logout } = useLogout();
    return (_jsxs("div", { className: "min-h-screen", children: [_jsx("header", { className: "sticky top-0 z-20 backdrop-blur", children: _jsx("div", { className: "mx-auto mt-4 flex w-full max-w-[1680px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8", children: _jsxs("div", { className: "inf-card flex w-full items-center justify-between gap-4 px-4 py-3", children: [_jsxs("nav", { className: "flex flex-wrap items-center gap-2", children: [_jsxs(NavLink, { to: "/", className: shellLinkClass, end: true, children: [_jsx(DashboardIcon, {}), _jsx("span", { children: "Dashboard" })] }), _jsxs(NavLink, { to: "/workflows", className: shellLinkClass, children: [_jsx(WorkflowsIcon, {}), _jsx("span", { children: "Workflows" })] }), _jsxs(NavLink, { to: "/logs", className: shellLinkClass, children: [_jsx(LogsIcon, {}), _jsx("span", { children: "Logs" })] }), _jsxs(NavLink, { to: "/settings", className: shellLinkClass, children: [_jsx(SettingsIcon, {}), _jsx("span", { children: "Settings" })] }), session?.user.role === "admin" ? (_jsxs(NavLink, { to: "/admin", className: shellLinkClass, children: [_jsx(AdminIcon, {}), _jsx("span", { children: "Admin" })] })) : null] }), _jsxs("div", { className: "flex items-center gap-2 sm:gap-3", children: [_jsxs("span", { className: "hidden rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink-800 dark:bg-slate-800 dark:text-slate-200 sm:inline-flex", children: [session?.user.name, " (", session?.user.role, ")"] }), _jsx(ThemeToggle, {}), _jsx("button", { type: "button", onClick: () => logout(), className: "inline-flex items-center rounded-full border border-surface-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-800 transition hover:border-brand-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Logout" })] })] }) }) }), _jsx("main", { className: "mx-auto w-full max-w-[1680px] px-4 py-6 sm:px-6 lg:px-8", children: children })] }));
};
export const App = () => {
    const { pushLog } = useLogStore();
    const onLog = (entry) => {
        pushLog(entry);
    };
    const activePlugins = getActivePlugins();
    return (_jsxs(Refine, { routerProvider: routerBindings, dataProvider: buildDataProvider(onLog), authProvider: buildAuthProvider(onLog), accessControlProvider: accessControlProvider, resources: activePlugins
            .map((plugin) => plugin.resource)
            .filter((resource) => Boolean(resource)), options: {
            syncWithLocation: true,
            warnWhenUnsavedChanges: true,
        }, children: [_jsxs(Routes, { children: [_jsx(Route, { path: "/login", element: _jsx(LoginPage, {}) }), _jsx(Route, { path: "/settings", element: _jsx(RequireAuth, { children: _jsx(AppShell, { children: _jsx(SettingsPage, {}) }) }) }), _jsx(Route, { path: "/admin", element: _jsx(RequireAdmin, { children: _jsx(AppShell, { children: _jsx(AdminPage, {}) }) }) }), activePlugins.map((plugin) => (_jsx(Route, { path: plugin.route.path, element: _jsx(RequireAuth, { children: _jsx(AppShell, { children: plugin.route.render(activePlugins) }) }) }, plugin.id))), _jsx(Route, { path: "*", element: getSession() ? _jsx(CatchAllNavigate, { to: "/" }) : _jsx(CatchAllNavigate, { to: "/login" }) })] }), _jsx(UnsavedChangesNotifier, {}), _jsx(DocumentTitleHandler, {})] }));
};
