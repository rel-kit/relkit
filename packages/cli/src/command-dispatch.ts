/**
 * Selects lazy command domains and supplies only their invocation-owned capabilities. Each
 * domain's modules load when its command runs, not with the CLI (task 4.10 of
 * `fast-start-and-build`): `relkit dev` loads no scaffolding, jobs or database code.
 */
import { thrownOf } from "./cli-cause-evidence.js";
import { recordOf } from "./cli-failure.js";
import { Cause, Effect, Layer } from "effect";
import { cleanupLines } from "./cli-cleanup-presentation.js";
import { cliOriginalError } from "./cli-errors.js";
import { observeCli, runCliEffect } from "./cli-runtime.js";
import { loadCommand } from "./command-load.js";
import { selectToolCommandEffect } from "./command-dispatch-tools.js";
import { projectRootOf } from "./project-root-option.js";
import { CLI_EXIT_CODES, type CliCommandContext } from "./main-support.js";
import type { CliInvocation } from "./cli-effect-runtime.js";

/**
 * Executes the established public Promise dispatch boundary.
 * @param invocation - Parsed command and original arguments.
 * @param context - Existing presentation and cancellation policy.
 * @returns Established exit status after the selected domain's cleanup.
 */
export function executeCommand(
  invocation: CliInvocation,
  context: CliCommandContext,
): Promise<number> {
  const { stderr } = context.io ?? {
    stderr: (line: string) => process.stderr.write(`${line}\n`),
  };

  return runCliEffect(
    executeCommandEffect(invocation, context),
    Layer.empty,
    context.signal,
    (evidence) => cleanupLines(evidence, context.json).forEach((line) => stderr(line)),
  );
}

/**
 * Provides exactly the selected domain inside the caller's invocation scope.
 * @param invocation - Parsed command and original arguments.
 * @param context - Existing presentation and cancellation policy.
 * @returns Lazy command exit status; help never acquires project/runtime domains.
 */
export function executeCommandEffect(
  invocation: CliInvocation,
  context: CliCommandContext,
): Effect.Effect<
  number,
  Effect.Error<ReturnType<typeof selectCommandEffect>>,
  Effect.Services<ReturnType<typeof selectCommandEffect>>
> {
  const selected: Effect.Effect<
    number,
    Effect.Error<ReturnType<typeof selectCommandEffect>>,
    Effect.Services<ReturnType<typeof selectCommandEffect>>
  > = selectCommandEffect(invocation, context);
  return observeCli("invocation.dispatch", selected);
}

/**
 * Selects one lazy domain, retaining each branch's concrete typed failures and services.
 * @param invocation - Parsed command and original arguments.
 * @param context - Existing presentation and cancellation policy.
 * @returns The selected branch; the public wrapper combines its covariant error/service unions.
 */
