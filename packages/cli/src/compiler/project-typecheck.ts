/**
 * Runs TypeScript and route/event validation after generated declarations exist.
 * Ordinary checks take type errors from the project's own compiler (`tsc` or `tsgo`, TypeScript
 * 5.9 or 7) run as a separate process. RelKit's rules about types (route modules, event sources)
 * are type probes in generated files that the same run checks, so the CLI builds no TypeScript
 * program of its own (`check-probes/`). Prepared checks and projects without a compiler are
 * checked by one in-process program instead (`project-typecheck-program.ts`).
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { Effect, Option } from "effect";
import { realpathSync, rmSync } from "node:fs";
import { join } from "node:path";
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
import { incrementalTypecheckArguments } from "./typescript-incremental.js";
export type { CheckRules } from "./project-typecheck.types.js";
export type { CheckProbePlan } from "./check-probes/probe.types.js";

/**
 * Checks an authored project after generated declarations are available.
 * @param projectRoot - Absolute project root for portable source paths.
 * @param generatedDirectory - Project-relative location of generated route declarations.
 * @param rules - Opt-in check rules from the tooling configuration.
 * @param state - Name of the compiler's incremental state file in `.relkit/cache/typecheck`, such
 *   as the check mode; without it the compiler keeps no state.
 * @returns A lazy effect that checks an authored project after generated declarations are available; unexpected access failures remain defects.
 */
export const typecheckProjectEffect = Effect.fn("Compiler.typecheckProject")(
  function* (
    projectRoot: string,
    generatedDirectory = ".relkit/generated",
    rules: CheckRules = {},
    state?: string,
  ) {
    const journal = yield* Effect.serviceOption(TypecheckInputs);
    if (Option.isSome(journal))
      return yield* typecheckProgramEffect(projectRoot, generatedDirectory, rules);
    if (projectCompilerCommand(projectRoot) === undefined) {
      const found = yield* typecheckProgramEffect(projectRoot, generatedDirectory, rules);
      return found.some(isTypeError) ? [...found, missingCompiler()] : found;
    }
    const plan = yield* Effect.sync(() => planProjectCheck(projectRoot, generatedDirectory, rules));
    if (plan === undefined) return [];
    return yield* runCheckPlanEffect(projectRoot, plan, compilerState(projectRoot, state));
  },
  (
    effect,
    _projectRoot,
    _generatedDirectory = ".relkit/generated",
    _rules: CheckRules = {},
    _state?: string,
  ) => observeCompiler("configuration", "typecheckProject", effect, () => ({})),
);

const isTypeError = ({ code }: Diagnostic): boolean => /^TS\d+$/u.test(code);

/** Says whose TypeScript found the errors: the editor may show others, or none. */
function missingCompiler(): Diagnostic {
  return createDiagnostic({
    code: "RELKIT_TYPESCRIPT_MISSING",
    severity: "warning",
    message: "The project does not install TypeScript, so RelKit checked it with its own.",
  });
}

/**
 * The incremental flags of a check's compiler run (design D10).
 * @param projectRoot - Absolute project root.
 * @param state - State file name, or none for a run without state.
 * @returns The flags; none without a name or when the project's `tsconfig` sets its own state.
 */
export function compilerState(projectRoot: string, state: string | undefined): readonly string[] {
  if (state === undefined) return [];
  const configPath = join(projectRoot, "tsconfig.json");
  return incrementalTypecheckArguments({ projectRoot, configPath, name: state });
}

/**
 * Plans a check for a compiler that runs in another process.
 * @param projectRoot - Absolute project root for portable source paths.
 * @param generatedDirectory - Project-relative location of generated route declarations.
 * @param rules - Opt-in check rules from the tooling configuration.
 * @param state - Name of the compiler's incremental state file, or none.
 * @returns The plan and the arguments with which the CLI's runtime runs the compiler on it, or
 *   undefined when there is nothing to run or the compiler has no launcher for the runtime.
 */
export function planTypecheck(
  projectRoot: string,
  generatedDirectory: string,
  rules: CheckRules = {},
  state?: string,
): { readonly plan: CheckProbePlan; readonly compilerArgs: readonly string[] } | undefined {
  const launched = launchedCompilerCommand(projectRoot);
  if (launched === undefined) return undefined;
  const plan = planProjectCheck(projectRoot, generatedDirectory, rules);
  if (plan === undefined) return undefined;
  const incremental = compilerState(projectRoot, state);
  return { plan, compilerArgs: [launched[1], ...compilerArguments(plan.configPath, incremental)] };
}

/**
 * Runs the project's compiler on a planned check and removes the plan's probe files.
 * @param projectRoot - Absolute project root and working directory of the compiler.
 * @param plan - Plan whose files are on disk.
 * @param incremental - Flags that keep the compiler's state between runs, or none.
 * @returns Ordered RelKit and TypeScript diagnostics converted to compiler evidence.
 */
export const runCheckPlanEffect = Effect.fn("Compiler.runCheckPlan")(function* (
  projectRoot: string,
  plan: CheckProbePlan,
  incremental: readonly string[] = [],
) {
  return yield* runProjectCompilerEffect(projectRoot, plan.configPath, incremental).pipe(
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
 * @param state - Name of the compiler's incremental state file, or none.
 * @returns Ordered RelKit and TypeScript diagnostics converted to compiler evidence.
 */
export function typecheckProject(
  projectRoot: string,
  generatedDirectory = ".relkit/generated",
  rules: CheckRules = {},
  state?: string,
): Promise<readonly Diagnostic[]> {
  return runCompilerPromise(typecheckProjectEffect(projectRoot, generatedDirectory, rules, state));
}
