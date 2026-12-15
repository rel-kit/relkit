/**
 * Measures `relkit build` with nothing changed since the last build, on generated applications
 * (task 5.3 of `fast-start-and-build`, the "Build, nothing changed" budget row), or with
 * `--command check` an unchanged `relkit check` (task 6.1). For each size one command fills the
 * cache and the output, then each measured command runs, judged by its wall time from spawn to
 * exit, and must report that the build is up to date or that the check was a cache hit. Before
 * the fill, `--command check` also measures the peak memory of a check with an empty cache
 * against the project's own `tsc`, as the development-loop benchmark does (task 6.2).
 *
 * Usage: bun scripts/dev-loop-benchmark/unchanged-build.ts [--command build|check]
 *   [--sizes 10,100] [--runs 5] [--output test-results/dev-loop-benchmark/unchanged-build.json]
 *   [--container]
 * `--container` copies the checkout, with its untracked files, onto a volume and runs the same
 * measurement in the reference container with its limits.
 */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { generateBenchmarkApp } from "./app-generator.js";
import { REFERENCE_LIMITS, dockerLimitArguments } from "./container-limits.js";
import {
  buildImage,
  CONTAINER_CHECKOUT,
  engineLoad,
  fillVolume,
  prepareVolume,
  run,
} from "./container-docker.js";
import { machineLoad, quietLoad } from "./host-load.js";
import { parseTimings, type CachedRun } from "./cached-run-measure.js";
import { measurePeakMemory } from "./memory-measure.js";
import type { BenchmarkApp } from "./benchmark.types.js";

const root = resolve(import.meta.dir, "../..");

/**
 * Reads one `--name value` option.
 * @param name - Flag name.
 * @param fallback - Value when the flag is absent.
 * @returns The supplied or default value.
 */
function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : (process.argv[index + 1] ?? fallback);
}

/**
 * Median of a list.
 * @param values - Numbers.
 * @returns The middle value, or the mean of the two middle values.
 */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}

/** The command measured: `build` or `check`. */
const command = option("--command", "build");

/**
 * Runs `relkit build --timings=json` or `relkit check --timings=json` once.
 * @param app - Generated application.
 * @param cli - Path of the built CLI entry.
 * @returns The measured command and whether it said it was up to date or a cache hit.
 * @throws When the command fails.
 */
