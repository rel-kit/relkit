/**
 * Builds reference-container measurements for the budget gate's tests: valid runs with the
 * approved limits read back and a quiet host, and the variations a test needs (a limit that
 * was not enforced, a busy host, a slow run, a host with another CPU).
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { REFERENCE_LIMITS } from "../dev-loop-benchmark/container-limits.js";
import { measurementReport } from "../dev-loop-benchmark/measurement.js";
import type {
  BenchmarkHost,
  SizeMeasurement,
  StartBuildMeasurement,
} from "../dev-loop-benchmark/benchmark.types.js";
import type {
  ContainerReport,
  ContainerRun,
  HostActivity,
  HostLoad,
  LimitReadback,
} from "../dev-loop-benchmark/container.types.js";

const MIB = 1_048_576;

/** The readback of a container that enforced every approved limit. */
export const ENFORCED: LimitReadback = Object.freeze({
  cgroupV2: true,
  cpuMax: "400000 100000",
  cpusetEffective: "0-3",
  onlineCpus: 4,
  memoryMax: String(REFERENCE_LIMITS.memoryBytes),
  memorySwapMax: "0",
  kernelMemoryBytes: 16_757_534_720,
  ioMax: ["8:0 rbps=104857600 wbps=104857600 riops=max wiops=max"],
  volumeDevice: "8:1",
  volumeDisk: "8:0",
});

/** A run during which nothing else used the runner. */
export const IDLE: HostActivity = Object.freeze({
  wallSeconds: 300,
  machineCpus: 4,
  hostCpuSeconds: 640,
  containerCpuSeconds: 610,
  otherCpus: 0.1,
  swapOutBytes: 0,
});

/** A quiet 4-CPU runner. */
export const QUIET: HostLoad = Object.freeze({
  at: "2026-12-02T00:00:00.000Z",
  host: { load1: 0.4, load5: 0.9, load15: 0.7, cpus: 4 },
  engine: { load1: 0.4, load5: 0.9, load15: 0.7, cpus: 4 },
});

/**
 * Describes a GitHub runner.
 * @param cpu - CPU model.
 * @returns Host record.
 */
export function runnerHost(cpu = "AMD EPYC 7763 64-Core Processor"): BenchmarkHost {
  return {
    bun: "1.3.10",
    platform: "linux",
    arch: "x64",
    os: "6.11.0-1018-azure",
    cpu,
    cpus: 4,
    memoryBytes: 16_757_534_720,
    runner: "github-actions ubuntu24 20261122.23.1",
  };
}

/**
 * Builds one size of one run.
 * @param functions - Function count.
 * @param p95Ms - Reload p95.
 * @param checkMib - `relkit check` peak in MiB.
 * @returns The measurement.
 */
export function size(functions: number, p95Ms: number, checkMib = 780): SizeMeasurement {
  const tscMib = 320;
  return {
    functions,
    reload: {
      samplesMs: [p95Ms * 0.8, p95Ms],
      medianMs: p95Ms * 0.8,
      p95Ms,
      maximumMs: p95Ms,
      firstStartMs: 3_000,
    },
    check: {
      peakBytes: checkMib * MIB,
      durationMs: 5_000,
      exitCode: 0,
      samples: 240,
      longestGapMs: 40,
    },
    tsc: { peakBytes: tscMib * MIB, durationMs: 400, exitCode: 0, samples: 20, longestGapMs: 30 },
    memoryRatio: checkMib / tscMib,
  };
}

/**
 * Sets the longest sampling pause of a size's check.
 * @param measured - Size measurement.
 * @param gapMs - Pause, or undefined to keep the measurement.
 * @returns The measurement with that pause.
 */
function withCheckGap(measured: SizeMeasurement, gapMs: number | undefined): SizeMeasurement {
  return gapMs === undefined
    ? measured
    : { ...measured, check: { ...measured.check, longestGapMs: gapMs } };
}

/**
 * Builds start and build times: the unchanged cases as given, the others slower.
 * @param startMs - Start with nothing changed.
 * @param buildMs - Build with nothing changed.
 * @returns The measurement, with the unchanged start, build and check reused.
 */
