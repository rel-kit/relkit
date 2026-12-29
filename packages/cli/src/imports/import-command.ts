/**
 * The entry of the import commands (design D23, Labs), which `scaffold-command.ts` and
 * `command-dispatch-tools.ts` load on demand: `relkit add service --from` (new, `--all` or
 * `--update`), `relkit add middleware <service>.<word>` and `relkit remove service`. Each parses its
 * arguments, decides whether it may ask, runs, and turns any failure into the printed code and exit
 * status, as `relkit db` does. Interruption is kept as interruption.
 */
import { thrownOf } from "../cli-cause-evidence.js";
import { recordOf } from "../cli-failure.js";
import { Cause, Effect } from "effect";
import { cliValidation } from "../cli-errors.js";
import type { CliCommandContext } from "../main-support.js";
import { importAddEffect } from "./import-add.js";
import { publicFailure } from "./import-codes.js";
import { importAskerOf } from "./import-prompts.js";
import { importRequestOf } from "./import-request.js";
import { importUpdateEffect } from "./import-update.js";
import { middlewareMountEffect } from "./middleware-mount.js";
import { removeServiceEffect } from "./remove-service.js";

/**
 * Runs `relkit add service --from`.
 * @param args - The add arguments, `service` first.
 * @param context - The invocation's presentation, prompts and cancellation.
 * @returns The exit status.
 * @experimental
 */
export const runImportEffect = Effect.fn("Imports.run")(
  function* (args: readonly string[], context: CliCommandContext) {
    const request = yield* parsed(() => importRequestOf(args, context.cwd ?? process.cwd()));
    const asker = importAskerOf(context);

    return request.update
      ? yield* importUpdateEffect(request, context, asker)
      : yield* importAddEffect(request, context, asker);
  },
  (effect, _args, context) => reported(effect, context),
);

/**
 * Runs `relkit add middleware <service>.<word>`.
 * @param args - The add arguments, `middleware` first.
 * @param context - The invocation's presentation, prompts and cancellation.
 * @returns The exit status.
 * @experimental
 */
export const runMiddlewareMountEffect = Effect.fn("Imports.runMiddlewareMount")(
  function* (args: readonly string[], context: CliCommandContext) {
    return yield* middlewareMountEffect(args, context, importAskerOf(context));
  },
  (effect, _args, context) => reported(effect, context),
);

/**
 * Runs `relkit remove service <name>`.
 * @param args - The remove arguments, `service` first.
 * @param context - The invocation's presentation and cancellation.
 * @returns The exit status.
 * @experimental
 */
export const runRemoveServiceEffect = Effect.fn("Imports.runRemoveService")(
  function* (args: readonly string[], context: CliCommandContext) {
    return yield* removeServiceEffect(args, context);
  },
  (effect, _args, context) => reported(effect, context),
);

/**
 * Parses arguments, keeping the parser's coded usage error.
 * @typeParam Value - The parsed value.
 * @param run - The parser, which throws `AddScaffoldError`.
 * @returns The value, or the public failure.
 */
function parsed<Value>(run: () => Value) {
  return cliValidation(() => {
    try {
      return run();
    } catch (error) {
      throw publicFailure(error);
    }
  });
}

/**
 * Prints a failure's code and message and returns its exit status.
 * @typeParam Error - The command's failure.
 * @typeParam Requirements - The command's services.
 * @param effect - The command.
 * @param context - Where to print.
 * @returns The command's status, or the failure's; only interruption still fails.
 */
function reported<Error, Requirements>(
  effect: Effect.Effect<number, Error, Requirements>,
  context: CliCommandContext,
): Effect.Effect<number, Error, Requirements> {
  return effect.pipe(
    Effect.catchCause((cause) => {
      if (Cause.hasInterruptsOnly(cause)) return Effect.failCause(cause);
      const failure = publicFailure(thrownOf(cause));
      return Effect.sync(() => {
        context.reporter.failure(recordOf(failure));
        return failure.exitCode;
      });
    }),
  );
}
