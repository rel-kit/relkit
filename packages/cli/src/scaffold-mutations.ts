/** Composes create and add transactions with existing prompt, progress, and consent policies. */
import { Cause, Effect } from "effect";
import { generatorCleanupFailures } from "create-relkit/generator-cleanup";
import { retainCliCleanupFailures } from "./cli-cleanup-evidence.js";
import { failWith, recordOf } from "./cli-failure.js";
import { invocationForm } from "./cli-reporter.js";
import { observeCli } from "./cli-runtime.js";
import {
  createClackPromptDriver,
  formatAddResult,
  formatCreateWarning,
  formatGenerateResult,
  formatScaffoldPlan,
} from "./scaffolding/index.js";
import { CliGenerator } from "./services/generator.service.js";
import { CliInteraction } from "./cli-interaction.service.js";
import { cliAdapterError, cliOriginalError } from "./cli-errors.js";
import { createScaffoldStatusEffect } from "./cli-status.js";
import { rollbackFailure, scaffoldFailure } from "./scaffold-failure.js";
import { showScaffoldPlan, scaffoldProgress } from "./scaffold-presentation.js";
import {
  CLI_EXIT_CODES,
  errorMessage,
  fail,
  type CliCommandContext,
  type CliRuntime,
} from "./main-support.js";

/**
 * Composes name resolution and the generator-owned creation transaction.
 * @param args - Original creation flags.
 * @param context - Invocation presentation and cancellation policy.
 * @param runtime - Existing I/O injection.
 * @returns Lazy exit status; the generator owns exactly one final consent.
 */
export const executeCreateEffect = Effect.fn("Scaffold.create")(
  function* (args: readonly string[], context: CliCommandContext, runtime: CliRuntime) {
    const generator = yield* CliGenerator;
    const interactive = context.tty === true && context.ci !== true && !context.json;
    const prompt = interactive
      ? (context.promptDriver ?? createClackPromptDriver("RELKIT_CREATE_CANCELLED"))
      : undefined;
    const resolved = yield* generator
      .resolveCreate(args, {
        json: context.json,
        interactive,
        signal: context.signal,
        ...(prompt ? { promptDriver: prompt } : {}),
      })
      .pipe(
        Effect.mapError((wrapped) => {
          const error = cliOriginalError(wrapped);
          if (error instanceof Error && "code" in error) {
            return error.code === "RELKIT_CREATE_USAGE" || error.code === "RELKIT_CREATE_UNTESTED"
              ? cliAdapterError("create.resolve", failWith(recordOf(error), CLI_EXIT_CODES.usage))
              : wrapped;
          }
          return cliAdapterError(
            "create.resolve",
            fail("RELKIT_CLI_USAGE", errorMessage(error), CLI_EXIT_CODES.usage),
          );
        }),
      );
    for (const warning of resolved.warnings ?? [])
      context.io?.stderr(formatCreateWarning(warning, invocationForm(args, runtime)).trimEnd());
    const status = yield* createScaffoldStatusEffect(runtime, context.json);
    const result = yield* generator
      .generate(resolved.options, {
        ...context,
        interactive,
        ...(prompt ? { promptDriver: prompt } : {}),
        ...(context.json ? {} : { onProgress: scaffoldProgress(status, runtime, context) }),
      })
      .pipe(keepingCleanupFailures(context));
    status.finish(true, "Project created.");
    if (result !== undefined) context.reporter.output(result, formatGenerateResult(result));
    return CLI_EXIT_CODES.success;
  },
  (effect) => observeCli("scaffold.create", effect),
);

/** A finalizer, since a stop interrupts the generator and nothing after it would run. */
function keepingCleanupFailures({ signal }: CliCommandContext) {
  return <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.onError(effect, (cause) =>
      Effect.sync(() => {
        keepCleanupFailures(Cause.squash(cause), Cause.squash(cause));
        if (signal.aborted) keepCleanupFailures(signal, signal.reason);
      }),
    );
}

/** Hands what the generator could not remove to the invocation, which prints it after the error. */
function keepCleanupFailures(source: unknown, owner: unknown): void {
  retainCliCleanupFailures(
    owner,
    generatorCleanupFailures(cliOriginalError(source)).map(({ operation, cause, files }) => ({
      operation,
      cause: Cause.fail(files === undefined ? cause : rollbackFailure(cause, files)),
    })),
  );
}

/**
 * Composes add planning, explicit consent and owned mutation.
 * @param args - Original add arguments.
 * @param context - Invocation presentation and cancellation policy.
 * @param runtime - Existing I/O injection.
 * @returns Lazy exit status after mutation cleanup.
 */
export const executeAddEffect = Effect.fn("Scaffold.add")(
  function* (args: readonly string[], context: CliCommandContext, runtime: CliRuntime) {
    const generator = yield* CliGenerator;
    const interactive = context.tty === true && context.ci !== true && !context.json;
    const prompt = interactive ? (context.promptDriver ?? createClackPromptDriver()) : undefined;
    const resolved = yield* generator
      .resolveAdd(args, {
        interactive,
        signal: context.signal,
        ...(context.cwd ? { cwd: context.cwd } : {}),
        ...(prompt ? { promptDriver: prompt } : {}),
      })
      .pipe(Effect.mapError((error) => scaffoldFailure(error)));
    const plan = yield* generator
      .planAdd(resolved.request)
      .pipe(Effect.mapError((error) => scaffoldFailure(error, resolved.request)));
    showScaffoldPlan(formatScaffoldPlan(plan), "Planned changes", context, prompt);
    if (resolved.prompted && prompt) {
      const interaction = yield* CliInteraction;
      if (
        !(yield* interaction.confirm(
          prompt,
          { message: "Apply these changes?", initialValue: true },
          context.signal,
        ))
      ) {
        return yield* Effect.fail(
          cliAdapterError(
            "add.consent",
            fail("RELKIT_ADD_CANCELLED", "Scaffolding was cancelled.", CLI_EXIT_CODES.sigint),
          ),
        );
      }
    }
    const status = yield* createScaffoldStatusEffect(runtime, context.json);
    status.start("Applying scaffold...");
    const result = yield* generator
      .applyAdd(plan, {
        signal: context.signal,
        ...(context.json ? {} : { onProgress: scaffoldProgress(status, runtime, context) }),
      })
      .pipe(
        Effect.mapError((error) => scaffoldFailure(error, plan.request)),
        keepingCleanupFailures(context),
      );
    status.finish(true, "Scaffold applied.");
    context.reporter.output(result, formatAddResult(result));
    return 0;
  },
  (effect) => observeCli("scaffold.add", effect),
);
