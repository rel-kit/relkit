/**
 * Completes a prepared check: its type-check, check levels and the publication of its
 * diagnostics and generated artifacts. A check evaluated now and a check restored from the cache
 * both end here, so the two publish the same bytes. When the type-check runs in another process,
 * the prepare stage hands the check on and the finish stage publishes it. A type-check that
 * passed under an equal digest is not run again (design D10, `check-typecheck.ts`); a
 * `deferred` check publishes first and hands its type-check to the build (design D11).
 */
import { canonicalJson } from "relkit/contracts";
import { sortDiagnostics, type Diagnostic } from "relkit/diagnostics";
import { Effect, Option } from "effect";
import { finishCheckPlanEffect, planTypecheck, type GeneratedOutputs } from "../compiler/index.js";
import { EMPTY_OUTPUTS } from "../compiler/normalize-types.js";
import { applyCheckLevels } from "../compiler/check-levels.js";
import type { CompilerRun } from "../compiler/typescript-compiler.js";
import { cliTry } from "../cli-errors.js";
import { CliCompiler } from "../services/compiler.service.js";
import { emitCheckResultEffect } from "./check-result.js";
import { templateTypeDiagnostics } from "./check-template-checks.js";
import type { CheckOptions, PendingCheck, PreparedCheck } from "./check.types.js";
import type { DeferredTypecheck } from "./check-deferred.types.js";
import {
  rememberVerdictEffect,
  typecheckLookupEffect,
  typecheckState,
  type TypecheckLookup,
} from "./check-typecheck.js";
import type { CheckResult } from "./check-result.types.js";

/**
 * Type-checks and publishes a prepared check, or hands it to the next stage.
 * @param prepared - The check before its type-check.
 * @param options - Type-check, cache and stage policy.
 * @returns The published result; for a prepare stage, an unpublished placeholder.
 */
export const completeCheck = Effect.fn("Project.completeCheck")(function* (
  prepared: PreparedCheck,
  options: CheckOptions,
) {
  if (options.typecheck === false) return yield* publishCheck(prepared, []);
  if (options.typecheck === "deferred") {
    if (options.onDeferredTypecheck !== undefined)
      yield* options.onDeferredTypecheck(deferredTypecheck(prepared, options));
    return yield* publishCheck(prepared, []);
  }
  const lookup = yield* typecheckLookupEffect(prepared, options);
  const { stage } = options;
  if (Option.isNone(lookup.stored) && stage?.kind === "prepare") {
    const { projectRoot } = prepared;
    const { generatedDirectory, check: rules } = prepared.config;
    const planned = yield* cliTry("project.typecheckPlan", () =>
      planTypecheck(projectRoot, generatedDirectory, rules, typecheckState(options)),
    );
    if (planned !== undefined) {
      // The last stage stores the verdict, so it gets the digest the compiler runs under.
      const record = Option.getOrUndefined(lookup.record);
      const typecheck =
        record === undefined ? {} : { typecheck: { mode: modeOf(options), record } };
      stage.pending({ ...prepared, plan: planned.plan, ...typecheck }, planned.compilerArgs);
      // The last stage publishes the check; nothing reads this result.
      return unpublishedResult(prepared);
    }
  }
  return yield* typecheckAndPublish(prepared, options, lookup);
});

/**
 * Builds the type-check a `deferred` check hands to its caller.
 * @param prepared - The check, already published without type diagnostics.
 * @param options - Its cache policy, mode and key.
 * @returns The type-check, which publishes the check again with its diagnostics.
 */
function deferredTypecheck(prepared: PreparedCheck, options: CheckOptions): DeferredTypecheck {
  return Effect.gen(function* () {
    const lookup = yield* typecheckLookupEffect(prepared, options);
    const result = yield* typecheckAndPublish(prepared, options, lookup);

    return { result, record: lookup.record };
  });
}

/**
 * Publishes a check with a stored verdict's diagnostics, or runs the compiler, publishes the
 * check with its diagnostics and stores the verdict when the digest still holds.
 * @param prepared - The check before its type-check.
 * @param options - Its cache policy and mode.
 * @param lookup - The digest and stored verdict found before the compiler would run.
 * @returns The published result.
 */
const typecheckAndPublish = Effect.fn("Project.typecheckAndPublish")(function* (
  prepared: PreparedCheck,
  options: CheckOptions,
  lookup: TypecheckLookup,
) {
  if (Option.isSome(lookup.stored)) return yield* publishCheck(prepared, lookup.stored.value);
  const typeDiagnostics = yield* runTypecheck(prepared, options);
  const result = yield* publishCheck(prepared, typeDiagnostics);
  yield* rememberVerdictEffect(prepared, typeDiagnostics, {
    mode: modeOf(options),
    record: lookup.record,
  });
  return result;
});

/**
 * Runs the project's compiler on a prepared check in this process.
 * @param prepared - The check.
 * @param options - Its cache policy and mode, which name the compiler's incremental state.
 * @returns The type-check's diagnostics.
 */
function runTypecheck(prepared: PreparedCheck, options: CheckOptions) {
  return Effect.gen(function* () {
    const compiler = yield* CliCompiler;
    const { generatedDirectory, check: rules } = prepared.config;
    return yield* compiler.typecheck(
      prepared.projectRoot,
      generatedDirectory,
      rules,
      typecheckState(options),
    );
  });
}

/** The check mode, which names the type-check's verdict. */
function modeOf(options: CheckOptions): string {
  return options.mode ?? "development";
}

/**
 * Finishes a prepared check with the outcome of its compiler.
 * @param check - Check another process prepared.
 * @param run - Outcome of the compiler.
 * @returns Content-aware generated artifact results and sorted diagnostics.
 */
export const finishPendingCheck = Effect.fn("Project.finishPendingCheck")(function* (
  check: PendingCheck,
  run: CompilerRun,
) {
  const typeDiagnostics = yield* finishCheckPlanEffect(check.projectRoot, check.plan, run);
  const result = yield* publishCheck(check, typeDiagnostics);
  if (check.typecheck !== undefined)
    yield* rememberVerdictEffect(check, typeDiagnostics, {
      mode: check.typecheck.mode,
      record: Option.some(check.typecheck.record),
    });
  return result;
});

/** Publishes the diagnostics and artifacts of a check whose type diagnostics are known. */
const publishCheck = Effect.fn("Project.publishCheck")(function* (
  check: PreparedCheck,
  typeDiagnostics: readonly Diagnostic[],
) {
  const diagnostics = sortDiagnostics(
    applyCheckLevels(
      [...templateTypeDiagnostics(typeDiagnostics, check.projectRoot), ...check.diagnostics],
      check.config.check,
    ),
  );
  const result = yield* emitCheckResultEffect(
    check.projectRoot,
    check.outputDirectory,
    diagnostics,
    { ...check.outputs, diagnostics: `${canonicalJson(diagnostics)}\n` },
    check.graphHash,
    check.config,
  );

  return check.cache === undefined ? result : { ...result, cache: check.cache };
});

/**
 * The result of a stage that leaves publication to a later one; nothing reads it.
 * @param check - The project root, and the outputs and their directory when they are known.
 * @returns A passing, unpublished result with no diagnostics.
 */
export function unpublishedResult(check: {
  readonly projectRoot: string;
  readonly outputDirectory?: string;
  readonly outputs?: GeneratedOutputs;
}): CheckResult {
  return {
    ok: true,
    activatable: false,
    projectRoot: check.projectRoot,
    generatedDirectory: check.outputDirectory ?? "",
    diagnostics: [],
    outputs: check.outputs ?? EMPTY_OUTPUTS,
  };
}
