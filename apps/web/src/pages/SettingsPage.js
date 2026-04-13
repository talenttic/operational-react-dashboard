import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { isRuntimeAdminConfig, isRuntimeConfigExportPayload, } from "@shared";
import { API_URL } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
export const SettingsPage = () => {
    const providerKeys = ["direct", "oidc", "saml"];
    const [config, setConfig] = useState(null);
    const [selectedProfile, setSelectedProfile] = useState("default");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [isImporting, setIsImporting] = useState(false);
    const defaultTheme = {
        preset: "default",
        highContrast: false,
        useCustom: false,
        customLight: {
            surface50: "#f3f4f8",
            surface100: "#eceef4",
            surface200: "#e3e6ef",
            ink900: "#3f4465",
            ink700: "#61688c",
            ink500: "#8f96ab",
        },
        customDark: {
            surface50: "#0b1120",
            surface100: "#0f172a",
            surface200: "#1e293b",
            ink900: "#f8fafc",
            ink700: "#e2e8f0",
            ink500: "#94a3b8",
        },
    };
    const clampNumber = (value, min, max) => Math.max(min, Math.min(max, Math.floor(value)));
    const updateDiscoveryNumber = (key, value, min, max) => setConfig((prev) => prev
        ? {
            ...prev,
            discovery: {
                ...prev.discovery,
                [key]: clampNumber(value, min, max),
            },
        }
        : prev);
    const updateDiscoveryGuardrailPrompts = (value) => setConfig((prev) => prev
        ? {
            ...prev,
            discovery: {
                ...prev.discovery,
                customGuardrailPrompts: value
                    .split("\n")
                    .map((line) => line.trim())
                    .filter((line) => line.length > 0),
            },
        }
        : prev);
    const updateDiscoveryGuardrailRule = (index, patch) => setConfig((prev) => prev
        ? {
            ...prev,
            discovery: {
                ...prev.discovery,
                customGuardrailRules: prev.discovery.customGuardrailRules.map((rule, idx) => idx === index ? { ...rule, ...patch } : rule),
            },
        }
        : prev);
    const removeDiscoveryGuardrailRule = (index) => setConfig((prev) => prev
        ? {
            ...prev,
            discovery: {
                ...prev.discovery,
                customGuardrailRules: prev.discovery.customGuardrailRules.filter((_, idx) => idx !== index),
            },
        }
        : prev);
    const addDiscoveryGuardrailRule = () => setConfig((prev) => prev
        ? {
            ...prev,
            discovery: {
                ...prev.discovery,
                customGuardrailRules: [
                    ...prev.discovery.customGuardrailRules,
                    {
                        id: `global_${crypto.randomUUID()}`,
                        label: "",
                        description: "",
                        severity: "medium",
                        required: true,
                    },
                ],
            },
        }
        : prev);
    const presetPrimaryMap = {
        default: "#6372e6",
        ocean: "#2a6fdb",
        ember: "#c24b2f",
        forest: "#2f7d4a",
        noir: "#111827",
    };
    const updateBrandingTheme = (patch, updatePrimary = false) => setConfig((prev) => prev
        ? {
            ...prev,
            branding: {
                ...prev.branding,
                primaryColor: updatePrimary ? presetPrimaryMap[patch.preset ?? (prev.branding.theme?.preset ?? "default")] : prev.branding.primaryColor,
                theme: {
                    ...(prev.branding.theme ?? defaultTheme),
                    ...patch,
                },
            },
        }
        : prev);
    const updateThemePalette = (mode, key, value) => setConfig((prev) => prev
        ? {
            ...prev,
            branding: {
                ...prev.branding,
                theme: {
                    ...(prev.branding.theme ?? defaultTheme),
                    [mode]: {
                        ...(prev.branding.theme?.[mode] ?? defaultTheme[mode]),
                        [key]: value,
                    },
                },
            },
        }
        : prev);
    const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
    const hexToRgb = (hex) => {
        const cleaned = hex.replace("#", "").trim();
        if (cleaned.length !== 6)
            return null;
        const num = Number.parseInt(cleaned, 16);
        if (Number.isNaN(num))
            return null;
        return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
    };
    const rgbToHex = (r, g, b) => `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
    const rgbToHsl = (r, g, b) => {
        const rNorm = r / 255;
        const gNorm = g / 255;
        const bNorm = b / 255;
        const max = Math.max(rNorm, gNorm, bNorm);
        const min = Math.min(rNorm, gNorm, bNorm);
        const delta = max - min;
        let h = 0;
        if (delta !== 0) {
            if (max === rNorm)
                h = ((gNorm - bNorm) / delta) % 6;
            else if (max === gNorm)
                h = (bNorm - rNorm) / delta + 2;
            else
                h = (rNorm - gNorm) / delta + 4;
            h *= 60;
        }
        if (h < 0)
            h += 360;
        const l = (max + min) / 2;
        const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
        return { h, s, l };
    };
    const hslToRgb = (h, s, l) => {
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = l - c / 2;
        let r = 0;
        let g = 0;
        let b = 0;
        if (h < 60)
            [r, g, b] = [c, x, 0];
        else if (h < 120)
            [r, g, b] = [x, c, 0];
        else if (h < 180)
            [r, g, b] = [0, c, x];
        else if (h < 240)
            [r, g, b] = [0, x, c];
        else if (h < 300)
            [r, g, b] = [x, 0, c];
        else
            [r, g, b] = [c, 0, x];
        return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
    };
    const shiftLightness = (hex, delta) => {
        const rgb = hexToRgb(hex);
        if (!rgb)
            return hex;
        const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
        const next = hslToRgb(h, s, clamp(l + delta));
        return rgbToHex(next.r, next.g, next.b);
    };
    const buildBrandScale = (primary) => {
        const base = /^#[0-9a-fA-F]{6}$/.test(primary) ? primary : "#6372e6";
        return {
            50: shiftLightness(base, 0.45),
            100: shiftLightness(base, 0.34),
            200: shiftLightness(base, 0.24),
            300: shiftLightness(base, 0.14),
            400: shiftLightness(base, 0.06),
            500: base,
            600: shiftLightness(base, -0.06),
            700: shiftLightness(base, -0.14),
        };
    };
    const buildConfigUrl = (profile) => `${API_URL}/config/admin?profile=${encodeURIComponent(profile)}`;
    const loadConfig = async (profile) => {
        const response = await apiFetch(buildConfigUrl(profile));
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to load settings");
            return;
        }
        const payload = (await response.json());
        if (!isRuntimeAdminConfig(payload)) {
            setError("Runtime settings response shape mismatch");
            return;
        }
        const nextConfig = payload;
        setConfig(nextConfig);
        setSelectedProfile(nextConfig.activeConfigProfile);
    };
    useEffect(() => {
        void loadConfig(selectedProfile);
    }, [selectedProfile]);
    const saveConfig = async () => {
        if (!config) {
            return;
        }
        setError("");
        setMessage("");
        const patch = {
            dbConfigEnabled: config.dbConfigEnabled,
            databaseProvider: config.databaseProvider,
            authProviders: config.authProviders,
            branding: config.branding,
            discovery: config.discovery,
            oidc: config.oidc,
            saml: config.saml,
        };
        const response = await apiFetch(buildConfigUrl(selectedProfile), {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patch),
        });
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to save settings");
            return;
        }
        setMessage("Configuration saved.");
        await loadConfig(selectedProfile);
    };
    const exportConfig = async () => {
        setError("");
        setMessage("");
        const response = await apiFetch(`${API_URL}/config/admin/export?profile=${encodeURIComponent(selectedProfile)}`);
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            setError(json.error ?? "Unable to export settings");
            return;
        }
        const payload = (await response.json());
        if (!isRuntimeConfigExportPayload(payload)) {
            setError("Export payload shape mismatch");
            return;
        }
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `runtime-config-${selectedProfile}.json`;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        setMessage(`Exported ${selectedProfile} profile configuration.`);
    };
    const importConfig = async (file) => {
        setError("");
        setMessage("");
        setIsImporting(true);
        try {
            const raw = await file.text();
            const payload = JSON.parse(raw);
            const response = await apiFetch(`${API_URL}/config/admin/import?profile=${encodeURIComponent(selectedProfile)}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!response.ok) {
                const json = (await response.json().catch(() => ({})));
                setError(json.error ?? "Unable to import settings");
                return;
            }
            setMessage(`Imported configuration into ${selectedProfile}.`);
            await loadConfig(selectedProfile);
        }
        catch {
            setError("Invalid JSON file.");
        }
        finally {
            setIsImporting(false);
        }
    };
    if (!config) {
        return (_jsxs("div", { className: "space-y-4", children: [error ? (_jsx(SurfaceCard, { className: "border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200", children: error })) : null, _jsx("div", { className: "text-lg text-ink-500 dark:text-slate-300", children: "Loading settings..." })] }));
    }
    const themePresets = [
        { id: "default", label: "Default" },
        { id: "ocean", label: "Ocean" },
        { id: "ember", label: "Ember" },
        { id: "forest", label: "Forest" },
        { id: "noir", label: "Noir" },
    ];
    const activeTheme = config.branding.theme ?? defaultTheme;
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Runtime settings", subtitle: `Config source: ${config.source}` }), _jsx(SurfaceCard, { className: "p-5", children: _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("p", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Access control" }), _jsx("p", { className: "mt-1 text-sm text-ink-500 dark:text-slate-400", children: "Manage roles, permissions, user assignments, and file grants." })] }), _jsx(Link, { to: "/settings/rbac", className: "inline-flex rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float", children: "Open RBAC manager" })] }) }), _jsxs(SurfaceCard, { className: "space-y-6 p-6 md:p-8", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("label", { className: "block text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Config profile" }), _jsx("select", { value: selectedProfile, onChange: (event) => {
                                    setError("");
                                    setMessage("");
                                    setSelectedProfile(event.target.value);
                                }, className: "mt-2 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white", children: config.availableConfigProfiles.map((profile) => (_jsx("option", { value: profile, children: profile }, profile))) }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Settings are loaded and saved per profile. Active profile: ", config.activeConfigProfile] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-2", children: [_jsxs("div", { className: "space-y-5", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Branding" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["App name", _jsx("input", { type: "text", value: config.branding.appName, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                branding: {
                                                                    ...prev.branding,
                                                                    appName: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Logo URL", _jsx("input", { type: "text", value: config.branding.logoUrl, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                branding: {
                                                                    ...prev.branding,
                                                                    logoUrl: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Primary color (hex)", _jsxs("div", { className: "mt-1 flex items-center gap-3", children: [_jsx("input", { type: "text", value: config.branding.primaryColor, onChange: (event) => setConfig((prev) => prev
                                                                    ? {
                                                                        ...prev,
                                                                        branding: {
                                                                            ...prev.branding,
                                                                            primaryColor: event.target.value,
                                                                        },
                                                                    }
                                                                    : prev), className: "w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" }), _jsx("input", { type: "color", value: config.branding.primaryColor, onChange: (event) => setConfig((prev) => prev
                                                                    ? {
                                                                        ...prev,
                                                                        branding: {
                                                                            ...prev.branding,
                                                                            primaryColor: event.target.value,
                                                                        },
                                                                    }
                                                                    : prev), className: "h-11 w-14 rounded-lg border border-surface-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900", "data-testid": "theme-primary-color-picker" })] })] }), _jsxs("div", { className: "mt-3", children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Primary color palette" }), _jsx("div", { className: "mt-2 flex flex-wrap gap-2", children: Object.entries(buildBrandScale(config.branding.primaryColor)).map(([key, value]) => (_jsxs("div", { className: "flex flex-col items-center gap-1", children: [_jsx("div", { className: "h-7 w-7 rounded-full border border-surface-200 dark:border-slate-700", style: { backgroundColor: value } }), _jsx("span", { className: "text-[10px] text-ink-500 dark:text-slate-400", children: key })] }, key))) })] })] }), _jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Theme" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Preset", _jsx("select", { value: activeTheme.preset, onChange: (event) => updateBrandingTheme({ preset: event.target.value }, true), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white", "data-testid": "theme-preset", children: themePresets.map((preset) => (_jsx("option", { value: preset.id, children: preset.label }, preset.id))) })] }), _jsxs("label", { className: "mt-3 flex items-center gap-2 text-sm text-ink-800 dark:text-slate-200", children: [_jsx("input", { type: "checkbox", checked: activeTheme.highContrast, onChange: (event) => updateBrandingTheme({ highContrast: event.target.checked }), "data-testid": "theme-high-contrast" }), "High contrast mode"] }), _jsxs("label", { className: "mt-3 flex items-center gap-2 text-sm text-ink-800 dark:text-slate-200", children: [_jsx("input", { type: "checkbox", checked: activeTheme.useCustom, onChange: (event) => updateBrandingTheme({ useCustom: event.target.checked }), "data-testid": "theme-custom-toggle" }), "Use custom scheme"] }), activeTheme.useCustom && (_jsxs("div", { className: "mt-3 grid gap-4", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Light scheme" }), _jsx("div", { className: "mt-2 grid gap-3 md:grid-cols-3", children: [
                                                                    ["surface50", "Surface 50"],
                                                                    ["surface100", "Surface 100"],
                                                                    ["surface200", "Surface 200"],
                                                                    ["ink900", "Ink 900"],
                                                                    ["ink700", "Ink 700"],
                                                                    ["ink500", "Ink 500"],
                                                                ].map(([key, label]) => (_jsxs("label", { className: "text-xs text-ink-700 dark:text-slate-300", children: [label, _jsx("input", { type: "color", value: activeTheme.customLight[key], onChange: (event) => updateThemePalette("customLight", key, event.target.value), className: "mt-1 h-9 w-full rounded-lg border border-surface-200 bg-white dark:border-slate-700 dark:bg-slate-900", "data-testid": `theme-custom-light-${key}` })] }, key))) })] }), _jsxs("div", { children: [_jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Dark scheme" }), _jsx("div", { className: "mt-2 grid gap-3 md:grid-cols-3", children: [
                                                                    ["surface50", "Surface 50"],
                                                                    ["surface100", "Surface 100"],
                                                                    ["surface200", "Surface 200"],
                                                                    ["ink900", "Ink 900"],
                                                                    ["ink700", "Ink 700"],
                                                                    ["ink500", "Ink 500"],
                                                                ].map(([key, label]) => (_jsxs("label", { className: "text-xs text-ink-700 dark:text-slate-300", children: [label, _jsx("input", { type: "color", value: activeTheme.customDark[key], onChange: (event) => updateThemePalette("customDark", key, event.target.value), className: "mt-1 h-9 w-full rounded-lg border border-surface-200 bg-white dark:border-slate-700 dark:bg-slate-900", "data-testid": `theme-custom-dark-${key}` })] }, key))) })] })] }))] }), _jsxs("label", { className: "flex items-center gap-3 text-base font-semibold text-ink-900 dark:text-white", children: [_jsx("input", { type: "checkbox", checked: config.dbConfigEnabled, onChange: (event) => setConfig((prev) => prev ? { ...prev, dbConfigEnabled: event.target.checked } : prev), className: "h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), "Enable DB-backed config overrides"] }), _jsxs("div", { children: [_jsx("label", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Database provider" }), _jsxs("select", { value: config.databaseProvider, onChange: (event) => setConfig((prev) => prev
                                                    ? {
                                                        ...prev,
                                                        databaseProvider: event.target.value,
                                                    }
                                                    : prev), className: "mt-2 w-full rounded-2xl border-surface-200 bg-white/80 text-lg text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white", children: [_jsx("option", { value: "sqlite", children: "sqlite" }), _jsx("option", { value: "postgres", children: "postgres" }), _jsx("option", { value: "supabase-direct", children: "supabase-direct" })] })] }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Auth providers" }), _jsx("div", { className: "mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3", children: providerKeys.map((provider) => (_jsxs("label", { className: "flex items-center gap-2 rounded-2xl border border-surface-200 bg-white/60 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("input", { type: "checkbox", checked: config.authProviders[provider].enabled, onChange: (event) => setConfig((prev) => prev
                                                                ? {
                                                                    ...prev,
                                                                    authProviders: {
                                                                        ...prev.authProviders,
                                                                        [provider]: {
                                                                            ...prev.authProviders[provider],
                                                                            enabled: event.target.checked,
                                                                        },
                                                                    },
                                                                }
                                                                : prev), className: "h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsx("span", { className: "capitalize text-ink-900 dark:text-white", children: provider })] }, provider))) })] }), _jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Discovery Studio" }), _jsxs("label", { className: "mt-3 flex items-start gap-3 text-sm text-ink-800 dark:text-slate-200", children: [_jsx("input", { type: "checkbox", checked: config.discovery.allowClientSessionCreation, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                discovery: {
                                                                    ...prev.discovery,
                                                                    allowClientSessionCreation: event.target.checked,
                                                                },
                                                            }
                                                            : prev), "data-testid": "discovery-settings-allow-client-session-creation", className: "mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" }), _jsxs("span", { children: ["Allow clients to create discovery sessions from invite links.", _jsx("span", { className: "mt-1 block text-xs text-ink-500 dark:text-slate-400", children: "When disabled, invitees can only resume sessions created in the admin dashboard." })] })] }), _jsxs("div", { className: "mt-4 grid gap-4 text-sm text-ink-800 dark:text-slate-200 sm:grid-cols-3", children: [_jsxs("label", { className: "block", children: ["Verification code length", _jsx("input", { type: "number", min: 4, max: 8, step: 1, value: config.discovery.verificationCodeLength, onChange: (event) => updateDiscoveryNumber("verificationCodeLength", Number(event.target.value), 4, 8), "data-testid": "discovery-settings-verification-code-length", className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" }), _jsx("span", { className: "mt-1 block text-xs text-ink-500 dark:text-slate-400", children: "4 to 8 digits." })] }), _jsxs("label", { className: "block", children: ["Max verification attempts", _jsx("input", { type: "number", min: 3, max: 10, step: 1, value: config.discovery.verificationMaxAttempts, onChange: (event) => updateDiscoveryNumber("verificationMaxAttempts", Number(event.target.value), 3, 10), "data-testid": "discovery-settings-verification-max-attempts", className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" }), _jsx("span", { className: "mt-1 block text-xs text-ink-500 dark:text-slate-400", children: "Lock after this many failed codes." })] }), _jsxs("label", { className: "block", children: ["Lockout duration (minutes)", _jsx("input", { type: "number", min: 1, max: 60, step: 1, value: config.discovery.verificationLockMinutes, onChange: (event) => updateDiscoveryNumber("verificationLockMinutes", Number(event.target.value), 1, 60), "data-testid": "discovery-settings-verification-lock-minutes", className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" }), _jsx("span", { className: "mt-1 block text-xs text-ink-500 dark:text-slate-400", children: "How long invite verification is paused." })] })] }), _jsxs("div", { className: "mt-6 border-t border-surface-200 pt-4 dark:border-slate-700", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: "Global guardrails" }), _jsx("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: "Define guardrails that apply to every Discovery session." })] }), _jsx("button", { type: "button", onClick: addDiscoveryGuardrailRule, className: "rounded-xl border border-surface-200 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", "data-testid": "discovery-settings-guardrail-add", children: "Add guardrail" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Prompt list (one per line)", _jsx("textarea", { className: "mt-2 min-h-[120px] w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white", value: config.discovery.customGuardrailPrompts.join("\n"), onChange: (event) => updateDiscoveryGuardrailPrompts(event.target.value), "data-testid": "discovery-settings-guardrail-prompts" })] }), _jsxs("div", { className: "mt-4 space-y-3", children: [config.discovery.customGuardrailRules.map((rule, index) => (_jsxs("div", { className: "rounded-xl border border-surface-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("div", { className: "flex flex-wrap items-start justify-between gap-2", children: [_jsxs("div", { className: "flex-1 space-y-2", children: [_jsx("input", { type: "text", className: "w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white", value: rule.label, placeholder: "Guardrail label", onChange: (event) => updateDiscoveryGuardrailRule(index, { label: event.target.value }), "data-testid": `discovery-settings-guardrail-label-${index}` }), _jsx("input", { type: "text", className: "w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white", value: rule.description, placeholder: "Guardrail description", onChange: (event) => updateDiscoveryGuardrailRule(index, { description: event.target.value }), "data-testid": `discovery-settings-guardrail-description-${index}` })] }), _jsx("button", { type: "button", onClick: () => removeDiscoveryGuardrailRule(index), className: "text-xs font-semibold uppercase tracking-[0.14em] text-rose-500 hover:text-rose-600", "data-testid": `discovery-settings-guardrail-remove-${index}`, children: "Remove" })] }), _jsxs("div", { className: "mt-3 grid gap-3 sm:grid-cols-3", children: [_jsxs("select", { className: "w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white", value: rule.severity, onChange: (event) => updateDiscoveryGuardrailRule(index, {
                                                                                    severity: event.target.value,
                                                                                }), "data-testid": `discovery-settings-guardrail-severity-${index}`, children: [_jsx("option", { value: "low", children: "Low severity" }), _jsx("option", { value: "medium", children: "Medium severity" }), _jsx("option", { value: "high", children: "High severity" })] }), _jsxs("label", { className: "flex items-center gap-2 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("input", { type: "checkbox", checked: rule.required, onChange: (event) => updateDiscoveryGuardrailRule(index, { required: event.target.checked }), className: "h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500", "data-testid": `discovery-settings-guardrail-required-${index}` }), "Required"] }), _jsx("input", { type: "text", className: "w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white", value: rule.id, placeholder: "Guardrail id", onChange: (event) => updateDiscoveryGuardrailRule(index, { id: event.target.value }), "data-testid": `discovery-settings-guardrail-id-${index}` })] })] }, rule.id))), config.discovery.customGuardrailRules.length === 0 && (_jsx("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: "No global guardrail rules yet. Add one to enforce required checks across sessions." }))] })] })] }), _jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Navigation labels" }), _jsx("div", { className: "mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2", children: [
                                                    ["dashboard", "Dashboard"],
                                                    ["workflows", "Workflows"],
                                                    ["logs", "Logs"],
                                                    ["settings", "Settings"],
                                                    ["admin", "Admin"],
                                                    ["authDiagnostics", "Auth"],
                                                    ["rbac", "RBAC"],
                                                    ["rbacAudit", "RBAC Audit"],
                                                ].map(([key, label]) => (_jsxs("label", { className: "block text-sm text-ink-800 dark:text-slate-200", children: [label, _jsx("input", { type: "text", value: config.branding.navLabels[key], onChange: (event) => setConfig((prev) => prev
                                                                ? {
                                                                    ...prev,
                                                                    branding: {
                                                                        ...prev.branding,
                                                                        navLabels: {
                                                                            ...prev.branding.navLabels,
                                                                            [key]: event.target.value,
                                                                        },
                                                                    },
                                                                }
                                                                : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }, key))) })] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4", children: [_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "OIDC" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Discovery URL", _jsx("input", { type: "text", value: config.oidc.discoveryUrl, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                oidc: {
                                                                    ...prev.oidc,
                                                                    discoveryUrl: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Client ID", _jsx("input", { type: "text", value: config.oidc.clientId, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                oidc: {
                                                                    ...prev.oidc,
                                                                    clientId: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] })] }), _jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-950/30", children: [_jsx("h3", { className: "text-sm font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "SAML" }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Entry Point", _jsx("input", { type: "text", value: config.saml.entryPoint, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                saml: {
                                                                    ...prev.saml,
                                                                    entryPoint: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] }), _jsxs("label", { className: "mt-3 block text-sm text-ink-800 dark:text-slate-200", children: ["Entity ID", _jsx("input", { type: "text", value: config.saml.entityId, onChange: (event) => setConfig((prev) => prev
                                                            ? {
                                                                ...prev,
                                                                saml: {
                                                                    ...prev.saml,
                                                                    entityId: event.target.value,
                                                                },
                                                            }
                                                            : prev), className: "mt-1 w-full rounded-xl border-surface-200 bg-white text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" })] })] })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx("button", { type: "button", onClick: () => void saveConfig(), disabled: !config.allowConfigWrites, className: "rounded-2xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-float disabled:opacity-50", children: "Save Settings" }), _jsx("button", { type: "button", onClick: () => void exportConfig(), className: "rounded-2xl border border-surface-300 bg-white px-5 py-2 text-sm font-semibold text-ink-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100", children: "Export JSON" }), _jsxs("label", { className: "inline-flex cursor-pointer items-center rounded-2xl border border-surface-300 bg-white px-5 py-2 text-sm font-semibold text-ink-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100", children: ["Import JSON", _jsx("input", { type: "file", accept: "application/json", className: "hidden", disabled: !config.allowConfigWrites || isImporting, onChange: (event) => {
                                            const file = event.target.files?.[0];
                                            if (file) {
                                                void importConfig(file);
                                            }
                                            event.currentTarget.value = "";
                                        } })] }), !config.allowConfigWrites ? (_jsx("p", { className: "text-sm text-amber-700 dark:text-amber-300", children: "Config writes are disabled by environment." })) : null, isImporting ? _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Importing..." }) : null] })] }), error ? _jsx("p", { className: "text-sm font-semibold text-rose-700 dark:text-rose-300", children: error }) : null, message ? _jsx("p", { className: "text-sm font-semibold text-brand-700 dark:text-brand-300", children: message }) : null] }));
};
