/**
 * Measures `relkit dev` to readiness and `relkit check` with a few handler files changed since
 * the cache was filled, on one generated application (task 3.6 of `fast-start-and-build`).
 * Each run fills the cache with an unchanged command, changes the files, and measures the next
 * command; dev runs first, then check, one at a time. Every run keeps its stage lines, so the
 * report also gives the time outside evaluation, which a per-file cache cannot shorten.
 *
 * Usage: bun scripts/dev-loop-benchmark/changed-files.ts [--size 100] [--runs 5] [--changed 3]
 *   [--output test-results/dev-loop-benchmark/changed-files.json] [--container]
 * `--container` copies the checkout, with this directory's untracked files, onto a volume and
 * runs the same measurement in the reference container with its limits.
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
import {
  editHandlers,
  measureCheck,
  measureDevStart,
  spreadFunctions,
  stageSum,
  type CachedRun,
} from "./cached-run-measure.js";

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

/** One command's runs, unchanged and changed. */
interface CommandRuns {
  readonly unchanged: CachedRun[];
  readonly changed: CachedRun[];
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

/**
 * Summarizes runs: the judged time, evaluation, and the rest with each CLI load at 150 ms.
 * A start is judged by its `--timings` total (process start to readiness); a check by its wall
 * time to exit, because its report's total covers only the process that printed it.
 * @param runs - Measured commands.
 * @param judged - Which time is judged.
 * @returns Medians in milliseconds and every judged time.
 */
function summary(runs: readonly CachedRun[], judged: "total" | "wall") {
  const time = (one: CachedRun) => (judged === "total" ? one.totalMs : one.wallMs);
  const outsideEvaluation = runs.map((one) => time(one) - stageSum(one, ["project.evaluate"]));
  const cliLoadOver150 = runs.map((one) =>
    one.stages
      .filter((stage) => stage.name === "cli.load")
      .reduce((sum, stage) => sum + Math.max(0, stage.duration - 150), 0),
  );
  return {
    judged,
    judgedMs: runs.map((one) => Math.round(time(one))),
    medianMs: median(runs.map(time)),
    medianWallMs: median(runs.map((one) => one.wallMs)),
    medianEvaluateMs: median(runs.map((one) => stageSum(one, ["project.evaluate"]))),
    medianOutsideEvaluationMs: median(outsideEvaluation),
    medianOutsideEvaluationCliAt150Ms: median(
      outsideEvaluation.map((value, index) => value - (cliLoadOver150[index] ?? 0)),
    ),
  };
}

/**
 * Measures in this process's machine or container.
 * @param output - Report path.
 * @returns Exit code.
 */
async function inside(output: string): Promise<number> {
  const size = Number(option("--size", "100"));
  const runs = Number(option("--runs", "5"));
  const changedCount = Number(option("--changed", "3"));
  const appsRoot = join(root, "test-results/dev-loop-benchmark/changed-files-apps");
  const app = generateBenchmarkApp(root, appsRoot, size);
  const cli = join(root, "packages/cli/dist/bin.js");
  const changed = spreadFunctions(app, changedCount);
  const probe = changed[0] ?? 0;
  const dev: CommandRuns = { unchanged: [], changed: [] };
  const check: CommandRuns = { unchanged: [], changed: [] };
  for (let index = 1; index <= runs; index += 1) {
    const before = { function: probe, revision: `d${index - 1}` };
    editHandlers(app, changed, before.revision);
    await measureDevStart(app, before, { cli });
    dev.unchanged.push(await measureDevStart(app, before, { cli }));
    const after = { function: probe, revision: `d${index}` };
    editHandlers(app, changed, after.revision);
    dev.changed.push(await measureDevStart(app, after, { cli }));
    console.error(`dev run ${index}: ${Math.round(dev.changed.at(-1)?.totalMs ?? 0)} ms`);
  }
  for (let index = 1; index <= runs; index += 1) {
    editHandlers(app, changed, `c${index - 1}`);
    await measureCheck(app, { cli });
    check.unchanged.push(await measureCheck(app, { cli }));
    editHandlers(app, changed, `c${index}`);
    check.changed.push(await measureCheck(app, { cli }));
    console.error(`check run ${index}: ${Math.round(check.changed.at(-1)?.wallMs ?? 0)} ms`);
  }
  const report = {
    createdAt: new Date().toISOString(),
    container: process.env.RELKIT_DEV_LOOP_CONTAINER === "1",
    load: machineLoad(),
    size,
    changedFunctions: changed,
    dev: { unchanged: summary(dev.unchanged, "total"), changed: summary(dev.changed, "total") },
    check: {
      unchanged: summary(check.unchanged, "wall"),
      changed: summary(check.changed, "wall"),
    },
    runs: { dev, check },
  };
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ dev: report.dev, check: report.check }, null, 2));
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
  const volume = `relkit-changed-files-${process.pid}-${Date.now().toString(36)}`;
  const scratch = mkdtempSync(join(tmpdir(), "relkit-changed-files-"));
  const list = join(scratch, "files.txt");
  const tracked = run(["git", "ls-files", "-z", "--cached"], { cwd: root });
  const untracked = run(
    ["git", "ls-files", "-z", "--others", "--exclude-standard", "--", "scripts/dev-loop-benchmark"],
    { cwd: root },
  );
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
    const inner = `${CONTAINER_CHECKOUT}/test-results/dev-loop-benchmark/changed-files.json`;
    const passed = process.argv
      .slice(2)
      .filter((part) => part !== "--container")
      .filter((part, index, all) => part !== "--output" && all[index - 1] !== "--output");
    const command = [
      "bun",
      "scripts/dev-loop-benchmark/changed-files.ts",
      ...passed,
      "--output",
      inner,
    ];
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
        `${command.map((part) => `'${part}'`).join(" ")} >&2 && cat ${inner}`,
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
    option("--output", join(root, "test-results/dev-loop-benchmark/changed-files.json")),
  );
  process.exit(await (process.argv.includes("--container") ? container(output) : inside(output)));
}