function selectCommandEffect(invocation: CliInvocation, context: CliCommandContext) {
  const args = invocation.args;
  switch (invocation.command) {
    case "check":
    case "build":
      return loadCommand(
        () =>
          Promise.all([import("./command-project.js"), import("./services/project.service.js")]),
        ([command, project]) =>
          command
            .executeProjectEffect(invocation, context)
            .pipe(Effect.provide(project.projectLiveLayer)),
      );
    case "doctor":
      return loadCommand(
        () =>
          Promise.all([
            import("./commands/doctor.js"),
            import("./commands/doctor-project.service.js"),
          ]),
        ([doctor, service]) =>
          doctor.runDoctorEffect(args, context).pipe(Effect.provide(service.doctorLiveLayer())),
      );
    case "dev":
      // `dev --prepare` is a finite check: no listener, no Inspector, nothing published.
      if (args.includes("--prepare"))
        return loadCommand(
          () =>
            Promise.all([import("./command-project.js"), import("./services/project.service.js")]),
          ([command, project]) =>
            command
              .executeProjectEffect(
                {
                  ...invocation,
                  command: "check",
                  args: args.filter((arg) => arg !== "--prepare"),
                },
                context,
              )
              .pipe(Effect.provide(project.projectLiveLayer)),
        );
      return loadCommand(
        () =>
          Promise.all([
            import("./auth/auth-stale-gate.js"),
            // The server process starts warming up while the command loads (design D9).
            import("./supervisor/candidate-prewarm.js").then((prewarm) => {
              prewarm.startServerPrewarm(projectRootOf(args, context.cwd ?? process.cwd()));

              return prewarm;
            }),
            import("./commands/dev-command.js"),
            import("./services/dev.service.js"),
          ]),
        ([auth, prewarm, dev, service]) =>
          auth.authStaleGate(projectRootOf(args, context.cwd ?? process.cwd())).pipe(
            Effect.flatMap((stale) => {
              if (stale === undefined)
                return dev
                  .runDevCommandEffect(args, context)
                  .pipe(Effect.provide(service.devLiveLayer()));
              context.reporter.failure(stale.failure);
              return Effect.succeed(stale.exitCode);
            }),
            Effect.ensuring(Effect.sync(prewarm.stopServerPrewarm)),
          ),
      );
    case "start":
      return loadCommand(
        () => Promise.all([import("./command-start.js"), import("./commands/start.service.js")]),
        ([start, service]) =>
          start.executeStartEffect(args, context).pipe(Effect.provide(service.startLiveLayer())),
      );
    case "graph":
      return loadCommand(
        () =>
          Promise.all([import("./commands/graph.js"), import("./commands/graph-file.service.js")]),
        ([graph, files]) =>
          reportReadFailure(
            graph.runGraphEffect(args, context).pipe(Effect.provide(files.graphFilesLayer)),
            context,
            "RELKIT_GRAPH_FAILED",
            graph.GRAPH_USAGE_CODES,
          ),
      );
    case "env":
      return loadCommand(
        () =>
          Promise.all([import("./commands/env.js"), import("./commands/env-project.service.js")]),
        ([env, project]) =>
          reportReadFailure(
            env.runEnvEffect(args, context).pipe(Effect.provide(project.environmentProjectLayer)),
            context,
            "RELKIT_ENV_FAILED",
            ["RELKIT_ENV_USAGE"],
          ),
      );
    case "docker":
      return loadCommand(
        () =>
          Promise.all([import("./commands/docker.js"), import("./services/filesystem.service.js")]),
        ([docker, files]) =>
          docker.runDockerEffect(args, context).pipe(Effect.provide(files.fileSystemLayer)),
      );
    case "cache":
      return loadCommand(
        () => Promise.all([import("./commands/cache.js"), import("./cache/cache.service.js")]),
        ([cache, service]) =>
          cache.runCacheEffect(args, context).pipe(Effect.provide(service.cacheLayer)),
      );
    case "client":
      return loadCommand(
        () => Promise.all([import("./commands/client.js"), import("./services/client.service.js")]),
        ([client, service]) =>
          client.runClientEffect(args, context).pipe(Effect.provide(service.clientLiveLayer)),
      );
    case "jobs":
      return loadCommand(
        () => Promise.all([import("./commands/jobs.js"), import("./services/jobs.service.js")]),
        ([jobs, service]) =>
          jobs.runJobsEffect(args, context).pipe(Effect.provide(service.jobsLiveLayer())),
      );
    case "inspector":
      return loadCommand(
        () =>
          Promise.all([
            import("./commands/inspector.js"),
            import("./contributor-process.service.js"),
            import("./services/filesystem.service.js"),
          ]),
        ([inspector, terminal, files]) =>
          inspector
            .runInspectorEffect(args, context)
            .pipe(
              Effect.provide(Layer.merge(terminal.contributorTerminalLayer, files.fileSystemLayer)),
            ),
      );
    default:
      return selectToolCommandEffect(invocation, context);
  }
}

/**
 * Retains each read command's existing terminal error presentation policy.
 * @typeParam E - Typed domain failure.
 * @typeParam R - Explicit domain requirements.
 * @param effect - Native read command.
 * @param context - Existing reporter.
 * @param fallback - Existing unknown-error code.
 * @param usage - Codes of a wrong command line.
 * @returns Lazy reported status; defects are handled only at this terminal policy.
 */
function reportReadFailure<E, R>(
  effect: Effect.Effect<number, E, R>,
  context: CliCommandContext,
  fallback: string,
  usage: readonly string[],
) {
  return effect.pipe(
    Effect.catchCause((cause) =>
      Cause.hasInterruptsOnly(cause)
        ? Effect.failCause(cause)
        : Effect.sync(() => {
            const error = cliOriginalError(thrownOf(cause));
            const failure = recordOf(error, fallback);
            context.reporter.failure(failure);
            return usage.includes(failure.code) ? CLI_EXIT_CODES.usage : CLI_EXIT_CODES.failure;
          }),
    ),
  );
}
