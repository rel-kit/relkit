/**
 * Shapes of the development-loop benchmark: the generated applications, the per-size
 * measurements, the budgets they are judged against and the JSON report that release
 * readiness uploads and the docs benchmarks page renders.
 */
import type { LoadSample } from "./container.types.js";
import type { START_BUILD_CASES } from "./start-build-cases.js";

/** One generated benchmark application. */
export interface BenchmarkApp {
  /** Absolute application root. */
  readonly root: string;
  /** Number of function descriptors and routes. */
  readonly functions: number;
  /** Project-relative handler module the reload benchmark edits. */
  readonly editedFile: string;
  /** Route served by the edited handler. */
  readonly route: string;
}

/** Distribution of save-to-serving latencies in milliseconds. */
export interface ReloadMeasurement {
  /** Every sample in save order. */
  readonly samplesMs: readonly number[];
  readonly medianMs: number;
  /** Nearest-rank 95th percentile. */
  readonly p95Ms: number;
  readonly maximumMs: number;
  /** Milliseconds from launching `relkit dev` to the first correct response. */
  readonly firstStartMs: number;
  /** Milliseconds from readiness to the settled session, when the CLI reports it. */
  readonly settledAfterReadyMs?: number;
}

/** Options for one reload measurement. */
export interface ReloadOptions {
  /** Absolute path of the CLI entry (`packages/cli/dist/bin.js`). */
  readonly cli: string;
  /** Number of measured saves. */
  readonly saves: number;
  readonly startDeadlineMs: number;
  readonly saveDeadlineMs: number;
  /** Delay inserted into the edited handler module's evaluation, for the budget fixture. */
  readonly injectDelayMs: number;
}

/** One stage line of a `--timings=json` report. */
export interface TimedStage {
  readonly name: string;
  readonly label: string;
  readonly duration: number;
  readonly depth: number;
  /** What the stage found, such as `hit` for the cache lookup. */
  readonly detail?: string;
}

/** One timed command: a start to its first correct response, or a build or check to its exit. */
export interface TimedCommand {
  /** Milliseconds from spawn to the first correct response or to exit 0; this is judged. */
  readonly wallMs: number;
  /** The CLI's own total from `--timings=json`; absent for a release without it. */
  readonly totalMs?: number;
  /** Top-level stages and their children from `--timings=json`. */
  readonly stages?: readonly TimedStage[];
}

/**
 * One start, build or check case of the development-loop specification: nothing changed, three
 * handlers changed, or an empty cache. `checkUnchanged` is published without a budget.
 */
export type StartBuildCase = (typeof START_BUILD_CASES)[number];

/** Start, build and check times of one size. */
export interface StartBuildMeasurement {
  readonly cases: Readonly<Record<StartBuildCase, TimedCommand>>;
  /** The unchanged start's `cache.outcome` stage said `hit`; false for a release without it. */
  readonly startReused: boolean;
  /** The unchanged build said it was up to date. */
  readonly buildReused: boolean;
  /** The unchanged check said its result came from the cache. */
  readonly checkReused: boolean;
}

/** One run of the commerce measurement. */
export interface CommerceRun {
  readonly run: number;
  readonly loadBefore: LoadSample;
  readonly measured: StartBuildMeasurement;
}

/** The commerce row of the benchmarks page. */
export interface CommerceReport {
  readonly protocol: "relkit.dev-loop-commerce";
  readonly version: 1;
  readonly createdAt: string;
  readonly commit: string | undefined;
  readonly host: BenchmarkHost;
  readonly runs: readonly CommerceRun[];
  /** Median of each case over the runs. */
  readonly median: StartBuildMeasurement;
}

/** Peak resident memory of one process tree in bytes. */
export interface MemoryMeasurement {
  readonly peakBytes: number;
  readonly durationMs: number;
  readonly exitCode: number;
  /** Process-table samples taken; absent in reports from before 2026-12-02. */
  readonly samples?: number;
  /** Longest time between two samples, in milliseconds. */
  readonly longestGapMs?: number;
  /** Samples in which the project's compiler was alive; absent before 2026-12-02. */
  readonly compilerSamples?: number;
  /** Samples in which the compiler was alive beside a process of the check other than its starter. */
  readonly overlapSamples?: number;
}

/** Measurements for one application size. */
export interface SizeMeasurement {
  readonly functions: number;
  readonly reload: ReloadMeasurement;
  readonly check: MemoryMeasurement;
  readonly tsc: MemoryMeasurement;
  /** `check.peakBytes / tsc.peakBytes`, published beside the judged difference. */
  readonly memoryRatio: number;
  /** `check.peakBytes - tsc.peakBytes`; the median over runs is the median of the differences. */
  readonly addedBytes?: number;
  /** Start, build and check times; absent in reports from before 2026-12-15. */
  readonly startBuild?: StartBuildMeasurement;
}

/** Limits for one application size. */
export interface SizeBudget {
  readonly functions: number;
  /** Save-to-serving p95 must stay below this. */
  readonly reloadP95Ms: number;
  /** MiB `relkit check` may add to the peak of the project's own `tsc`. */
  readonly memoryAddedMib: number;
  /** A start with nothing changed must reach its first correct response below this. */
  readonly startUnchangedMs: number;
  /** A build with nothing changed must exit below this. */
  readonly buildUnchangedMs: number;
}

/** One budget violation, carrying the measured value. */
export interface BudgetViolation {
  readonly functions: number;
  readonly metric:
    | "reload-p95"
    | "check-memory"
    | "check-processes"
    | "start-unchanged"
    | "build-unchanged"
    | "missing";
  readonly measured: number;
  readonly limit: number;
  /** True when the miss blocks a release: the 100-function budgets. */
  readonly blocking: boolean;
  readonly message: string;
}

/** Host that produced a report. */
export interface BenchmarkHost {
  readonly bun: string;
  readonly platform: string;
  readonly arch: string;
  readonly os: string;
  readonly cpu: string | undefined;
  readonly cpus: number;
  readonly memoryBytes: number;
  /** `local`, or `github-actions` with the runner image when CI produced the report. */
  readonly runner: string;
}

/** The complete benchmark report. */
export interface DevLoopReport {
  readonly protocol: "relkit.dev-loop-benchmark";
  readonly version: 1;
  readonly createdAt: string;
  /** Commit measured, when known. */
  readonly commit: string | undefined;
  readonly host: BenchmarkHost;
  readonly sizes: readonly SizeMeasurement[];
  readonly budgets: readonly SizeBudget[];
  readonly violations: readonly BudgetViolation[];
  readonly passed: boolean;
}
