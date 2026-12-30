/** Runs the scoped interactive dev session at the command edge; `--prepare` is a check, dispatched before. */
import { Effect } from "effect";
import { runCliEffect } from "../cli-runtime.js";
import { CliDev, devLiveLayer } from "../services/dev.service.js";
import type { CliCommandContext } from "../main-support-types.js";

/**
 * Executes the development session through one explicit native domain.
 * @param args - Existing dev flags.
 * @param context - Invocation cancellation and output policy.
 * @returns The exit status after the session's resources have joined.
 */
export const runDevCommandEffect = Effect.fn("Dev.run")(
  (args: readonly string[], context: CliCommandContext) =>
    CliDev.use((dev) => dev.run(args, context)),
);

/** Runs the native development command at its public Promise boundary.
 * @param args - Existing dev flags.
 * @param context - Native invocation context.
 * @returns The exit status after scoped shutdown.
 */
export function runDevCommand(
  args: readonly string[],
  context: CliCommandContext,
): Promise<number> {
  return runCliEffect(runDevCommandEffect(args, context), devLiveLayer(), context.signal);
}
