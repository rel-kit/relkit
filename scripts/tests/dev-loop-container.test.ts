/**
 * Covers how a reference-container measurement is judged: the median of three runs, the
 * gate's refusal of an invalid measurement, and the regression check against the previous
 * release. Runner values in the comparison cases are
 * the phase 1 measurements of meet-1-0-criteria (evidence/reload-baseline).
 */
import { expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { median } from "../dev-loop-benchmark/measurement.js";
import { compareWithRelease } from "../dev-loop-benchmark/release-comparison.js";
import { measurement, QUIET, runnerHost, writeReports } from "./dev-loop-container.fixture.js";

const root = resolve(import.meta.dir, "../..");

/**
 * Runs the budget gate.
 * @param args - Gate arguments.
 * @returns Exit code and output.
 */
function gate(args: readonly string[]): { code: number; stdout: string; stderr: string } {
  const result = Bun.spawnSync([process.execPath, "scripts/check-dev-loop-budgets.ts", ...args], {
    cwd: root,
  });
  return {
    code: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

/**
 * Builds three runs with one 100-function p95 each.
 * @param values - Reload p95 of each run.
 * @param checkMib - `relkit check` peak of each run.
 * @returns Run variations.
 */
function runs(values: readonly number[], checkMib = 780) {
  return values.map((p95At100) => ({ p95At100, checkMibAt100: checkMib }));
}

test("the gate refuses a run whose limit was not enforced, also in advisory mode", () => {
  const report = measurement([
    { p95At100: 900 },
    { p95At100: 910, readback: { memoryMax: "8589934592" } },
    { p95At100: 920 },
  ]);
  expect(report.valid).toBe(false);
  const directory = writeReports({ "report.json": report });
  try {
    for (const advisory of [[], ["--advisory"]]) {
      const result = gate([...advisory, "--report", join(directory, "report.json")]);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(
        "Refused: Run 2: Memory: memory.max is 8589934592, not 6442450944.",
      );
      expect(result.stderr).toContain("The budgets were not judged");
      expect(result.stdout).not.toContain("budget holds");
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the gate refuses a measurement started on a busy host, and a stored verdict is not trusted", () => {
  const busy = { ...QUIET, host: { ...QUIET.host, load1: 3.1 } };
  const report = {
    ...measurement([{ p95At100: 900 }, { p95At100: 900, load: busy }, { p95At100: 900 }]),
    valid: true,
    problems: [],
  };
  const directory = writeReports({ "report.json": report });
  try {
    const result = gate(["--report", join(directory, "report.json")]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "Refused: Run 2: Load: the host's 1-minute load was 3.10 on 4 CPUs",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the gate refuses a measurement during which other work started", () => {
  const report = measurement([
    { p95At100: 900 },
    { p95At100: 900 },
    { p95At100: 2_200, activity: { otherCpus: 2.9, swapOutBytes: 945 * 1_048_576 } },
  ]);
  const directory = writeReports({ "report.json": report });
  try {
    const result = gate(["--advisory", "--report", join(directory, "report.json")]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("Refused: Run 3: Load: other work used 2.90 CPUs");
    expect(result.stderr).toContain("Refused: Run 3: Memory: the host swapped out 945 MiB");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the gate refuses a run whose memory sampler paused", () => {
  // The paused sampler of Bun 1.3.10: 155 s without a sample after relkit check exited.
  const report = measurement([
    { p95At100: 900 },
    { p95At100: 900, checkGapAt500Ms: 155_000 },
    { p95At100: 900 },
  ]);
  expect(report.problems).toEqual([
    "Run 2: Memory: 500 functions, check: sampling paused for 155000 ms, above 1000 ms.",
  ]);
});

test("the gate refuses a native report and a measurement of fewer than three runs", () => {
  const native = {
    protocol: "relkit.dev-loop-benchmark",
    version: 1,
    host: runnerHost(),
    sizes: [],
  };
  const directory = writeReports({
    "native.json": native,
    "two.json": measurement([{ p95At100: 900 }, { p95At100: 900 }]),
  });
  try {
    expect(gate(["--report", join(directory, "native.json")]).stderr).toContain(
      "was not measured in the reference container",
    );
    expect(gate(["--report", join(directory, "two.json")]).stderr).toContain(
      "A measurement is 3 runs; this one has 2.",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the gate refuses a checkout without start and build times or with a cache miss", () => {
  const older = [900, 900, 900].map((p95At100) => ({ p95At100, withoutStartBuild: true }));
  const withoutTimes = measurement(older);
  expect(withoutTimes.valid).toBe(false);
  expect(withoutTimes.problems).toContain(
    "Run 1: Start and build: 100 functions: no start and build times.",
  );
  const missed = measurement([
    { p95At100: 900, cacheMissAt100: "start" },
    { p95At100: 900, cacheMissAt100: "build" },
    { p95At100: 900, cacheMissAt100: "check" },
  ]);
  expect(missed.problems).toEqual([
    "Run 1: Start and build: 100 functions: relkit dev with nothing changed did not reuse the cache.",
    "Run 2: Start and build: 100 functions: relkit build with nothing changed did not reuse the cache.",
    "Run 3: Start and build: 100 functions: relkit check with nothing changed did not reuse the cache.",
  ]);
  // A previous release is measured without them: v1.3.1 has no cache.
  expect(measurement(older, runnerHost(), "release v1.3.1").valid).toBe(true);
  // The gate recomputes the verdict, so a stored report that claims to be valid is refused too.
  const directory = writeReports({
    "report.json": { ...withoutTimes, valid: true, problems: [] },
    "missed.json": { ...missed, valid: true, problems: [] },
  });
  try {
    const refused = gate(["--advisory", "--report", join(directory, "report.json")]);
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain(
      "Refused: Run 2: Start and build: 10 functions: no start and build times.",
    );
    expect(gate(["--report", join(directory, "missed.json")]).stderr).toContain(
      "Refused: Run 1: Start and build: 100 functions: relkit dev with nothing changed did not reuse the cache.",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the median of three runs decides, and every run is kept and printed", () => {
  expect(median([940, 1_210, 960])).toBe(960);
  const report = measurement(runs([940, 1_210, 960], 300));
  expect(report.runs.map((run) => run.sizes[1]?.reload.p95Ms)).toEqual([940, 1_210, 960]);
  expect(report.sizes[1]?.reload.p95Ms).toBe(960);
  // The stored median is not trusted either: the gate recomputes it from the runs.
  const directory = writeReports({ "report.json": { ...report, sizes: [] } });
  try {
    const result = gate(["--report", join(directory, "report.json")]);
    expect(result.code).toBe(0);
    for (const value of ["940.0", "1210.0", "960.0"])
      expect(result.stdout).toContain(`100 functions: reload p95 ${value} ms`);
    expect(result.stdout).toContain("Median of 3 runs, 100 functions: reload p95 960.0 ms");
    expect(result.stdout).toContain("Every development-loop budget holds.");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const twoSlow = measurement(runs([940, 1_210, 1_005], 300));
  expect(twoSlow.violations.map((violation) => violation.message)).toEqual([
    expect.stringContaining("reload p95 1005.0 ms is not below 1000 ms"),
  ]);
});

test("the regression check fails above 15 percent and names both values", () => {
  // 0.9.0 on an EPYC 9V74 runner, and the same runs with 250 ms injected into each save.
  const previous = measurement(
    runs([1_337, 1_233, 1_264]),
    runnerHost("AMD EPYC 9V74"),
    "release v0.9.0",
  );
  const delayed = measurement(runs([1_587, 1_483, 1_514]), runnerHost("AMD EPYC 9V74"));
  const result = compareWithRelease(delayed, previous);
  expect(result.comparable).toBe(true);
  expect(result.failures).toEqual([
    expect.stringContaining(
      "reload p95: 1514.0 ms at 0000000000000000000000000000000000000000 against 1264.0 ms at release v0.9.0 (+19.8%, limit +15%)",
    ),
  ]);
  // The stale-restart regression phase 1 found: main against 0.9.0 on the same runner.
  const regressed = measurement(runs([1_695, 1_569, 1_468]), runnerHost("AMD EPYC 9V74"));
  expect(compareWithRelease(regressed, previous).failures[0]).toContain("+24.1%");
  const heavier = measurement(runs([1_264, 1_264, 1_264], 920), runnerHost("AMD EPYC 9V74"));
  expect(compareWithRelease(heavier, previous).failures[0]).toContain(
    "relkit check peak memory: 920.0 MiB",
  );
});

test("the regression check fails an unchanged start or build more than 15 percent slower", () => {
  const host = runnerHost("AMD EPYC 9V74");
  const timed = (startMs: number, buildMs: number) =>
    [0, 1, 2].map(() => ({ p95At100: 1_264, startBuildAt100: { startMs, buildMs } }));
  const previous = measurement(timed(900, 400), host, "release v1.0.0");
  const slowerStart = compareWithRelease(measurement(timed(1_040, 400), host), previous);
  expect(slowerStart.failures).toEqual([
    expect.stringContaining(
      "start with nothing changed: 1040.0 ms at 0000000000000000000000000000000000000000 against 900.0 ms at release v1.0.0 (+15.6%, limit +15%)",
    ),
  ]);
  const slowerBuild = compareWithRelease(measurement(timed(900, 470), host), previous);
  expect(slowerBuild.failures).toEqual([
    expect.stringContaining("build with nothing changed: 470.0 ms"),
  ]);
  const within = compareWithRelease(measurement(timed(1_030, 455), host), previous);
  expect(within.failures).toEqual([]);
  expect(within.lines).toHaveLength(4);
  // A release measured before the start and build times existed is compared on the rest only.
  const older = measurement(
    runs([1_264, 1_264, 1_264]).map((run) => ({ ...run, withoutStartBuild: true })),
    host,
    "release v0.10.0",
  );
  expect(older.valid).toBe(true);
  expect(compareWithRelease(measurement(timed(5_000, 5_000), host), older).lines).toHaveLength(2);
});

test("the regression check passes on the spread of identical code on one runner", () => {
  // Phase 1, one Xeon 6975P-C runner: v0.10.0's code (183dcab9c) and the next merge (80562cb41).
  const host = runnerHost("INTEL(R) XEON(R) 6975P-C");
  const previous = measurement(runs([1_459, 1_233, 1_356], 771), host, "release v0.10.0");
  const current = measurement(runs([1_410, 1_412, 1_242], 760), host);
  const result = compareWithRelease(current, previous);
  expect(result.failures).toEqual([]);
  expect(result.lines[0]).toContain("+4.0%");
  // Main without the stale restarts against 0.9.0, one EPYC 9V45 runner: one run 12 percent slower.
  const before = measurement(runs([1_086, 1_140, 1_062]), runnerHost("AMD EPYC 9V45"), "release");
  const after = measurement(runs([986, 1_221, 1_071]), runnerHost("AMD EPYC 9V45"));
  expect(compareWithRelease(after, before).failures).toEqual([]);
});

test("the spread between runners of 1.1 is never compared: another CPU is refused", () => {
  // The same code measured 17 minutes apart on two runners: 2010 ms and 1017 ms.
  const previous = measurement(
    runs([2_010, 2_010, 2_010]),
    runnerHost("Intel(R) Xeon(R) Platinum 8370C"),
    "release",
  );
  const current = measurement(runs([1_017, 1_017, 1_017]), runnerHost("AMD EPYC 9V45"));
  const result = compareWithRelease(current, previous);
  expect(result.comparable).toBe(false);
  expect(result.failures[0]).toContain("only a measurement on the same runner is compared");
});

test("the gate fails a regression against the previous release in advisory mode too", () => {
  const host = runnerHost("AMD EPYC 9V74");
  const directory = writeReports({
    "report.json": measurement(runs([1_587, 1_483, 1_514], 300), host),
    "previous.json": measurement(runs([1_337, 1_233, 1_264], 300), host, "release v0.10.0"),
    "same.json": measurement(runs([1_300, 1_250, 1_280], 300), host),
  });
  try {
    const failed = gate([
      "--advisory",
      "--report",
      join(directory, "report.json"),
      "--previous",
      join(directory, "previous.json"),
    ]);
    expect(failed.code).toBe(1);
    expect(failed.stderr).toContain("Regression: 100 functions, reload p95: 1514.0 ms");
    const passed = gate([
      "--advisory",
      "--report",
      join(directory, "same.json"),
      "--previous",
      join(directory, "previous.json"),
    ]);
    expect(passed.code).toBe(0);
    expect(passed.stdout).toContain(
      "Within 15 percent of the previous release on the same runner.",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
