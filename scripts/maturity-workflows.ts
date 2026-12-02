/**
 * Reads from the workflows which files their jobs run on which Tier 1 runtime. A job with a runtime
 * matrix (`matrix.runtime.kind` and `matrix.node`) runs its steps on each leg's runtime; a job
 * without one starts the runtime itself, as a container or a deployment does, and counts for all.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { TIER_1, type Tier1Runtime } from "./maturity-coverage.types.js";

interface Step {
  readonly run?: string;
  readonly if?: string;
}
interface Job {
  readonly uses?: string;
  readonly steps?: readonly Step[];
  readonly strategy?: { readonly matrix?: Readonly<Record<string, unknown>> };
}
interface Workflow {
  readonly on?: Readonly<Record<string, unknown>>;
  readonly jobs?: Readonly<Record<string, Job>>;
}

/** One job and, per runtime, the command text its steps run there. */
export interface RuntimeJob {
  readonly workflow: string;
  readonly job: string;
  /** True when the workflow, or one that calls it, runs on a schedule. */
  readonly nightly: boolean;
  readonly commands: Readonly<Partial<Record<Tier1Runtime, string>>>;
}

/** What scripts that choose their own files run, by the words that start them. */
const SCRIPT_FILES: readonly (readonly [RegExp, string])[] = [
  [/runtime-http-suite\.ts --app core .*--tools/u, "tests/core-app/tools/"],
  [/runtime-http-suite\.ts --app core (?!.*--tools)/u, "tests/core-app/tests/"],
  [/runtime-http-suite\.ts --runtime/u, "templates/default/v1/api/tests/integration/"],
  [/node-smoke\/smoke\.mjs/u, "scripts/node-creation-smoke-run.ts"],
  [/run test:container\b/u, "tests/container/"],
];

/**
 * Lists the jobs of a repository's workflows with what they run on each runtime.
 * @param root - Repository root.
 * @returns Jobs of workflows that something triggers.
 */
export function runtimeJobs(root: string): RuntimeJob[] {
  const directory = join(root, ".github/workflows");
  const workflows = new Map(
    (existsSync(directory) ? readdirSync(directory) : [])
      .filter((name) => /\.ya?ml$/u.test(name))
      .map((name) => [
        name,
        Bun.YAML.parse(readFileSync(join(directory, name), "utf8")) as Workflow,
      ]),
  );
  const callers = (called: string): string[] =>
    [...workflows]
      .filter(([, workflow]) =>
        Object.values(workflow.jobs ?? {}).some(
          (job) => job.uses === `./.github/workflows/${called}`,
        ),
      )
      .map(([name]) => name);
  const reached = (name: string, accept: (workflow: Workflow) => boolean): boolean =>
    accept(workflows.get(name)!) || callers(name).some((caller) => reached(caller, accept));
  return [...workflows].flatMap(([name, workflow]) => {
    const triggered = reached(name, (item) =>
      Object.keys(item.on ?? {}).some((event) => event !== "workflow_call"),
    );
    if (!triggered) return [];
    const nightly = reached(name, (item) => item.on?.schedule !== undefined);
    return Object.entries(workflow.jobs ?? {}).map(([job, value]) => ({
      ...{ workflow: name, job, nightly },
      commands: commandsOf(root, value),
    }));
  });
}

/**
 * Tells whether a command text runs a file: names it, names a directory or prefix of it, or names a
 * Vitest configuration above it.
 * @param commands - Command text. @param file - Repository path.
 */
export function runsFile(commands: string, file: string): boolean {
  const words = commands.split(/[\s"'();]+/u);
  return (
    words.some((word, index) => {
      const path = word.replace(/^\.\//u, "");
      if (path === file) return true;
      // A configuration named without a directory belongs to the step's own working directory.
      if (words[index - 1] === "--config")
        return path.includes("/") && file.startsWith(path.slice(0, path.lastIndexOf("/") + 1));
      return path.includes("/") && path.length > 8 && file.startsWith(path);
    }) || SCRIPT_FILES.some(([start, path]) => start.test(commands) && file.startsWith(path))
  );
}

function commandsOf(root: string, job: Job): RuntimeJob["commands"] {
  const legs = legsOf(job);
  return Object.fromEntries(
    legs.map((leg) => [
      leg,
      (job.steps ?? [])
        .filter((step) => runsOnLeg(step, leg))
        .map((step) => expand(root, step.run ?? "", leg))
        .join("\n"),
    ]),
  );
}

function legsOf(job: Job): readonly Tier1Runtime[] {
  const matrix = job.strategy?.matrix ?? {};
  if (Array.isArray(matrix.runtime) && typeof matrix.runtime[0] === "object")
    return (matrix.runtime as { kind: string; node: string }[]).flatMap(({ kind, node }) =>
      TIER_1.filter((runtime) => runtime === (kind === "bun" ? "bun" : `node${node}`)),
    );
  if (Array.isArray(matrix.node))
    return TIER_1.filter((runtime) => (matrix.node as string[]).includes(runtime.slice(4)));
  return TIER_1;
}

function runsOnLeg(step: Step, leg: Tier1Runtime): boolean {
  const kind = /matrix\.runtime\.kind == '(bun|node)'/u.exec(step.if ?? "")?.[1];
  return kind === undefined || leg.startsWith(kind);
}

/** Adds the lines a suite of `runtime-features.sh` or a package script runs to a step's text. */
function expand(root: string, run: string, leg: Tier1Runtime): string {
  const suites = [...run.matchAll(/scripts\/runtime-features\.sh ([\w-]+)/gu)].map((match) =>
    suiteLines(root, match[1]!, leg),
  );
  const scripts = [...run.matchAll(/bun run ([\w:]+)/gu)].map((match) => {
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      readonly scripts?: Readonly<Record<string, string>>;
    };
    return manifest.scripts?.[match[1]!] ?? "";
  });
  return [run, ...suites, ...scripts].join("\n");
}

/**
 * Reads the lines one suite runs on one runtime.
 * @param root - Repository root. @param suite - Suite name. @param leg - Runtime.
 * @returns Its lines, without those of the other runtime's branches.
 */
export function suiteLines(root: string, suite: string, leg: Tier1Runtime): string {
  const file = join(root, "scripts/runtime-features.sh");
  if (!existsSync(file)) return "";
  const body = new RegExp(`^  ${suite}\\)\\n([\\s\\S]*?)^    ;;$`, "mu").exec(
    readFileSync(file, "utf8"),
  )?.[1];
  let skipping = false;
  const lines: string[] = [];
  for (const line of (body ?? "").replace(/\\\n/gu, " ").split("\n")) {
    const only = /if test "\$runtime" = bun; then/u.test(line);
    if (only) skipping = leg !== "bun" && !line.trimEnd().endsWith("fi");
    const elsewhere = only && leg !== "bun";
    if (/^\s*else$/u.test(line)) skipping = leg === "bun";
    else if (/^\s*fi$/u.test(line)) skipping = false;
    else if (!skipping && !elsewhere && !/^\s*#/u.test(line)) lines.push(line);
  }
  return lines.join("\n");
}

/** @param root - Repository root. @returns The names of the suites of `runtime-features.sh`. */
export function suiteNames(root: string): string[] {
  const text = readFileSync(join(root, "scripts/runtime-features.sh"), "utf8");
  return [...text.matchAll(/^ {2}([a-z][\w-]+)\)$/gmu)].map((match) => match[1]!);
}
