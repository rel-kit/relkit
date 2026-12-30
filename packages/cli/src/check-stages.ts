/**
 * Runs `relkit check` so its memory does not add up (design D14). When the stamps of the last
 * successful check still hold (`check-stamps.ts`), this process loads the CLI and checks in place:
 * an unchanged project is a cache hit with a stored type-check verdict, and no other process
 * starts. Otherwise, or when that lookup misses and hands the check back, the check runs in
 * stages: a CLI process discovers, evaluates and normalizes the project and exits; then the
 * project's own compiler runs beside nothing but this process; then this process loads the CLI and
 * reports both. Until then this process loads none of the CLI.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkStampsHold, currentCheckStamps, keepCheckStamps } from "./check-stamps.js";
import { stageChildren, type StageContext } from "./check-stage-children.js";
import type { ProgressLine } from "create-relkit/progress-line";
import { edgeStep } from "./edge-failure.js";
import { projectRootOf } from "./project-root-option.js";
import {
  CHECK_STAGE_VARIABLE,
  type CheckRun,
  type CheckStageCompiler,
} from "./check-stages.types.js";

const STAGE_FAILED = "RELKIT_CHECK_STAGE_FAILED";

/**
 * Tells whether an invocation is a plain `relkit check`.
 * @param args - Literal CLI arguments.
 * @param environment - Process environment; a stage of a check does not start stages.
 * @returns True when the invocation runs in stages.
 */
export function shouldStageCheck(
  args: readonly string[],
  environment: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return args[0] === "check" && environment[CHECK_STAGE_VARIABLE] === undefined;
}

/**
 * Runs one check, in this process when its stamps hold, and keeps the stamps of a success.
 * @param run - Entry, arguments and how to run the CLI here.
 * @returns Exit status of the check.
 */
export async function runCheck(run: CheckRun): Promise<number> {
  const { entry, args } = run;
  const target = { projectRoot: projectRootOf(args, process.cwd()), args, entry };
  const stamps = args.includes("--no-cache") ? undefined : currentCheckStamps(target);
  const unchanged = checkStampsHold(target.projectRoot, stamps);

  const { status, handedBack } = await runStagedCheck({ ...run, lookFirst: unchanged });

  // A check that held its stamps and ended here leaves them as they are.
  const { projectRoot } = target;
  if (status !== 0) keepCheckStamps(projectRoot, undefined);
  else if (!unchanged || handedBack) keepCheckStamps(projectRoot, currentCheckStamps(target));
  return status;
}

/** How a check ended. */
interface CheckEnd {
  /** Exit status of the stage that ended the check. */
  readonly status: number;
  /** Whether a lookup in this process handed the check back to the stages. */
  readonly handedBack: boolean;
}

/**
 * Runs the stages of one check, after a lookup in this process when its stamps hold.
 * @param check - Entry, arguments, how to run the CLI here, and whether this process looks the
 *   check up before any stage starts.
 * @returns How the check ended.
 */
async function runStagedCheck(
  check: CheckRun & { readonly lookFirst: boolean },
): Promise<CheckEnd> {
  const { lookFirst, ...run } = check;
  const directory = edgeStep(
    STAGE_FAILED,
    `The check could not create a temporary folder in ${tmpdir()}.`,
    () => mkdtempSync(join(tmpdir(), "relkit-check-")),
    "Point the `TMPDIR` variable at a folder you can write to, then run the command again.",
  );
  const children = stageChildren(run, directory);
  try {
    if (lookFirst) {
      const looked = await lookHere(children.context);
      if (looked !== undefined) return looked;
    }
    return await runStages({ context: children.context, handedBack: lookFirst });
  } finally {
    children.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

/**
 * Looks the check up in this process. A stop that comes once the lookup handed the check back
 * ends the check as stopped, in this process, as an interrupted stage would.
 * @param context - The check's stage context.
 * @returns How the check ended, or undefined when the stages run next.
 */
async function lookHere(context: StageContext): Promise<CheckEnd | undefined> {
  const status = await context.timed("check.stage.lookup", () => context.here("lookup"));
  if (!existsSync(context.file("handback"))) return { status, handedBack: false };
  const stopped = context.stopped();
  if (stopped === undefined) return undefined;
  // A lookup the stop interrupted reported it already.
  if (status !== 0) return { status, handedBack: true };
  return { status: await context.here(`stopped-${stopped}`), handedBack: true };
}

/**
 * Prepares the check in a child process, runs the compiler, then finishes the check here, after
 * the compiler has exited, holding only the prepared check.
 * @param staged - The check's stage context, and whether a lookup here handed the check over.
 * @returns How the check ended.
 */
async function runStages(staged: {
  readonly context: StageContext;
  readonly handedBack: boolean;
}): Promise<CheckEnd> {
  const { context, handedBack } = staged;
  const { file, timed } = context;
  const prepared = await timed("check.stage.prepare", () => context.stage("prepare"));
  if (!existsSync(file("compiler"))) return { status: prepared, handedBack };
  const compiler = edgeStep(
    STAGE_FAILED,
    "The check could not read what its first step prepared.",
    () => JSON.parse(readFileSync(file("compiler"), "utf8")) as CheckStageCompiler,
  );
  try {
    // The step failed after it handed the check on, such as in a timer of the project.
    if (prepared !== 0 && context.stopped() === undefined) {
      return { status: prepared, handedBack };
    }

    if (context.stopped() === undefined) {
      const progress = await compilerProgress(context.args);
      const status = await timed("check.stage.compiler", () => context.compile(compiler)).finally(
        () => progress?.clear(),
      );
      edgeStep(STAGE_FAILED, "The check could not keep the result of the type check.", () =>
        writeFileSync(file("exit"), JSON.stringify(status)),
      );
    }
    const stopped = context.stopped();
    const name = stopped === undefined ? "finish" : `stopped-${stopped}`;
    return { status: await context.here(name), handedBack };
  } finally {
    if (compiler.probes !== undefined) rmSync(compiler.probes, { recursive: true, force: true });
  }
}

/**
 * Shows that the check goes on while the compiler runs and no CLI is loaded to say so.
 * @param args - Literal CLI arguments.
 * @returns The started line, or undefined where the output is not for a person.
 */
async function compilerProgress(args: readonly string[]): Promise<ProgressLine | undefined> {
  if (process.stderr.isTTY !== true || process.env.CI || args.includes("--json")) {
    return undefined;
  }

  const { createProgressLine } = await import("create-relkit/progress-line");
  const progress = createProgressLine();
  progress.start("relkit check");

  return progress;
}
