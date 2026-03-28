import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useLocation } from "react-router-dom";
const clamp = (value) => Math.max(0, Math.min(100, value));
export const StatRingCard = ({ value, title, subtitle, highlighted = false, mode = "ring", }) => {
    const safeValue = clamp(value);
    const angle = safeValue * 3.6;
    return (_jsx("article", { className: [
            "inf-card p-6",
            highlighted ? "bg-brand-500 text-white dark:bg-brand-500" : "",
        ].join(" "), children: _jsxs("div", { className: "flex items-center gap-4", children: [_jsxs("div", { className: [
                        "relative h-20 w-20 shrink-0 rounded-full",
                        highlighted ? "ring-surface" : "ring-surface-muted",
                    ].join(" "), style: {
                        background: mode === "pie"
                            ? `conic-gradient(currentColor 0deg ${angle}deg, transparent ${angle}deg 360deg)`
                            : `conic-gradient(currentColor 0deg ${angle}deg, rgba(148, 163, 184, 0.22) ${angle}deg 360deg)`,
                    }, children: [mode !== "pie" ? (_jsx("div", { className: [
                                "absolute inset-[10px] rounded-full",
                                highlighted
                                    ? "bg-brand-500 dark:bg-brand-500"
                                    : "bg-white dark:bg-slate-900",
                            ].join(" ") })) : null, mode === "gauge" ? (_jsx("div", { className: "absolute inset-0 overflow-hidden rounded-full", children: _jsx("div", { className: [
                                    "absolute bottom-0 left-0 right-0 h-1/2",
                                    highlighted ? "bg-brand-500" : "bg-white dark:bg-slate-900",
                                ].join(" ") }) })) : null] }), _jsxs("div", { children: [_jsxs("p", { className: [
                                "text-5xl font-bold leading-none",
                                highlighted ? "text-white" : "text-ink-900 dark:text-white",
                            ].join(" "), children: [safeValue, "%"] }), _jsx("p", { className: [
                                "mt-2 text-2xl font-semibold",
                                highlighted ? "text-white/90" : "text-ink-800 dark:text-slate-200",
                            ].join(" "), children: title }), subtitle ? (_jsx("p", { className: [
                                "mt-1 text-base",
                                highlighted ? "text-white/70" : "text-ink-400 dark:text-slate-400",
                            ].join(" "), children: subtitle })) : null] })] }) }));
};
export const TinySparkBars = ({ highlightedIndex, dense = false, }) => {
    const bars = dense
        ? [
            40, 62, 50, 78, 35, 55, 28, 47, 52, 30, 44, 61, 37, 52, 46, 67, 58, 49,
            63, 45, 39, 57, 60, 43,
        ]
        : [38, 23, 47, 71, 43, 18, 63];
    return (_jsx("div", { className: ["flex items-end gap-2", dense ? "h-36" : "h-28"].join(" "), children: bars.map((height, idx) => (_jsx("div", { className: [
                "rounded-md",
                dense ? "w-2.5" : "w-10",
                highlightedIndex === idx
                    ? "bg-brand-500 shadow-[0_10px_24px_rgba(99,114,230,0.28)]"
                    : "bg-brand-200/80 dark:bg-brand-300/35",
            ].join(" "), style: { height: `${height}%` } }, idx))) }));
};
export const SectionHeader = ({ title, subtitle, right, badges, }) => (_jsx(SectionHeaderInner, { title: title, subtitle: subtitle, right: right, badges: badges }));
const SectionHeaderInner = ({ title, subtitle, right, badges, }) => {
    const location = useLocation();
    const effectiveBadges = badges && badges.length > 0 ? badges : [location.pathname];
    return (_jsxs("div", { className: "flex flex-col items-center gap-4 text-center", children: [_jsxs("div", { className: "w-full", children: [_jsx("div", { className: "mb-2 flex flex-wrap justify-center gap-2", children: effectiveBadges.map((badge) => (_jsx("span", { className: "inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-700 dark:border-brand-700/60 dark:bg-brand-900/30 dark:text-brand-200", children: badge }, badge))) }), _jsx("h1", { className: "font-display text-4xl font-bold tracking-tight text-ink-900 dark:text-white", children: title }), subtitle ? _jsx("p", { className: "mt-2 text-base text-ink-400 dark:text-slate-400", children: subtitle }) : null, _jsx("div", { className: "mx-auto mt-5 h-2 w-64 rounded-full bg-brand-500/90" })] }), right ? _jsx("div", { className: "flex justify-center", children: right }) : null] }));
};
export const SurfaceCard = ({ children, className = "", }) => _jsx("section", { className: ["inf-card", className].join(" "), children: children });
