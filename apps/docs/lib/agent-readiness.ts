/** Compares an afdocs report with the recorded P0-10 baseline and names each regression. */

export type CheckStatus = "pass" | "warn" | "fail" | "skip" | "error";

/** The part of an afdocs JSON report (`--format json --score`) this comparison reads. */
export interface AfdocsReport {
  readonly results: readonly {
    readonly id: string;
    readonly status: CheckStatus;
    readonly message: string;
  }[];
  readonly scoring: {
    readonly overall: number;
    readonly categoryScores: Readonly<Record<string, { readonly score: number }>>;
  };
}

/** `data/afdocs-baseline.json`: the scorecard as data, plus the deviations the owner accepted. */
export interface AfdocsBaseline {
  readonly overall: number;
  readonly categories: Readonly<Record<string, number>>;
  readonly checks: Readonly<Record<string, CheckStatus>>;
  readonly accepted: readonly {
    readonly check: string;
    readonly status: CheckStatus;
    readonly reason: string;
  }[];
}

export interface Comparison {
  /** Each reason the check fails. */
  readonly regressions: readonly string[];
  /** Differences that do not fail: improvements, accepted deviations and category moves. */
  readonly notes: readonly string[];
}

const rank: Readonly<Record<CheckStatus, number>> = {
  pass: 0,
  skip: 0,
  warn: 1,
  fail: 2,
  error: 3,
};

/** Returns the regressions and notes of a report against the baseline. */
export const compareToBaseline = (report: AfdocsReport, baseline: AfdocsBaseline): Comparison => {
  const regressions: string[] = [];
  const notes: string[] = [];
  const { overall } = report.scoring;
  if (overall < baseline.overall) {
    regressions.push(`overall score ${overall} is below the baseline ${baseline.overall}`);
  } else {
    notes.push(`overall score ${overall} (baseline ${baseline.overall})`);
  }
  for (const result of report.results) {
    const before = baseline.checks[result.id];
    if (before === undefined) {
      if (rank[result.status] > 0)
        regressions.push(`${result.id} is new and ${result.status}: ${result.message}`);
      continue;
    }
    if (rank[result.status] <= rank[before]) {
      if (rank[result.status] < rank[before])
        notes.push(`${result.id} improved: ${before} to ${result.status}`);
      continue;
    }
    const accepted = baseline.accepted.find((entry) => entry.check === result.id);
    if (accepted !== undefined && rank[result.status] <= rank[accepted.status]) {
      notes.push(`${result.id} is ${result.status}, accepted: ${accepted.reason}`);
    } else {
      regressions.push(`${result.id} fell from ${before} to ${result.status}: ${result.message}`);
    }
  }
  for (const [id, before] of Object.entries(baseline.checks)) {
    if (!report.results.some((result) => result.id === id)) {
      regressions.push(`${id} (${before} in the baseline) is missing from the report`);
    }
  }
  for (const [name, { score }] of Object.entries(report.scoring.categoryScores)) {
    const before = baseline.categories[name];
    if (before !== undefined && score !== before)
      notes.push(`category ${name}: ${before} to ${score}`);
  }
  return { regressions, notes };
};
