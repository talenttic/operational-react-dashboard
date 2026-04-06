type QaCaseStatus = "not_started" | "in_progress" | "passed" | "failed" | "blocked";

interface QaRunLike {
  id: string;
  mode: "manual" | "ai";
  status: QaCaseStatus;
  notes: string;
  testedBy: string | null;
  startedAt: string;
  completedAt: string | null;
  executedByUserId: string;
}

interface QaSuiteLike {
  id: string;
  name: string;
}

interface QaCaseReportRow {
  id: string;
  title: string;
  status: QaCaseStatus;
  tester: string | null;
  notes: string;
  failureReason: string | null;
  completedAt: string | null;
  totalSteps: number;
  checkedSteps: number;
  evidenceCount: number;
  evidence: Array<{ type: string; label: string; ref: string }>;
}

interface QaRunDetailLike {
  run: QaRunLike;
  suite: QaSuiteLike;
  cases: Array<{
    id: string;
    title: string;
    steps: Array<{ check: { checked: boolean } | null }>;
    result: {
      status: QaCaseStatus;
      testedBy: string | null;
      notes: string;
      failureReason: string | null;
      completedAt: string | null;
      evidence: Array<{ type: string; label: string; ref: string }>;
    } | null;
  }>;
}

export interface QaManualRunReportLike {
  generatedAt: string;
  run: QaRunLike;
  suite: QaSuiteLike;
  summary: {
    totalCases: number;
    passed: number;
    failed: number;
    blocked: number;
    inProgress: number;
    notStarted: number;
    completionRate: number;
  };
  cases: QaCaseReportRow[];
}

export const buildManualRunReport = (detail: QaRunDetailLike, generatedAt: string): QaManualRunReportLike => {
  const reportCases = detail.cases.map((item) => {
    const checkedSteps = item.steps.filter((step) => step.check?.checked === true).length;
    const totalSteps = item.steps.length;
    return {
      id: item.id,
      title: item.title,
      status: item.result?.status ?? "not_started",
      tester: item.result?.testedBy ?? null,
      notes: item.result?.notes ?? "",
      failureReason: item.result?.failureReason ?? null,
      completedAt: item.result?.completedAt ?? null,
      totalSteps,
      checkedSteps,
      evidenceCount: item.result?.evidence.length ?? 0,
      evidence: item.result?.evidence ?? [],
    };
  });

  const totalCases = reportCases.length;
  const passed = reportCases.filter((item) => item.status === "passed").length;
  const failed = reportCases.filter((item) => item.status === "failed").length;
  const blocked = reportCases.filter((item) => item.status === "blocked").length;
  const inProgress = reportCases.filter((item) => item.status === "in_progress").length;
  const notStarted = reportCases.filter((item) => item.status === "not_started").length;
  const completionRate = totalCases > 0 ? Math.round((((passed + failed + blocked) / totalCases) * 100) * 10) / 10 : 0;

  return {
    generatedAt,
    run: detail.run,
    suite: detail.suite,
    summary: {
      totalCases,
      passed,
      failed,
      blocked,
      inProgress,
      notStarted,
      completionRate,
    },
    cases: reportCases,
  };
};

export const renderManualRunReportMarkdown = (report: QaManualRunReportLike): string => {
  const lines: string[] = [];
  lines.push(`# QA Manual Run Report`);
  lines.push("");
  lines.push(`- GeneratedAt: ${report.generatedAt}`);
  lines.push(`- Suite: ${report.suite.name} (${report.suite.id})`);
  lines.push(`- RunId: ${report.run.id}`);
  lines.push(`- Mode: ${report.run.mode}`);
  lines.push(`- RunStatus: ${report.run.status}`);
  lines.push(`- StartedAt: ${report.run.startedAt}`);
  lines.push(`- CompletedAt: ${report.run.completedAt ?? ""}`);
  lines.push(`- TestedBy: ${report.run.testedBy ?? ""}`);
  lines.push(`- Notes: ${report.run.notes}`);
  lines.push("");
  lines.push(`## Summary`);
  lines.push(`- TotalCases: ${report.summary.totalCases}`);
  lines.push(`- Passed: ${report.summary.passed}`);
  lines.push(`- Failed: ${report.summary.failed}`);
  lines.push(`- Blocked: ${report.summary.blocked}`);
  lines.push(`- InProgress: ${report.summary.inProgress}`);
  lines.push(`- NotStarted: ${report.summary.notStarted}`);
  lines.push(`- CompletionRate: ${report.summary.completionRate}%`);
  lines.push("");
  lines.push(`## Cases`);
  for (const testCase of report.cases) {
    lines.push(`### ${testCase.title} (${testCase.id})`);
    lines.push(`- Status: ${testCase.status}`);
    lines.push(`- Tester: ${testCase.tester ?? ""}`);
    lines.push(`- CompletedAt: ${testCase.completedAt ?? ""}`);
    lines.push(`- StepsChecked: ${testCase.checkedSteps}/${testCase.totalSteps}`);
    lines.push(`- EvidenceCount: ${testCase.evidenceCount}`);
    lines.push(`- FailureReason: ${testCase.failureReason ?? ""}`);
    lines.push(`- Notes: ${testCase.notes}`);
    if (testCase.evidence.length > 0) {
      lines.push(`- Evidence:`);
      for (const evidence of testCase.evidence) {
        lines.push(`  - ${evidence.type}|${evidence.label}|${evidence.ref}`);
      }
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
};
