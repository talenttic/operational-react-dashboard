const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const hexToRgb = (hex) => {
    const cleaned = hex.replace("#", "").trim();
    if (cleaned.length !== 6) {
        return null;
    }
    const num = Number.parseInt(cleaned, 16);
    if (Number.isNaN(num)) {
        return null;
    }
    return {
        r: (num >> 16) & 255,
        g: (num >> 8) & 255,
        b: num & 255,
    };
};
const rgbToHsl = (r, g, b) => {
    const normalizedR = r / 255;
    const normalizedG = g / 255;
    const normalizedB = b / 255;
    const max = Math.max(normalizedR, normalizedG, normalizedB);
    const min = Math.min(normalizedR, normalizedG, normalizedB);
    const delta = max - min;
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (delta !== 0) {
        s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
        switch (max) {
            case normalizedR:
                h = (normalizedG - normalizedB) / delta + (normalizedG < normalizedB ? 6 : 0);
                break;
            case normalizedG:
                h = (normalizedB - normalizedR) / delta + 2;
                break;
            default:
                h = (normalizedR - normalizedG) / delta + 4;
                break;
        }
        h /= 6;
    }
    return { h, s, l };
};
const hslToRgb = (h, s, l) => {
    if (s === 0) {
        const gray = Math.round(l * 255);
        return { r: gray, g: gray, b: gray };
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue = (t) => {
        let channel = t;
        if (channel < 0)
            channel += 1;
        if (channel > 1)
            channel -= 1;
        if (channel < 1 / 6)
            return p + (q - p) * 6 * channel;
        if (channel < 1 / 2)
            return q;
        if (channel < 2 / 3)
            return p + (q - p) * (2 / 3 - channel) * 6;
        return p;
    };
    return {
        r: Math.round(hue(h + 1 / 3) * 255),
        g: Math.round(hue(h) * 255),
        b: Math.round(hue(h - 1 / 3) * 255),
    };
};
const rgbToHex = (r, g, b) => {
    const clampChannel = (value) => Math.min(255, Math.max(0, Math.round(value)));
    return `#${[clampChannel(r), clampChannel(g), clampChannel(b)]
        .map((value) => value.toString(16).padStart(2, "0"))
        .join("")}`;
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
export const defaultBranding = {
    appName: "Admin Console",
    logoUrl: "",
    primaryColor: "#0f766e",
    theme: {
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
    },
    navLabels: {
        dashboard: "Dashboard",
        workflows: "Workflows",
        logs: "Logs",
        settings: "Settings",
        admin: "Admin",
        users: "Users",
        authDiagnostics: "Auth",
        rbac: "RBAC",
        rbacAudit: "RBAC Audit",
    },
};
export const THEME_PRESETS = {
    default: {
        light: {
            surface50: "#f3f4f8",
            surface100: "#eceef4",
            surface200: "#e3e6ef",
            ink900: "#3f4465",
            ink700: "#61688c",
            ink500: "#8f96ab",
        },
        dark: {
            surface50: "#0b1120",
            surface100: "#0f172a",
            surface200: "#1e293b",
            ink900: "#f8fafc",
            ink700: "#e2e8f0",
            ink500: "#94a3b8",
        },
    },
    ocean: {
        light: {
            surface50: "#eef6fb",
            surface100: "#e2eef7",
            surface200: "#d3e4f2",
            ink900: "#1f3b5b",
            ink700: "#335073",
            ink500: "#5c7490",
        },
        dark: {
            surface50: "#0a1524",
            surface100: "#0f1f33",
            surface200: "#142a40",
            ink900: "#e5f1ff",
            ink700: "#b6c7e1",
            ink500: "#7c91ad",
        },
    },
    ember: {
        light: {
            surface50: "#fbf3f1",
            surface100: "#f6e4e1",
            surface200: "#f0d3ce",
            ink900: "#51221a",
            ink700: "#723229",
            ink500: "#9a5a4f",
        },
        dark: {
            surface50: "#1a0d0b",
            surface100: "#24100c",
            surface200: "#2f140f",
            ink900: "#ffe8e2",
            ink700: "#f3c0b4",
            ink500: "#d29587",
        },
    },
    forest: {
        light: {
            surface50: "#f1f7f2",
            surface100: "#e1efe3",
            surface200: "#d1e7d4",
            ink900: "#1f3a29",
            ink700: "#34533d",
            ink500: "#5f7a69",
        },
        dark: {
            surface50: "#0c1510",
            surface100: "#101f15",
            surface200: "#152a1b",
            ink900: "#e5f6ea",
            ink700: "#b8d9c3",
            ink500: "#7ea090",
        },
    },
    noir: {
        light: {
            surface50: "#f7f7f7",
            surface100: "#ededed",
            surface200: "#e0e0e0",
            ink900: "#111827",
            ink700: "#374151",
            ink500: "#6b7280",
        },
        dark: {
            surface50: "#0a0a0a",
            surface100: "#121212",
            surface200: "#1a1a1a",
            ink900: "#f9fafb",
            ink700: "#e5e7eb",
            ink500: "#9ca3af",
        },
    },
};
export const HIGH_CONTRAST = {
    light: {
        surface50: "#ffffff",
        surface100: "#f5f5f5",
        surface200: "#e5e5e5",
        ink900: "#0b0b0b",
        ink700: "#1f2937",
        ink500: "#374151",
    },
    dark: {
        surface50: "#050505",
        surface100: "#0b0b0b",
        surface200: "#121212",
        ink900: "#ffffff",
        ink700: "#e5e7eb",
        ink500: "#cbd5f5",
    },
};
const resolveThemePalette = (branding) => {
    const theme = branding.theme ?? defaultBranding.theme;
    const preset = THEME_PRESETS[theme.preset] ?? THEME_PRESETS.default;
    const base = theme.highContrast ? HIGH_CONTRAST : preset;
    const light = theme.useCustom ? theme.customLight : base.light;
    const dark = theme.useCustom ? theme.customDark : base.dark;
    return { light, dark };
};
export const buildThemeStyle = (branding) => {
    const palette = resolveThemePalette(branding);
    const brandScale = buildBrandScale(branding.primaryColor);
    return {
        "--surface-50-light": palette.light.surface50,
        "--surface-100-light": palette.light.surface100,
        "--surface-200-light": palette.light.surface200,
        "--surface-50-dark": palette.dark.surface50,
        "--surface-100-dark": palette.dark.surface100,
        "--surface-200-dark": palette.dark.surface200,
        "--ink-900-light": palette.light.ink900,
        "--ink-700-light": palette.light.ink700,
        "--ink-500-light": palette.light.ink500,
        "--ink-900-dark": palette.dark.ink900,
        "--ink-700-dark": palette.dark.ink700,
        "--ink-500-dark": palette.dark.ink500,
        "--ink-800-light": shiftLightness(palette.light.ink900, 0.08),
        "--ink-400-light": shiftLightness(palette.light.ink500, 0.12),
        "--ink-800-dark": shiftLightness(palette.dark.ink900, -0.08),
        "--ink-400-dark": shiftLightness(palette.dark.ink500, -0.12),
        "--brand-50-light": brandScale[50],
        "--brand-100-light": brandScale[100],
        "--brand-200-light": brandScale[200],
        "--brand-300-light": brandScale[300],
        "--brand-400-light": brandScale[400],
        "--brand-500-light": brandScale[500],
        "--brand-600-light": brandScale[600],
        "--brand-700-light": brandScale[700],
        "--brand-50-dark": brandScale[50],
        "--brand-100-dark": brandScale[100],
        "--brand-200-dark": brandScale[200],
        "--brand-300-dark": brandScale[300],
        "--brand-400-dark": brandScale[400],
        "--brand-500-dark": brandScale[500],
        "--brand-600-dark": brandScale[600],
        "--brand-700-dark": brandScale[700],
    };
};
