/**
 * Functional Node creation run for every template: after the project is created and installed, it
 * runs the project's tests, `check` and `typecheck`, builds the server for Node, and starts the
 * build with `start` until `/_relkit/v1/health/live` answers 200. That liveness check does not
 * need the Redis or Postgres a template's `compose.yaml` runs, so every template runs every step.
 * The report lists every step as passed, failed or not run (after an earlier failure), so a
 * capability entry claims exactly the steps that passed.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseEnv as parseEnvFile } from "node:util";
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
   * @returns What the step returned.
   */
  async run<T>(name: FunctionalStep, body: () => Promise<T>): Promise<T> {
    try {
      const value = await body();
      this.outcomes.set(name, { name, outcome: "passed" });
      return value;
    } catch (cause) {
      this.outcomes.set(name, { name, outcome: "failed" });
      throw cause;
    }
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
 * Creates the project as the `create` step alone, then runs the steps after it, so a later failure
 * is recorded against its own step only.
 * @param steps - Functional outcomes.
 * @param create - Creates and installs the project.
 * @param after - The steps after creation.
 */
export async function runFunctional<P>(
  steps: FunctionalSteps,
  create: () => Promise<P>,
  after: (project: P, steps: FunctionalSteps) => Promise<void>,
): Promise<void> {
  const project = await steps.run("create", create);
  await after(project, steps);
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
 * Reads an env file with Node's own parser, then leaves out empty values. An empty value in
 * `.env.example` (`REDIS_URL=`, `DATABASE_URL=`) marks a service connection the user fills in:
 * passing it as an empty string would give `start` a connection no configured project has, while
 * leaving it unset matches a project that has not configured that service, which the liveness
 * check does not need.
 * @param text - Contents of an env file.
 * @returns The variables it sets to a value.
 */
export function parseEnv(text: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(parseEnvFile(text)).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== "",
    ),
  );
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
