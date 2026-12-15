/**
 * Compiles one project generation through preflight, evaluation and normalization.
 * Expected adapter failures become deterministic diagnostics; interruption and
 * defects retain the caller's scope and the public Promise boundary joins cleanup.
 */
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { cliOriginalError, cliTry } from "../cli-errors.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import { projectCapabilitiesLayer } from "../services/project-capabilities.js";
import { evaluateCheckSources, readCheckSources } from "./check-evaluation.js";
import { finishCheckEvaluation } from "./check-normalization.js";
import { finishPendingCheck } from "./check-completion.js";
import { cachedCheckEffect, handBack } from "./check-cached.js";
import { emitCheckResultEffect } from "./check-result.js";
import {
  checkFailureDiagnosticsEffect,
  evaluatorDiagnostics,
  evaluatorWarningDiagnostics,
} from "./check-support.js";
import type { CheckOptions } from "./check.types.js";
export type { CheckOptions } from "./check.types.js";
export type { CheckResult } from "./check-result.types.js";

/**
 * Compiles a project using the caller's compiler, filesystem, and module capabilities.
 * @param options - Project inputs and evaluator policy; no runtime executes during construction.
 * @returns A lazy compilation outcome. Expected adapter failures become diagnostics; interruption and defects escape.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { checkProjectEffect } from "./check.js";
 * import { projectCapabilitiesLayer } from "../services/project-capabilities.js";
 * const checked = await Effect.runPromise(checkProjectEffect({}).pipe(Effect.provide(projectCapabilitiesLayer)));
 * ```
 */
export const checkProjectEffect = Effect.fn("Project.check")(
  function* (options: CheckOptions = {}) {
    const projectRoot = resolve(options.projectRoot ?? process.cwd());
    const generatedDirectory = join(projectRoot, ".relkit", "generated");
    const generationId = options.generationId ?? `cli-check-${crypto.randomUUID()}`;
    const work = Effect.gen(function* () {
      if (options.stage?.kind === "finish") {
        const { check, run } = yield* cliTry("project.stage", options.stage.read);
        return yield* finishPendingCheck(check, run);
      }
      // A configuration passed as a value has no file to hash, so it is never cached.
      const uncached = (options.cache ?? "off") === "off" || options.config !== undefined;
      if (uncached && options.stage?.kind === "lookup")
        return yield* handBack(options.stage, { projectRoot, damaged: false });
      if (uncached) return yield* evaluateProject(projectRoot, options, generationId);
      return yield* cachedCheckEffect({
        projectRoot,
        options,
        run: (next) => evaluateProject(projectRoot, next, generationId),
      });
    });
    return yield* work.pipe(
      Effect.catchTag("CliAdapterError", (error) =>
        Effect.gen(function* () {
          const diagnostics = yield* checkFailureDiagnosticsEffect(
            cliOriginalError(error),
            projectRoot,
            resolve(projectRoot, options.configPath ?? "relkit.config.ts"),
          );
          return yield* emitCheckResultEffect(projectRoot, generatedDirectory, diagnostics);
        }),
      ),
    );
  },
  (effect, _options: CheckOptions = {}) => observeCli("project.check", effect),
);

/**
 * Reads, evaluates and normalizes the project's sources, then completes the check.
 * @param projectRoot - Absolute project root.
 * @param options - Project inputs and evaluator policy.
 * @param generationId - Isolated module generation identity.
 * @returns The check result; adapter failures stay typed for the caller's diagnostics.
 */
const evaluateProject = Effect.fn("Project.evaluateProject")(function* (
  projectRoot: string,
  options: CheckOptions,
  generationId: string,
) {
  const read = yield* readCheckSources(projectRoot, options, generationId);
  // On Node, evaluation would fail at the top of the importing file; the import is the cause.
  if (read.runtimeImports.length > 0)
    return yield* emitCheckResultEffect(
      projectRoot,
      join(projectRoot, read.config.generatedDirectory),
      read.runtimeImports,
    );
  const input = yield* observeCli(
    "project.evaluate",
    evaluateCheckSources(projectRoot, options, generationId, read),
    () => ({ files: read.prefiltered.candidates.length }),
  );
  if (input.evaluator.status === "ok")
    return yield* finishCheckEvaluation(projectRoot, input, options);
  // No type check: its program would see placeholder registries, since normalization did not
  // run, and report errors that only follow from this failure. Syntax errors are not lost:
  // a file that does not parse fails to load and is reported by the evaluator.
  return yield* emitCheckResultEffect(projectRoot, input.outputDirectory, [
    ...evaluatorDiagnostics(input.evaluator.failures, input.discoverySources),
    ...evaluatorWarningDiagnostics(input.evaluator.warnings),
  ]);
});

/**
 * Compiles one project at its established public Promise boundary.
 * @param options - Project inputs, policies, and caller cancellation.
 * @returns Deterministic diagnostic and content-aware artifact results after scoped cleanup.
 * @see {@link checkProjectEffect} for lazy composition.
 */
export function checkProject(options: CheckOptions = {}) {
  return runCliEffect(checkProjectEffect(options), projectCapabilitiesLayer, options.signal);
}

/** Legacy alias for the same public compilation boundary. */
export const runCheck = checkProject;
