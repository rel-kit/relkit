/**
 * Completes a prepared check: its type-check, check levels and the publication of its
 * diagnostics and generated artifacts. A check evaluated now and a check restored from the cache
 * both end here, so the two publish the same bytes. When the type-check runs in another process,
 * the prepare stage hands the check on and the finish stage publishes it.
 */
import { canonicalJson } from "relkit/contracts";
import { sortDiagnostics, type Diagnostic } from "relkit/diagnostics";
import { Effect } from "effect";
import { finishCheckPlanEffect, planTypecheck } from "../compiler/index.js";
import { applyCheckLevels } from "../compiler/check-levels.js";
import type { CompilerRun } from "../compiler/typescript-compiler.js";
import { cliTry } from "../cli-errors.js";
import { CliCompiler } from "../services/compiler.service.js";
import { emitCheckResultEffect } from "./check-result.js";
import { templateTypeDiagnostics } from "./check-template-checks.js";
import type { CheckOptions, PendingCheck, PreparedCheck } from "./check.types.js";
import type { CheckResult } from "./check-result.types.js";

/**
 * Type-checks and publishes a prepared check, or hands it to the next stage.
 * @param prepared - The check before its type-check.
 * @param options - Type-check and stage policy.
 * @returns The published result; for a prepare stage, an unpublished placeholder.
 */
export const completeCheck = Effect.fn("Project.completeCheck")(function* (
  prepared: PreparedCheck,
  options: CheckOptions,
) {
  const { projectRoot } = prepared;
  const { generatedDirectory, check: rules } = prepared.config;
  const { stage } = options;
  if (options.typecheck === false) return yield* publishCheck(prepared, []);
  if (stage?.kind === "prepare") {
    const planned = yield* cliTry("project.typecheckPlan", () =>
      planTypecheck(projectRoot, generatedDirectory, rules),
    );
    if (planned !== undefined) {
      stage.pending({ ...prepared, plan: planned.plan }, planned.compilerArgs);
      // The last stage publishes the check; nothing reads this result.
      return unpublished(prepared);
    }
  }
  const compiler = yield* CliCompiler;
  return yield* publishCheck(
    prepared,
    yield* compiler.typecheck(projectRoot, generatedDirectory, rules),
  );
});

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
  return yield* publishCheck(
    check,
    yield* finishCheckPlanEffect(check.projectRoot, check.plan, run),
  );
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

/** The result of a stage that leaves publication to the last one. */
function unpublished(check: PreparedCheck): CheckResult {
  return {
    ok: true,
    activatable: false,
    projectRoot: check.projectRoot,
    generatedDirectory: check.outputDirectory,
    diagnostics: [],
    outputs: check.outputs,
  };
}
