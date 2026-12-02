/**
 * Runs TypeScript and route/event validation after generated declarations exist.
 * Ordinary checks take type errors from the project's own compiler (`tsc` or `tsgo`, TypeScript
 * 5.9 or 7) run as a separate process. RelKit's rules about types (route modules, event sources)
 * are type probes in generated files that the same run checks, so the CLI builds no TypeScript
 * program of its own (`check-probes/`). Prepared checks and projects without a compiler are
 * checked by one in-process program instead (`project-typecheck-program.ts`).
 */
import type { Diagnostic } from "relkit/diagnostics";
import { Effect, Option } from "effect";
import { realpathSync, rmSync } from "node:fs";
import { runCompilerPromise } from "./compatibility.js";
import { planProjectCheck } from "./check-probes/probe-plan.js";
import { readProbeResults } from "./check-probes/probe-results.js";
import type { CheckProbePlan } from "./check-probes/probe.types.js";
import { observeCompiler } from "./observability.js";
import { compilerDiagnostics } from "./project-typecheck-diagnostics.js";
import { typecheckProgramEffect } from "./project-typecheck-program.js";
import type { CheckRules } from "./project-typecheck.types.js";
import { TypecheckInputs } from "./typecheck-inputs.service.js";
import {
  compilerArguments,
  launchedCompilerCommand,
  projectCompilerCommand,
  runProjectCompilerEffect,
  type CompilerRun,
} from "./typescript-compiler.js";
export type { CheckRules } from "./project-typecheck.types.js";
export type { CheckProbePlan } from "./check-probes/probe.types.js";

/**
 * Checks an authored project after generated declarations are available.
 * @param projectRoot - Absolute project root for portable source paths.
 * @param generatedDirectory - Project-relative location of generated route declarations.
 * @param rules - Opt-in check rules from the tooling configuration.
 * @returns A lazy effect that checks an authored project after generated declarations are available; unexpected access failures remain defects.
 */
export const typecheckProjectEffect = Effect.fn("Compiler.typecheckProject")(
  function* (
    projectRoot: string,
    generatedDirectory = ".relkit/generated",
    rules: CheckRules = {},
  ) {
    const journal = yield* Effect.serviceOption(TypecheckInputs);
    if (Option.isSome(journal) || projectCompilerCommand(projectRoot) === undefined)
      return yield* typecheckProgramEffect(projectRoot, generatedDirectory, rules);
    const plan = yield* Effect.sync(() => planProjectCheck(projectRoot, generatedDirectory, rules));
    return plan === undefined ? [] : yield* runCheckPlanEffect(projectRoot, plan);
  },
  (effect, projectRoot, _generatedDirectory = ".relkit/generated", _rules: CheckRules = {}) =>
    observeCompiler("configuration", "typecheckProject", effect, () => ({})),
);

/**
 * Plans a check for a compiler that runs in another process.
 * @param projectRoot - Absolute project root for portable source paths.
 * @param generatedDirectory - Project-relative location of generated route declarations.
 * @param rules - Opt-in check rules from the tooling configuration.
 * @returns The plan and the arguments with which the CLI's runtime runs the compiler on it, or
 *   undefined when there is nothing to run or the compiler has no launcher for the runtime.
 */
export function planTypecheck(
  projectRoot: string,
  generatedDirectory: string,
  rules: CheckRules = {},
): { readonly plan: CheckProbePlan; readonly compilerArgs: readonly string[] } | undefined {
  const launched = launchedCompilerCommand(projectRoot);
  if (launched === undefined) return undefined;
  const plan = planProjectCheck(projectRoot, generatedDirectory, rules);
  return plan && { plan, compilerArgs: [launched[1], ...compilerArguments(plan.configPath)] };
}

/**
 * Runs the project's compiler on a planned check and removes the plan's probe files.
 * @param projectRoot - Absolute project root and working directory of the compiler.
 * @param plan - Plan whose files are on disk.
 * @returns Ordered RelKit and TypeScript diagnostics converted to compiler evidence.
 */
export const runCheckPlanEffect = Effect.fn("Compiler.runCheckPlan")(function* (
  projectRoot: string,
  plan: CheckProbePlan,
) {
  return yield* runProjectCompilerEffect(projectRoot, plan.configPath).pipe(
    Effect.flatMap((run) => finishCheckPlanEffect(projectRoot, plan, run)),
    Effect.ensuring(
      Effect.sync(() => {
        if (plan.directory !== undefined) rmSync(plan.directory, { recursive: true, force: true });
      }),
    ),
  );
});

/**
 * Reads a finished compiler run of a planned check whose probe files are still on disk.
 * @param projectRoot - Absolute project root and working directory of the compiler.
 * @param plan - The plan it checked.
 * @param checked - Its outcome.
 * @returns Ordered RelKit and TypeScript diagnostics converted to compiler evidence.
 */
export const finishCheckPlanEffect = Effect.fn("Compiler.finishCheckPlan")(function* (
  projectRoot: string,
  plan: CheckProbePlan,
  checked: CompilerRun,
) {
  const results = yield* Effect.sync(() => readProbeResults(plan, checked, projectRoot));
  // An error about the configuration is located in the project's own file, not in the one that
  // lists the probes, so the compiler reports it again from there.
  const run =
    results.unlocated && plan.directory !== undefined
      ? yield* runProjectCompilerEffect(projectRoot, plan.projectConfigPath)
      : results.run;
  const physicalRoot = yield* Effect.sync(() => realpathSync(projectRoot));
  return [...results.diagnostics, ...compilerDiagnostics(run, projectRoot, physicalRoot)];
});

/**
 * Checks an authored project after generated declarations are available.
 * @param projectRoot - Absolute project root for portable source paths.
 * @param generatedDirectory - Project-relative location of generated route declarations.
 * @param rules - Opt-in check rules from the tooling configuration.
 * @returns Ordered RelKit and TypeScript diagnostics converted to compiler evidence.
 */
export function typecheckProject(
  projectRoot: string,
  generatedDirectory = ".relkit/generated",
  rules: CheckRules = {},
): Promise<readonly Diagnostic[]> {
  return runCompilerPromise(typecheckProjectEffect(projectRoot, generatedDirectory, rules));
}
