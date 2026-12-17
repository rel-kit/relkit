/**
 * Measures `examples/commerce` for the start and build cases of the development-loop benchmark
 * (design D16 of `fast-start-and-build`) on this machine, outside the container, with the
 * example's local defaults: the SQLite database its `dev` script uses, migrated before the first
 * run. It works on a temporary copy of the example's tracked files and `.env.local` that links
 * the example's `node_modules`, so a run that is stopped never leaves the example's files, build,
 * cache or database changed; the copy is removed afterwards. The three changed files are three function modules that get a comment line naming the
 * revision; a start is correct when `GET /announcements` answers with its messages. Each run
 * measures every case once; the row keeps every run, the machine's load before each, and the
 * median of each case, for the benchmarks page.
 *
 * Usage: bun scripts/dev-loop-benchmark/commerce-measure.ts [--runs 3]
 *   [--output apps/docs/data/dev-loop-commerce.json]
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { benchmarkHost } from "./host.js";
import { machineLoad } from "./host-load.js";
import { medianStartBuild } from "./measurement.js";
import { startBuildLine } from "./start-build-cases.js";
import { measureStartAndBuild, type StartBuildProject } from "./start-build-measure.js";
import type { CommerceReport, CommerceRun } from "./benchmark.types.js";

const root = resolve(import.meta.dir, "../..");

/** The example, relative to the repository root. */
const COMMERCE = "examples/commerce";

/** Function modules the changed cases edit, relative to the example. */
const CHANGED_MODULES = [
  "src/services/announcements/functions/get-announcements.function.ts",
  "src/services/orders/functions/get-order.function.ts",
  "src/services/sales/functions/store-sales.function.ts",
] as const;

/** The example's local defaults, as its `dev` script sets them. */
const LOCAL_DEFAULTS = {
  DATABASE_PATH: ".relkit/commerce.sqlite",
  RELKIT_ALLOWED_ORIGINS: "http://127.0.0.1:3000",
} as const;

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
 * Describes the example as a project the cases run on.
 * @param project - Example root.
 * @returns The project; revision `v0` writes back each module as it was.
 */
function commerceProject(project: string): StartBuildProject {
  const original = new Map(
    CHANGED_MODULES.map((file) => [file, readFileSync(join(project, file), "utf8")]),
  );
  return {
    root: project,
    edit: (revision) => {
      for (const [file, text] of original)
        writeFileSync(
          join(project, file),
          revision === "v0" ? text : `${text}// benchmark revision ${revision}\n`,
        );
    },
    probe: () => ({ route: "/announcements", expected: '"messages"' }),
  };
}

/**
 * Runs a command in the example and fails with its output when it fails.
 * @param project - Example root.
 * @param command - Command and arguments.
 */
function prepare(project: string, command: readonly string[]): void {
  const result = Bun.spawnSync([...command], { cwd: project, env: process.env });
  if (result.exitCode !== 0)
    throw new Error(
      `${command.join(" ")} exited ${result.exitCode}.\n${result.stdout}\n${result.stderr}`,
    );
}

/**
 * Copies the example's tracked files and its `.env.local` to a temporary directory and links its
 * dependencies, which resolve to the workspace's packages as they do for the example.
 * @param example - Example root.
 * @returns The copy's root.
 */
function copyExample(example: string): string {
  const copy = mkdtempSync(join(tmpdir(), "relkit-commerce-measure-"));
  const listed = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: example });
  if (listed.exitCode !== 0) throw new Error(`git ls-files failed.\n${listed.stderr}`);
  for (const file of listed.stdout
    .toString()
    .split("\0")
    .filter((entry) => entry !== ""))
    cpSync(join(example, file), join(copy, file), { recursive: true });
  symlinkSync(join(example, "node_modules"), join(copy, "node_modules"), "dir");
  // The local services' addresses that `relkit docker` wrote for the example; it stays on this
  // machine and is removed with the copy.
  if (existsSync(join(example, ".env.local")))
    cpSync(join(example, ".env.local"), join(copy, ".env.local"));
  return copy;
}

/**
 * Reads the checked-out commit.
 * @returns Commit SHA, or undefined outside a Git checkout.
 */
function gitHead(): string | undefined {
  const result = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: root });
  return result.exitCode === 0 ? result.stdout.toString().trim() : undefined;
}

/**
 * Measures the example and writes its row.
 * @returns Exit code.
 */
async function main(): Promise<number> {
  const runs = Number(option("--runs", "3"));
  const output = resolve(option("--output", join(root, "apps/docs/data/dev-loop-commerce.json")));
  const project = copyExample(join(root, COMMERCE));
  const cli = join(root, "packages/cli/dist/bin.js");
  Object.assign(process.env, LOCAL_DEFAULTS);
  const measuredRuns: CommerceRun[] = [];
  try {
    prepare(project, [process.execPath, "src/setup.ts"]);
    prepare(project, [process.execPath, cli, "db", "migrate", "up"]);
    for (let run = 1; run <= runs; run += 1) {
      const loadBefore = machineLoad();
      const measured = await measureStartAndBuild(commerceProject(project), { cli });
      console.error(`Run ${run}: ${startBuildLine(measured)}`);
      measuredRuns.push({ run, loadBefore, measured });
    }
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
  const report: CommerceReport = {
    protocol: "relkit.dev-loop-commerce",
    version: 1,
    createdAt: new Date().toISOString(),
    commit: gitHead(),
    host: benchmarkHost(),
    runs: measuredRuns,
    median: medianStartBuild(measuredRuns.map((one) => one.measured)),
  };
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Median of ${runs} runs: ${startBuildLine(report.median)}`);
  console.log(`Report: ${output}`);
  return 0;
}

if (import.meta.main) process.exit(await main());
