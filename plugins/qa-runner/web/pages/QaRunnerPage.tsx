import { useState } from "react";
import { SectionHeader, SurfaceCard } from "../../../../apps/web/src/components/Infographic";

type QaRunnerMode = "manual" | "ai";

export const QaRunnerPage = () => {
  const [mode, setMode] = useState<QaRunnerMode>("manual");

  return (
    <div className="space-y-8">
      <SectionHeader
        title="QA Runner"
        subtitle="Manual execution and AI-driven checklist generation."
        badges={["QA Runner", mode === "manual" ? "Manual Mode" : "AI Mode", "Plugin"]}
      />

      <SurfaceCard className="space-y-4 p-6">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode("manual")}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
              mode === "manual"
                ? "bg-brand-500 text-white"
                : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"
            }`}
          >
            Manual Mode
          </button>
          <button
            type="button"
            onClick={() => setMode("ai")}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
              mode === "ai"
                ? "bg-brand-500 text-white"
                : "border border-surface-300 text-ink-700 dark:border-slate-700 dark:text-slate-200"
            }`}
          >
            AI Mode
          </button>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6">
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">
          {mode === "manual" ? "Manual QA Testing" : "AI-Driven Testing"}
        </h3>
        <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
          {mode === "manual"
            ? "Execute manual QA test suites with step-by-step checklist tracking, evidence collection, and run history."
            : "Generate test cases using AI, run Playwright tests, and get intelligent review suggestions."}
        </p>
        <div className="mt-4 rounded-lg border border-surface-200 bg-surface-50 p-4 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs text-ink-600 dark:text-slate-300">
            This is the QA Runner plugin. The full QA runner functionality is available at{" "}
            <code className="rounded bg-surface-100 px-1 py-0.5 text-xs dark:bg-slate-800">/plugin/qa/*</code>.
          </p>
        </div>
      </SurfaceCard>
    </div>
  );
};