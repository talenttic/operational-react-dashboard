import { useThemeMode } from "./ThemeProvider";

interface ThemeToggleProps {
  className?: string;
}

export const ThemeToggle = ({ className = "" }: ThemeToggleProps) => {
  const { theme, toggleTheme } = useThemeMode();
  const nextTheme = theme === "light" ? "dark" : "light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
      className={[
        "inline-flex h-9 w-9 items-center justify-center rounded-full border transition",
        "border-slate-300 bg-white/90 text-slate-700 hover:border-slate-400 hover:text-slate-900",
        "dark:border-slate-600 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-slate-500",
        className,
      ].join(" ")}
    >
      {theme === "light" ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
          <path d="M12 2.75a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0V3.5a.75.75 0 0 1 .75-.75Zm0 15a5.75 5.75 0 1 0 0-11.5 5.75 5.75 0 0 0 0 11.5Zm0 1.5a7.25 7.25 0 1 1 0-14.5 7.25 7.25 0 0 1 0 14.5Zm8.5-8a.75.75 0 0 1 .75.75.75.75 0 0 1-.75.75H19a.75.75 0 0 1-.75-.75.75.75 0 0 1 .75-.75h1.5Zm-15.5 0a.75.75 0 0 1 .75.75.75.75 0 0 1-.75.75H3.5a.75.75 0 0 1-.75-.75.75.75 0 0 1 .75-.75H5Zm11.01-5.51a.75.75 0 0 1 1.06 0l1.06 1.06a.75.75 0 1 1-1.06 1.06l-1.06-1.06a.75.75 0 0 1 0-1.06Zm-9.02 9.02a.75.75 0 0 1 1.06 0l1.06 1.06a.75.75 0 1 1-1.06 1.06l-1.06-1.06a.75.75 0 0 1 0-1.06Zm11.14 1.06a.75.75 0 0 1 0 1.06l-1.06 1.06a.75.75 0 1 1-1.06-1.06l1.06-1.06a.75.75 0 0 1 1.06 0Zm-9.02-9.02a.75.75 0 0 1 0 1.06L8.05 8.92A.75.75 0 0 1 6.99 7.86l1.06-1.06a.75.75 0 0 1 1.06 0ZM12 19a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 12 19Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
          <path d="M10.5 3.25a.75.75 0 0 1 .62 1.17 7.5 7.5 0 0 0 8.46 11.13.75.75 0 0 1 .95.95A9 9 0 1 1 9.55 2.63a.75.75 0 0 1 .95.62Z" />
        </svg>
      )}
    </button>
  );
};
