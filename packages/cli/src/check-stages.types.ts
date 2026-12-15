/** Files the three processes of a staged `relkit check` hand to each other. */

/** Environment variable that tells a CLI process which stage of a check it runs, and where. */
export const CHECK_STAGE_VARIABLE = "RELKIT_CHECK_STAGE";

/** File names inside the stage directory. */
export const CHECK_STAGE_FILES = {
  /** How to run the compiler; present only when the preparation left a type check to run. */
  compiler: "compiler.json",
  /** Present when a lookup in the starter missed and handed the check back to the stages. */
  handback: "handback.json",
  /** The prepared check, read by the last stage. */
  pending: "pending.json",
  stdout: "stdout.txt",
  stderr: "stderr.txt",
  exit: "exit.json",
  /** With `--timings`: the spans the preparing stage recorded. */
  timings: "timings.json",
  /** With `--timings`: when the preparing stage and the compiler ran, measured by the starter. */
  stageTimes: "stage-times.json",
} as const;

/** The compiler run between the stages. */
export interface CheckStageCompiler {
  /** Compiler launcher and its arguments; the starter runs them on its own runtime. */
  readonly args: readonly string[];
  readonly cwd: string;
  /** Generated probe files, removed when the run is interrupted. */
  readonly probes?: string;
}

/**
 * Runs the CLI in this process as one stage of a check.
 * @param stage - Value of the stage variable: `<stage>:<directory>`.
 * @returns Exit status of that run.
 */
export type CheckHere = (stage: string) => Promise<number>;

/** One `relkit check` the starter runs. */
export interface CheckRun {
  /** Absolute CLI entry point. */
  readonly entry: string;
  /** Literal CLI arguments. */
  readonly args: readonly string[];
  /** Runs the CLI in this process. */
  readonly here: CheckHere;
}
