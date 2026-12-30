import { isFlagOn } from "relkit/diagnostics/failure-printer";
import { VERBOSE_FLAG } from "./cli-root-flags.js";
import { createFailure } from "relkit/diagnostics/failure";
import { Effect } from "effect";
import { observeCli } from "./cli-runtime.js";
import { executeCommandEffect } from "./command-dispatch.js";
import { loadCommand } from "./command-load.js";
import type { CliStatus } from "./cli-interaction.types.js";
import { createCliStatusEffect } from "./cli-status.js";
import { createCliLoggerEffect } from "./cli-logger.js";
import { invocationForm, reporterOf } from "./cli-reporter.js";
import { parseEffectCliEffect, type CliInvocation } from "./cli-effect-runtime.js";
import { usageFailure } from "./cli-usage-errors.js";
import {
  CLI_EXIT_CODES,
  CLI_VERSION,
  helpPayload,
  type CliIo,
  type CliReporter,
  type CliRuntime,
  type CliCommandContext,
} from "./main-support.js";

/**
 * Composes menu resolution, pure parsing and the selected command domain.
 * @param argv - Existing command arguments.
 * @param runtime - Invocation-owned optional injections.
 * @param reporter - Existing result presentation policy.
 * @param io - Invocation-owned native sinks.
 * @param json - Whether machine-readable presentation is selected.
 * @param signal - Combined caller and process cancellation.
 * @returns Lazy CLI status with explicit menu filesystem/prompt requirements.
 */
export const runCliProgram = Effect.fn("Cli.invocation")(
  function* (
    argv: readonly string[],
    runtime: CliRuntime,
    reporter: CliReporter,
    io: CliIo,
    json: boolean,
    signal: AbortSignal,
  ) {
    const menu =
      argv.length === 0 &&
      !json &&
      !(runtime.ci ?? Boolean(process.env.CI)) &&
      (runtime.tty ?? process.stdin.isTTY) === true;
    // The menu and its prompts load only when no command was given at an interactive terminal.
    const input = menu
      ? yield* loadCommand(
          () => import("./root-menu.js"),
          ({ resolveRootMenuEffect }) =>
            resolveRootMenuEffect(argv, {
              enabled: true,
              signal,
              ...(runtime.cwd ? { cwd: runtime.cwd } : {}),
              ...(runtime.promptDriver ? { promptDriver: runtime.promptDriver } : {}),
            }),
        )
      : argv;
    if (hasAction(input, "help", "h") && hasAction(input, "version", "v")) {
      reporter.failure(
        createFailure({
          code: "RELKIT_CLI_USAGE",
          message: "--help and --version are exclusive.",
          fix: { text: "Pass one of them." },
        }),
      );
      return CLI_EXIT_CODES.usage;
    }
    const version = runtime.version ?? CLI_VERSION;
    const parsed = yield* parseEffectCliEffect(input, version);
    if (parsed.error !== undefined) {
      if (parsed.error._tag === "ShowHelp" && parsed.error.errors.length === 0) {
        reporter.output(helpPayload(version, parsed.helpPath), parsed.stdout);
        return CLI_EXIT_CODES.success;
      }
      reporter.failure(usageFailure(parsed.error));
      return CLI_EXIT_CODES.usage;
    }
    if (hasAction(parsed.argv, "version", "v")) {
      reporter.output({ name: "relkit", version }, `relkit ${version}`);
      return CLI_EXIT_CODES.success;
    }
    const shell = actionValue(parsed.argv, "completions");
    if (shell !== undefined) {
      reporter.output(
        { name: "relkit", shell: shell === "sh" ? "bash" : shell, script: parsed.stdout },
        parsed.stdout,
      );
      return CLI_EXIT_CODES.success;
    }
    if (hasAction(parsed.argv, "help", "h") || parsed.invocation === undefined) {
      reporter.output(helpPayload(version, parsed.helpPath), parsed.stdout);
      return CLI_EXIT_CODES.success;
    }
    const { command, args } = parsed.invocation;
    const verbose = isFlagOn(parsed.argv, VERBOSE_FLAG);
    // The root owns the flag; `dev` also raises its log level with it.
    const invocation =
      verbose && command === "dev"
        ? { command, args: [...args, `--${VERBOSE_FLAG}`] }
        : parsed.invocation;

    return yield* executeInvocationEffect(
      invocation,
      { json, verbose, form: invocationForm(parsed.argv, runtime, process.stdout) },
      runtime,
      reporter,
      io,
      signal,
    );
  },
  (effect) => observeCli("invocation.program", effect),
);