async function measureBuild(app: BenchmarkApp, cli: string) {
  const startedAt = performance.now();
  const child = Bun.spawn([process.execPath, cli, command, "--timings=json"], {
    cwd: app.root,
    env: { ...process.env, NO_COLOR: "1" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const wallMs = performance.now() - startedAt;
  if (exitCode !== 0)
    throw new Error(`relkit ${command} exited ${exitCode}.\n${stdout}\n${stderr}`);
  const measured: CachedRun = { wallMs, ...parseTimings(stderr) };
  const unchanged = command === "check" ? "cache  hit" : "Build is up to date";
  return { ...measured, upToDate: stdout.includes(unchanged) };
}

/**
 * Measures the peak memory of `relkit check` with an empty cache and of the project's `tsc`.
 * @param app - Generated application, never checked before.
 * @param cli - Path of the built CLI entry.
 * @returns Both peaks and what the check adds, in MiB.
 */
async function measureMemory(app: BenchmarkApp, cli: string) {
  const environment = { ...process.env, NO_COLOR: "1" };
  const check = await measurePeakMemory([process.execPath, cli, "check"], app.root, environment);
  const tscBin = join(app.root, "node_modules/typescript/bin/tsc");
  const tsc = await measurePeakMemory(
    [process.execPath, tscBin, "-p", "tsconfig.json"],
    app.root,
    environment,
  );
  const mib = (bytes: number) => Math.round((bytes / 1_048_576) * 10) / 10;
  return {
    checkPeakMib: mib(check.peakBytes),
    tscPeakMib: mib(tsc.peakBytes),
    addedMib: mib(check.peakBytes - tsc.peakBytes),
    overlapSamples: check.overlapSamples,
  };
}

/**
 * Measures in this process's machine or container.
 * @param output - Report path.
 * @returns Exit code.
 */
async function inside(output: string): Promise<number> {
  const sizes = option("--sizes", "10,100").split(",").map(Number);
  const runs = Number(option("--runs", "5"));
  const appsRoot = join(root, `test-results/dev-loop-benchmark/unchanged-${command}-apps`);
  const cli = join(root, "packages/cli/dist/bin.js");
  const results = [];
  for (const size of sizes) {
    const app = generateBenchmarkApp(root, appsRoot, size);
    const memory = command === "check" ? await measureMemory(app, cli) : undefined;
    const fill = await measureBuild(app, cli);
    const measured = [];
    for (let index = 1; index <= runs; index += 1) {
      const one = await measureBuild(app, cli);
      if (!one.upToDate)
        throw new Error(`${command} ${index} at ${size} functions was not up to date.`);
      measured.push(one);
      console.error(`size ${size} run ${index}: ${Math.round(one.wallMs)} ms`);
    }
    results.push({
      size,
      command,
      ...(memory === undefined ? {} : { memory }),
      fillWallMs: Math.round(fill.wallMs),
      wallMs: measured.map((one) => Math.round(one.wallMs)),
      medianWallMs: Math.round(median(measured.map((one) => one.wallMs))),
      medianTotalMs: Math.round(median(measured.map((one) => one.totalMs))),
      lastStages: measured.at(-1)?.stages ?? [],
    });
  }
  const report = {
    createdAt: new Date().toISOString(),
    container: process.env.RELKIT_DEV_LOOP_CONTAINER === "1",
    load: machineLoad(),
    results,
  };
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  return 0;
}

/**
 * Prepares a volume from the checkout and runs the measurement in the reference container.
 * @param output - Report path on the host.
 * @returns Exit code.
 */
async function container(output: string): Promise<number> {
  const log = (line: string) => console.error(line);
  const image = buildImage(root).split(" ")[0]!;
  const volume = `relkit-unchanged-build-${process.pid}-${Date.now().toString(36)}`;
  const scratch = mkdtempSync(join(tmpdir(), "relkit-unchanged-build-"));
  const list = join(scratch, "files.txt");
  // Untracked files are copied too: the measured change may not be committed yet.
  const tracked = run(["git", "ls-files", "-z", "--cached"], { cwd: root });
  const untracked = run(["git", "ls-files", "-z", "--others", "--exclude-standard"], { cwd: root });
  const files = `${tracked}${untracked}`
    .split("\0")
    .filter((file) => file !== "" && existsSync(join(root, file)));
  writeFileSync(list, files.join("\0"));
  try {
    log(`Preparing volume ${volume}.`);
    fillVolume(
      volume,
      image,
      [`COPYFILE_DISABLE=1 tar --no-xattrs --null -T '${list}' -cf -`],
      root,
    );
    prepareVolume(volume, image, REFERENCE_LIMITS);
    await quietLoad(() => engineLoad(image), 600_000, log);
    const inner = `${CONTAINER_CHECKOUT}/test-results/dev-loop-benchmark/unchanged-build.json`;
    const passed = process.argv
      .slice(2)
      .filter((part) => part !== "--container")
      .filter((part, index, all) => part !== "--output" && all[index - 1] !== "--output");
    const command = ["bun", "scripts/dev-loop-benchmark/unchanged-build.ts", ...passed];
    const text = run(
      [
        "docker",
        "run",
        "--rm",
        ...dockerLimitArguments(REFERENCE_LIMITS),
        "-v",
        `${volume}:${CONTAINER_CHECKOUT}`,
        image,
        "bash",
        "-c",
        `${[...command, "--output", inner].map((part) => `'${part}'`).join(" ")} >&2 && cat ${inner}`,
      ],
      { stream: true },
    );
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, text);
    log(`Report: ${output}`);
    return 0;
  } finally {
    run(["docker", "volume", "rm", "-f", volume]);
  }
}

if (import.meta.main) {
  const output = resolve(
    option("--output", join(root, "test-results/dev-loop-benchmark/unchanged-build.json")),
  );
  process.exit(await (process.argv.includes("--container") ? container(output) : inside(output)));
}
