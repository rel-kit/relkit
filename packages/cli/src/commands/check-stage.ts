/** The CLI's side of a staged check: reads which stage it runs and exchanges the prepared check. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CHECK_STAGE_FILES,
  CHECK_STAGE_VARIABLE,
  type CheckStageCompiler,
} from "../check-stages.types.js";
import { checkStageVariable } from "../check-stage-variable.js";
import { compilerRun, type CompilerRun } from "../compiler/typescript-compiler.js";
import type { CheckStage, PendingCheck } from "./check.types.js";

/**
 * Reads the stage this process runs.
 * @param environment - Process environment; the variable is removed, so no child inherits it.
 * @returns The stage, or undefined when the whole check runs in this process.
 */
export function currentCheckStage(
  environment: Record<string, string | undefined> = process.env,
): CheckStage | undefined {
  const stage = checkStageVariable(environment);
  if (stage === undefined) return undefined;
  delete environment[CHECK_STAGE_VARIABLE];
  const { name, directory } = stage;
  const file = (entry: keyof typeof CHECK_STAGE_FILES) => join(directory, CHECK_STAGE_FILES[entry]);
  if (name === "prepare")
    return {
      kind: "prepare",
      ...handedOver(file("handback")),
      pending: (check, args) => {
        writeFileSync(file("pending"), JSON.stringify(check));
        const compiler: CheckStageCompiler = {
          args,
          cwd: check.projectRoot,
          ...(check.plan.directory === undefined ? {} : { probes: check.plan.directory }),
        };
        writeFileSync(file("compiler"), JSON.stringify(compiler));
      },
    };
  if (name === "lookup")
    return {
      kind: "lookup",
      handBack: (damaged) => writeFileSync(file("handback"), JSON.stringify({ damaged })),
    };
  if (name !== "finish") return undefined;
  return {
    kind: "finish",
    read: (): { readonly check: PendingCheck; readonly run: CompilerRun } => ({
      check: JSON.parse(readFileSync(file("pending"), "utf8")) as PendingCheck,
      run: compilerRun(
        readFileSync(file("stdout"), "utf8"),
        readFileSync(file("stderr"), "utf8"),
        JSON.parse(readFileSync(file("exit"), "utf8")) as number,
      ),
    }),
  };
}

/**
 * Reads what the starter's lookup left when it handed the check over.
 * @param file - The handback file of the stage directory.
 * @returns The prepare stage's `handedOver` field, or nothing when the starter did not look up.
 */
function handedOver(file: string): { readonly handedOver?: { readonly damaged: boolean } } {
  if (!existsSync(file)) return {};
  const { damaged } = JSON.parse(readFileSync(file, "utf8")) as { readonly damaged?: boolean };
  return { handedOver: { damaged: damaged === true } };
}