export function startBuild(startMs: number, buildMs: number): StartBuildMeasurement {
  return {
    cases: {
      startUnchanged: { wallMs: startMs, totalMs: startMs - 100 },
      startChanged: { wallMs: startMs * 4 },
      startEmpty: { wallMs: startMs * 5 },
      buildUnchanged: { wallMs: buildMs, totalMs: buildMs - 10 },
      buildChanged: { wallMs: buildMs * 8 },
      buildEmpty: { wallMs: buildMs * 9 },
      checkUnchanged: { wallMs: buildMs + 50 },
    },
    startReused: true,
    buildReused: true,
    checkReused: true,
  };
}

/**
 * Adds start and build times to a size: 400 ms and 300 ms unless the run sets them at 100
 * functions, none for a report from before they existed.
 * @param measured - Size measurement.
 * @param variation - The run's start and build variations.
 * @returns The measurement with those times.
 */
function withStartBuild(measured: SizeMeasurement, variation: RunVariation): SizeMeasurement {
  if (variation.withoutStartBuild === true) return measured;
  const at100 = measured.functions === 100;
  const times = (at100 ? variation.startBuildAt100 : undefined) ?? { startMs: 400, buildMs: 300 };
  const timed = startBuild(times.startMs, times.buildMs);
  const missed = at100 ? variation.cacheMissAt100 : undefined;
  return {
    ...measured,
    startBuild: missed === undefined ? timed : { ...timed, [`${missed}Reused` as const]: false },
  };
}

/** What a fixture run varies. */
export interface RunVariation {
  readonly p95At100: number;
  /** Start and build with nothing changed at 100 functions; 400 ms and 300 ms when absent. */
  readonly startBuildAt100?: { readonly startMs: number; readonly buildMs: number };
  /** No start and build times at any size, as in a report from before they existed. */
  readonly withoutStartBuild?: boolean;
  /** The unchanged case of this command missed the cache at 100 functions. */
  readonly cacheMissAt100?: "start" | "build" | "check";
  readonly checkMibAt100?: number;
  readonly readback?: Partial<LimitReadback>;
  readonly load?: HostLoad;
  readonly activity?: Partial<HostActivity>;
  /** Longest pause of the memory sampler during the 500-function check. */
  readonly checkGapAt500Ms?: number;
}

/**
 * Builds a measurement of three or more runs; the 10 and 500 sizes meet their budgets.
 * @param runs - One variation per run.
 * @param host - Host of the measurement.
 * @param subject - What was measured.
 * @returns The report as the container mode writes it.
 */
export function measurement(
  runs: readonly RunVariation[],
  host: BenchmarkHost = runnerHost(),
  subject = "checkout",
): ContainerReport {
  const containerRuns: ContainerRun[] = runs.map((variation, index) => ({
    run: index + 1,
    loadBefore: variation.load ?? QUIET,
    loadAfter: QUIET,
    activity: { ...IDLE, ...variation.activity },
    readback: { ...ENFORCED, ...variation.readback },
    containerHost: { ...host, runner: "local" },
    sizes: [
      size(10, 250, 300),
      size(100, variation.p95At100, variation.checkMibAt100 ?? 300),
      withCheckGap(size(500, 1_800, 450), variation.checkGapAt500Ms),
    ].map((measured) => withStartBuild(measured, variation)),
    problems: [],
  }));
  return measurementReport({
    createdAt: "2026-12-02T00:00:00.000Z",
    commit:
      subject === "checkout"
        ? "0000000000000000000000000000000000000000"
        : "1111111111111111111111111111111111111111",
    subject,
    checkout: subject === "checkout",
    host,
    container: {
      definition: "scripts/dev-loop-benchmark/Dockerfile",
      image: "relkit-dev-loop-benchmark:fixture (sha256:fixture)",
      engine: {
        version: "29.1.3",
        os: "Ubuntu 24.04.3 LTS",
        kernel: "6.11.0",
        cpus: 4,
        memoryBytes: 16_757_534_720,
        cgroupVersion: "2",
      },
      limits: REFERENCE_LIMITS,
      device: "/dev/sda",
      maxLoadPerCpu: 0.5,
    },
    runs: containerRuns,
  });
}

/**
 * Writes reports to a fresh temporary directory.
 * @param reports - File name to report.
 * @returns The directory.
 */
export function writeReports(reports: Readonly<Record<string, unknown>>): string {
  const directory = mkdtempSync(join(tmpdir(), "relkit-dev-loop-gate-"));
  for (const [name, report] of Object.entries(reports))
    writeFileSync(join(directory, name), `${JSON.stringify(report, null, 2)}\n`);
  return directory;
}
