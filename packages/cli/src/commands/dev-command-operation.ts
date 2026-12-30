/** Validates initial project evidence before acquiring compiler/session resources; session composition owns runtime lifetimes. */
import { Effect, Ref } from "effect";
import { resolve } from "node:path";
import { cliTry, cliValidation } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { fail, failWith } from "../cli-failure.js";
import type { CliCommandContext } from "../main-support-types.js";
import {
  configuredPortsEffect,
  developmentPortsEffect,
  rejectInspectorPort,
} from "./dev-inspector.js";
import { compileFailure } from "./dev-compile-failure.js";
import { projectSource, withFrames } from "./diagnostic-source.js";
import { parseProjectArgs } from "./project-args.js";
import { telemetryConfigurationFromGraphEffect } from "./dev-telemetry-config.js";
import { checkInitialDevProjectEffect } from "./dev-initial-check.js";
import { runDevCommandSession } from "./dev-command-session.js";
import { CliDevEnvironment } from "../services/dev-environment.service.js";
import { EMAIL_OUTBOX, outboxEntryKeys, PUSH_OUTBOX } from "./outbox-note.js";
import { SEND_EMAILS_VARIABLE } from "./build-server-emails.js";
import { SEND_PUSH_VARIABLE } from "./build-server-push.js";

/**
 * Composes retention, compiler/local services, generated stage, stable session and watcher.
 * @param args - Existing dev command flags.
 * @param context - Scoped invocation cancellation and output policy.
 * @returns The exit status after all session work and native cleanup have joined.
 */
export const devCommandOperationEffect = Effect.fn("Dev.command")(
  function* (args: readonly string[], context: CliCommandContext) {
    const options = yield* cliValidation(() => parseProjectArgs(args, "dev"));
    const projectRoot = resolve(options.projectRoot ?? process.cwd());
    yield* cliTry("dev.ports.resolve", () => rejectInspectorPort(options.inspectorPort));
    const terminal = {
      verbose: options.verbose ?? false,
      color:
        !options.noColor &&
        !context.json &&
        process.env.NO_COLOR === undefined &&
        process.stderr.isTTY === true,
      interactive: context.form?.terminal === true && !context.json,
    };
    // The `.env` helper runs beside the cache lookup; the first server start takes its values.
    yield* (yield* CliDevEnvironment).prefetch(projectRoot);
    // The initial retention check precedes session acquisition. Its CPU-heavy
    // compiler must have a process owner so SIGTERM can interrupt and join it.
    const initial = yield* checkInitialDevProjectEffect(
      projectRoot,
      options.noCache === true ? "refresh" : "reuse",
    );
    const { checked } = initial;
    if (!checked.ok)
      return yield* Effect.fail(
        failWith({
          ...withFrames(compileFailure(checked.diagnostics), projectSource(projectRoot)),
          headline: "The project has errors, so it was not started.",
        }),
      );
    if (
      options.sendEmails === true &&
      outboxEntryKeys(checked.outputs.graph, EMAIL_OUTBOX).length === 0
    )
      return yield* Effect.fail(
        fail(
          "RELKIT_DEV_SEND_EMAILS_NO_ENTRY",
          "relkit dev --send-emails needs an email entry in providers, such as providers: { email: { default: resend() } }.",
        ),
      );
    if (
      options.sendPush === true &&
      outboxEntryKeys(checked.outputs.graph, PUSH_OUTBOX).length === 0
    )
      return yield* Effect.fail(
        fail(
          "RELKIT_DEV_SEND_PUSH_NO_ENTRY",
          "relkit dev --send-push needs a push entry in providers, such as providers: { push: { default: fcm() } }.",
        ),
      );
    // The check holds the loaded configuration, cached or fresh: the CLI does not import it again.
    const ports =
      checked.config === undefined
        ? yield* developmentPortsEffect(projectRoot, options.port, undefined, process.env)
        : yield* observeCli(
            "dev.ports",
            configuredPortsEffect({
              config: checked.config,
              backendPort: options.port,
              source: process.env,
            }),
          );
    // The server reads them: emails and pushes go to a local outbox unless their flag is given.
    if (options.sendEmails === true) process.env[SEND_EMAILS_VARIABLE] = "1";
    else delete process.env[SEND_EMAILS_VARIABLE];
    if (options.sendPush === true) process.env[SEND_PUSH_VARIABLE] = "1";
    else delete process.env[SEND_PUSH_VARIABLE];
    const configuration = yield* Ref.make(
      yield* telemetryConfigurationFromGraphEffect(checked.outputs.graph),
    );
    return yield* runDevCommandSession({
      options,
      projectRoot,
      ports,
      terminal,
      initial,
      configuration,
      context,
    });
  },
  (effect, _args: readonly string[], _context: CliCommandContext) =>
    observeCli("dev.command", effect),
);
