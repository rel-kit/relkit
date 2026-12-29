/** Runs check/build through the existing project service and stable diagnostic presentation. */
import { recordOf } from "./cli-failure.js";
import { Effect } from "effect";
import { formatDiagnosticsEffect } from "relkit/diagnostics";
import { currentCheckStage } from "./commands/check-stage.js";
import type { CheckStage } from "./commands/check.types.js";
import { parseProjectArgs, type ProjectArgs } from "./commands/project-args.js";
import type { CheckCachePolicy } from "./cache/check-cache.types.js";
import { CliProject } from "./services/project.service.js";
import { cliValidation } from "./cli-errors.js";
import { CLI_EXIT_CODES, type CliCommandContext } from "./main-support.js";
import type { CliInvocation } from "./cli-effect-runtime.js";
import type { CheckResult } from "./commands/check.js";
import type { BuildResult } from "./commands/build.js";
import { optionalProjectRoot } from "./command-start.js";
import { checkJsonResult } from "./command-check-outputs.js";
import { authStaleGate, projectRootOf } from "./auth/auth-stale-gate.js";
/**
 * Composes project checking/building and stable diagnostic formatting.
 * @param invocation - Selected check or build invocation.
 * @param context - Result presentation and cancellation.
 * @returns Lazy diagnostic-dependent status requiring CliProject.
 */
export const executeProjectEffect = Effect.fn("Cli.project-command")(function* (
  invocation: CliInvocation,
  context: CliCommandContext,
) {
  const options = yield* cliValidation(() => parseProjectArgs(invocation.args, invocation.command));
  const project = yield* CliProject;
  if (invocation.command === "check") {
    const stage = currentCheckStage();
    // Once, before the compiler: generated auth entities that no longer match the config. The
    // starter's lookup ran it already when it handed the check over.
    const gatedEarlier =
      stage?.kind === "finish" || (stage?.kind === "prepare" && stage.handedOver !== undefined);
    if (!gatedEarlier) {
      const stale = yield* authStaleGate(
        projectRootOf(invocation.args, context.cwd ?? process.cwd()),
      );
      if (stale !== undefined) {
        context.reporter.failure(recordOf(stale));
        return stale.exitCode;
      }
    }
    let pending = false;
    const result = yield* project.check({
      ...optionalProjectRoot(options.projectRoot),
      signal: context.signal,
      cache: cachePolicy(options),
      ...(stage === undefined ? {} : { stage: observed(stage, () => (pending = true)) }),
    });
    // Later stages publish the check: the compiler and the last stage, or all of them.
    if (pending) return CLI_EXIT_CODES.success;
    let human: string | undefined;
    if (!context.json) human = yield* formatCheckResult(result);
    context.reporter.output(
      context.json ? checkJsonResult(result, options.includeOutputs === true) : result,
      human,
    );
    return result.ok ? CLI_EXIT_CODES.success : CLI_EXIT_CODES.failure;
  }
  const result = yield* project.build({
    ...optionalProjectRoot(options.projectRoot),
    ...(options.runtime === undefined ? {} : { runtime: options.runtime }),
    signal: context.signal,
    cache: cachePolicy(options),
  });
  let human: string | undefined;
  if (!context.json) human = yield* formatBuildResult(result);
  context.reporter.output(result, human);
  return result.ok ? CLI_EXIT_CODES.success : CLI_EXIT_CODES.failure;
});

/**
 * Chooses how a command's check uses the cache.
 * @param options - Parsed flags.
 * @returns `refresh` with `--no-cache`, which stores without reading; `reuse` otherwise.
 */
function cachePolicy(options: ProjectArgs): CheckCachePolicy {
  return options.noCache === true ? "refresh" : "reuse";
}

/** Notes that a stage handed its check on, or back to the stages. */
function observed(stage: CheckStage, handedOn: () => void): CheckStage {
  if (stage.kind === "finish") return stage;
  if (stage.kind === "lookup")
    return {
      kind: "lookup",
      handBack: (damaged) => {
        stage.handBack(damaged);
        handedOn();
      },
    };
  return {
    ...stage,
    pending: (check, args) => {
      stage.pending(check, args);
      handedOn();
    },
  };
}

/**
 * Formats stable project-check diagnostics.
 * @param result - Complete check result.
 * @returns Lazy human output with the checked project's actual source authority; a check that
 *   passed prints its warnings and information lines, such as where emails go in development,
 *   above the line that names the checked project.
 */
function formatCheckResult(result: CheckResult) {
  if (result.ok)
    return withWarnings(result, `Checked ${result.projectRoot}`, true).pipe(
      Effect.map((text) =>
        result.cache?.kind === "hit" ? `${cacheLine(result.cache)}\n${text}` : text,
      ),
    );
  return formatDiagnosticsEffect(result.diagnostics, { projectRoot: result.projectRoot }).pipe(
    Effect.map((text) => text || "Application check failed."),
  );
}

/**
 * Formats stable build diagnostics.
 * @param result - Complete build result.
 * @returns Lazy human output with the build's checked project source authority; a build that
 *   succeeded prints its warnings above the line that names the build directory, or says that
 *   the build is up to date when nothing changed since the last one.
 */
function formatBuildResult(result: BuildResult) {
  if (result.ok && result.upToDate === true) return withWarnings(result, "Build is up to date");
  if (result.ok && result.library !== undefined)
    return withWarnings(result, [...result.library, `Built ${result.buildDirectory}`].join("\n"));
  if (result.ok) return withWarnings(result, `Built ${result.buildDirectory}`);
  return formatDiagnosticsEffect(result.diagnostics, { projectRoot: result.projectRoot }).pipe(
    Effect.map((text) => text || "Application build failed."),
  );
}

/**
 * Prints the warnings of a successful check or build above its final line.
 * @param result - A successful result and its diagnostics.
 * @param last - The line that names what was checked or built.
 * @param information - Whether information lines print beside the warnings.
 * @returns Lazy human output.
 */
function withWarnings(result: CheckResult | BuildResult, last: string, information = false) {
  const warnings = result.diagnostics.filter(
    ({ severity }) => severity === "warning" || (information && severity === "info"),
  );
  if (warnings.length === 0) return Effect.succeed(last);
  return formatDiagnosticsEffect(warnings, { projectRoot: result.projectRoot }).pipe(
    Effect.map((text) => (text ? `${text}\n${last}` : last)),
  );
}

/**
 * Writes the one line the cache adds to the human output of a check.
 * @param outcome - A hit.
 * @returns `cache  hit, N files unchanged`.
 */
function cacheLine(outcome: { readonly files: number }): string {
  return `cache  hit, ${outcome.files} files unchanged`;
}
