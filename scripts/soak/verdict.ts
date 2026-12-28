/**
 * Judges a soak run: whether memory, open files and database connections stayed level between the
 * start and the end of the load, whether requests kept succeeding, and whether the server answered
 * again after each idle pause. It reads samples alone, so it is tested without a server.
 */
import { Array } from "effect";

/** One reading of the server, and the requests since the reading before it. */
export interface Sample {
  readonly atSeconds: number;
  readonly phase: "warm-up" | "load" | "idle";
  /** Resident memory of the server and its child processes. */
  readonly rssMb: number;
  /** Open file descriptors; null where the platform does not list them. */
  readonly fds: number | null;
  /** Connections to the application's database; null on SQLite. */
  readonly connections: number | null;
  readonly ok: number;
  readonly failed: number;
  readonly p95Ms: number | null;
}

/** The end of one idle pause. */
export interface Wake {
  readonly atSeconds: number;
  /** Milliseconds until a request succeeded; null when none did in time. */
  readonly recoveredInMs: number | null;
}

/** How far the end of a run may be from its start. */
export interface Limits {
  /** Memory growth allowed, as a share of the start. */
  readonly growthPercent: number;
  /** Memory growth always allowed, so a small server does not fail on a share. */
  readonly growthMb: number;
  readonly fds: number;
  readonly connections: number;
  /** The share of requests that may fail. */
  readonly failedShare: number;
}

export const DEFAULT_LIMITS: Limits = {
  growthPercent: 25,
  growthMb: 32,
  fds: 50,
  connections: 5,
  failedShare: 0.001,
};

/** The fewest load samples a start and an end can be read from. */
const FEWEST_SAMPLES = 10;

/** What a run showed. */
export interface Verdict {
  readonly passed: boolean;
  readonly failures: readonly string[];
  readonly start: Level | null;
  readonly end: Level | null;
  readonly requests: { readonly ok: number; readonly failed: number };
}

/** The middle reading of a stretch of the run. */
export interface Level {
  readonly rssMb: number;
  readonly fds: number | null;
  readonly connections: number | null;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function levelOf(samples: readonly Sample[]): Level {
  const known = (pick: (sample: Sample) => number | null) => {
    const values = samples.map(pick).filter((value) => value !== null);
    return Array.isReadonlyArrayEmpty(values) ? null : median(values);
  };
  return {
    rssMb: Number(median(samples.map((sample) => sample.rssMb)).toFixed(1)),
    fds: known((sample) => sample.fds),
    connections: known((sample) => sample.connections),
  };
}

/**
 * The verdict of a run.
 * @param run - Its samples and wakes, the limits, and why the server stopped if it did.
 * @returns Whether it passed, and each reason it did not.
 */
export function verdictOf(run: {
  readonly samples: readonly Sample[];
  readonly wakes: readonly Wake[];
  readonly limits: Limits;
  readonly stopped?: string;
}): Verdict {
  const { samples, wakes, limits } = run;
  const failures: string[] = [];
  if (run.stopped !== undefined) failures.push(`The server stopped: ${run.stopped}`);

  const ok = samples.reduce((sum, sample) => sum + sample.ok, 0);
  const failed = samples.reduce((sum, sample) => sum + sample.failed, 0);
  if (failed > (ok + failed) * limits.failedShare)
    failures.push(`${failed} of ${ok + failed} requests failed.`);

  for (const wake of wakes)
    if (wake.recoveredInMs === null)
      failures.push(`No request succeeded after the idle pause at ${wake.atSeconds} s.`);

  const load = samples.filter((sample) => sample.phase === "load");
  if (load.length < FEWEST_SAMPLES) {
    failures.push(`Only ${load.length} load samples; ${FEWEST_SAMPLES} are needed to compare.`);
    return { passed: false, failures, start: null, end: null, requests: { ok, failed } };
  }
  const fifth = Math.max(1, Math.floor(load.length / 5));
  const start = levelOf(load.slice(0, fifth));
  const end = levelOf(load.slice(-fifth));

  const grew = end.rssMb - start.rssMb;
  const allowed = Math.max(limits.growthMb, (start.rssMb * limits.growthPercent) / 100);
  if (grew > allowed)
    failures.push(
      `Memory grew ${grew.toFixed(1)} MB, from ${start.rssMb} to ${end.rssMb} MB; ${allowed.toFixed(1)} MB is allowed.`,
    );
  if (start.fds !== null && end.fds !== null && end.fds - start.fds > limits.fds)
    failures.push(`Open files grew from ${start.fds} to ${end.fds}.`);
  if (
    start.connections !== null &&
    end.connections !== null &&
    end.connections - start.connections > limits.connections
  )
    failures.push(`Database connections grew from ${start.connections} to ${end.connections}.`);

  return {
    passed: Array.isReadonlyArrayEmpty(failures),
    failures,
    start,
    end,
    requests: { ok, failed },
  };
}

/** The most sample rows the summary shows. */
const ROWS = 40;

/**
 * The run as Markdown, for the summary of the workflow run and the issue.
 * @param title - What ran.
 * @param verdict - Its verdict.
 * @param samples - Its samples, of which evenly spaced ones are shown.
 * @returns The text.
 */
export function markdownOf(title: string, verdict: Verdict, samples: readonly Sample[]): string {
  const step = Math.max(1, Math.ceil(samples.length / ROWS));
  const rows = samples
    .filter((_, index) => index % step === 0 || index === samples.length - 1)
    .map(
      (sample) =>
        `| ${sample.atSeconds} | ${sample.phase} | ${sample.rssMb} | ${sample.fds ?? "—"} | ${sample.connections ?? "—"} | ${sample.ok} | ${sample.failed} | ${sample.p95Ms ?? "—"} |`,
    );
  return [
    `## ${title}: ${verdict.passed ? "passed" : "failed"}`,
    "",
    ...verdict.failures.map((failure) => `- ${failure}`),
    "",
    `Requests: ${verdict.requests.ok} succeeded, ${verdict.requests.failed} failed.`,
    verdict.start === null || verdict.end === null
      ? ""
      : `Memory: ${verdict.start.rssMb} MB at the start of the load, ${verdict.end.rssMb} MB at the end.`,
    "",
    "| Seconds | Phase | Memory (MB) | Open files | Connections | OK | Failed | p95 (ms) |",
    "| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows,
    "",
  ].join("\n");
}
