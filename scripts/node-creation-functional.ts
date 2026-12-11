/**
 * Functional Node creation run for every template: after the project is created and installed, it
 * runs the project's tests, `check` and `typecheck`, builds the server for Node, and starts the
 * build until `/_relkit/v1/health/live` answers 200. A template whose server needs the services
 * of its `compose.yaml` does not start here, so its start step is recorded as not run with that
 * reason. The report lists every step as passed, failed or not run, so a capability entry claims
 * exactly the steps that passed.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { checkPasses, testsPass } from "./node-creation-commands.js";
import { freePort, start, stop, waitForOk } from "./node-creation-process.js";
import {
  commands,
  mustSucceed,
  step,
  type Project,
  type StepResult,
} from "./node-creation-steps.js";

/** Steps of the functional run, in order; `create` includes the install. */
export const FUNCTIONAL_STEPS = [
  "create",
  "tests",
  "check",
  "typecheck",
  "build",
  "start and health",
] as const;
export type FunctionalStep = (typeof FUNCTIONAL_STEPS)[number];

/** Outcome of one functional step. */
export interface StepOutcome {
  readonly name: FunctionalStep;
  readonly outcome: "passed" | "failed" | "not run";
  /** Why a step did not run. */
  readonly reason?: string;
}

/** What one functional run on Node recorded. */
export interface NodeCreationReport {
  readonly protocol: "relkit.node-creation-result";
  readonly version: 1;
  readonly release: string;
  readonly template: string;
  readonly manager: "npm" | "pnpm";
  readonly node: string;
  /** Digest of the template bytes the candidate was packed from, when the pack recorded it. */
  readonly templateDigest?: string;
  readonly steps: readonly StepOutcome[];
  /** True when no step failed; steps that could not run are listed, not claimed. */
  readonly passed: boolean;
}

/** Records the functional steps by name as they finish. */
export class FunctionalSteps {
  private readonly outcomes = new Map<FunctionalStep, StepOutcome>();

  /**
   * Runs one functional step and records its outcome.
   * @param name - Functional step.
   * @param body - The step; a thrown error fails it and is rethrown.
   */
  async run(name: FunctionalStep, body: () => Promise<unknown>): Promise<void> {
    try {
      await body();
      this.outcomes.set(name, { name, outcome: "passed" });
    } catch (cause) {
      this.outcomes.set(name, { name, outcome: "failed" });
      throw cause;
    }
  }

  /**
   * Records a step that cannot run here.
   * @param name - Functional step.
   * @param reason - Why it did not run.
   */
  skip(name: FunctionalStep, reason: string): void {
    this.outcomes.set(name, { name, outcome: "not run", reason });
  }

  /** @returns One outcome per functional step; a step never reached did not run. */
  list(): readonly StepOutcome[] {
    return FUNCTIONAL_STEPS.map(
      (name) =>
        this.outcomes.get(name) ?? {
          name,
          outcome: "not run" as const,
          reason: "an earlier step failed",
        },
    );
  }
}

/**
 * Runs the steps after creation.
 * @param project - The created project.
 * @param results - Step collector of the smoke log.
 * @param steps - Functional outcomes.
 */
export async function functionalSteps(
  project: Project,
  results: StepResult[],
  steps: FunctionalSteps,
): Promise<void> {
  await steps.run("tests", () => testsPass(project, results));
  await steps.run("check", () => checkPasses(project, results));
  await steps.run("typecheck", () =>
    step(results, "typecheck exits 0", () =>
      mustSucceed(project, commands(project).script("typecheck")),
    ),
  );
  await steps.run("build", () =>
    step(results, "build for Node", () =>
      mustSucceed(project, commands(project).relkit(["build", "--runtime", "node"])),
    ),
  );
  if (existsSync(join(project.directory, "compose.yaml"))) {
    steps.skip("start and health", "the server needs the services in compose.yaml");
    return;
  }
  await steps.run("start and health", () => serves(project, results));
}

/**
 * Starts the build with `start` until its liveness check answers 200.
 * @param project - The built project.
 * @param results - Step collector.
 */
async function serves(project: Project, results: StepResult[]): Promise<void> {
  await step(results, "start answers /_relkit/v1/health/live", async () => {
    const example = await readFile(join(project.directory, ".env.example"), "utf8").catch(() => "");
    const port = await freePort();
    const env = { ...project.env, ...parseEnv(example), PORT: `${port}` };
    const server = start(commands(project).script("start"), project.directory, env, true);
    try {
      await waitForOk(`http://127.0.0.1:${port}/_relkit/v1/health/live`, server, 60_000);
    } finally {
      await stop(server);
    }
  });
}

/**
 * Reads `KEY=value` lines with a value; comments, blank lines and empty values are skipped.
 * @param text - Contents of an env file.
 * @returns The variables it sets.
 */
export function parseEnv(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/u.exec(line);
    const value = match?.[2]?.replace(/^(["'])(.*)\1$/u, "$2");
    if (match?.[1] !== undefined && value !== undefined && value !== "") values[match[1]] = value;
  }
  return values;
}

/**
 * Writes the report of one functional run.
 * @param path - Report file.
 * @param report - What the run recorded.
 */
export async function writeReport(path: string, report: NodeCreationReport): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(report, null, 2)}\n`);
}