/**
 * Owns command presentation and composes exactly one selected domain.
 * @param invocation - Parsed command selection.
 * @param presentation - Machine-readable and verbose presentation.
 * @param runtime - Existing optional native injections.
 * @param reporter - Result and error presentation.
 * @param io - Native sinks.
 * @param signal - Invocation cancellation.
 * @returns Lazy domain exit status after its nested command resources settle.
 */
const executeInvocationEffect = Effect.fn("Cli.command")(
  function* (
    invocation: CliInvocation,
    { json, verbose, form }: Required<Pick<CliCommandContext, "json" | "verbose" | "form">>,
    runtime: CliRuntime,
    reporter: CliReporter,
    io: CliIo,
    signal: AbortSignal,
  ) {
    const log = yield* createCliLoggerEffect(json, io);
    const status = yield* createCliStatusEffect(runtime, json, invocation.command, invocation.args);
    status.start();
    const shown = endedBeforeResult(reporter, status);
    const context: CliCommandContext = {
      command: invocation.command,
      args: invocation.args,
      json,
      verbose,
      form,
      signal,
      tty: runtime.tty ?? process.stdin.isTTY,
      ci: runtime.ci ?? Boolean(process.env.CI),
      ...(runtime.cwd ? { cwd: runtime.cwd } : {}),
      ...(runtime.promptDriver ? { promptDriver: runtime.promptDriver } : {}),
      reporter: shown,
      log,
      io,
      ...(json
        ? {}
        : {
            onProgress: (message: string) =>
              runtime.io ? io.stderr(message) : status.message(message),
          }),
    };
    const scaffold =
      invocation.command === "create" || invocation.command === "add"
        ? yield* loadCommand(
            () => import("./scaffold-command.js"),
            ({ executeScaffoldCommandEffect }) =>
              executeScaffoldCommandEffect(invocation, context, runtime),
          )
        : undefined;
    const result = scaffold ?? (yield* executeCommandEffect(invocation, context));
    // A check stage that hands over prints nothing, and the next one shows its own line.
    status.clear();
    return result;
  },
  (effect) => observeCli("invocation.command", effect),
);

/** Ends the progress line before the command writes its result or its failure. */
function endedBeforeResult(reporter: CliReporter, status: CliStatus): CliReporter {
  return reporterOf({
    output: (value, human) => {
      status.finish(!(isRecord(value) && value["ok"] === false));
      reporter.output(value, human);
    },
    failure: (failure) => {
      status.finish(false);
      reporter.failure(failure);
    },
  });
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

/**
 * Detects an action in the existing normalized argument layout.
 * @param argv - Normalized arguments.
 * @param name - Long action name.
 * @param alias - Optional short action.
 * @returns Whether the action is present.
 */
function hasAction(argv: readonly string[], name: string, alias?: string): boolean {
  return argv.some(
    (entry) => entry === `--${name}` || (alias === undefined ? false : entry === `-${alias}`),
  );
}

/**
 * Reads an action value without altering parser-owned argument normalization.
 * @param argv - Normalized arguments.
 * @param name - Long action name.
 * @returns Optional inline or following value.
 */
function actionValue(argv: readonly string[], name: string): string | undefined {
  const index = argv.findIndex((entry) => entry === `--${name}` || entry.startsWith(`--${name}=`));
  if (index < 0) return undefined;
  return argv[index]!.includes("=") ? argv[index]!.split("=", 2)[1] : argv[index + 1];
}
