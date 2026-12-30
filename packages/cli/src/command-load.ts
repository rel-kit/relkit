/**
 * Loads a command's modules when the command runs (task 4.10 of `fast-start-and-build`). The CLI
 * entry imports only the parser and the dispatch table; each command's domain is imported here,
 * under the `cli.loadCommand` stage, so `--timings` shows what the running command loaded.
 */
import { Effect } from "effect";
import { causeOf } from "relkit/diagnostics/failure";
import { CliFailureError } from "./cli-errors.js";
import { failWith } from "./cli-failure.js";
import { observeCli } from "./cli-runtime.js";

/**
 * Imports a command's modules, then runs the command built from them.
 * @typeParam M - The imported modules.
 * @typeParam A - The command's result.
 * @typeParam E - The command's typed failure.
 * @typeParam R - The command's services.
 * @param load - Dynamic imports of the command's modules; a failed import is a defect with its own
 *   code.
 * @param run - Builds the command from the imported modules.
 * @returns The command, after its modules are loaded.
 */
export function loadCommand<M, A, E, R>(
  load: () => Promise<M>,
  run: (modules: M) => Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> {
  return observeCli(
    "cli.loadCommand",
    Effect.promise(() => load().catch(rethrowLoad)),
  ).pipe(Effect.flatMap(run));
}

function rethrowLoad(error: unknown): never {
  if (error instanceof CliFailureError) {
    throw error;
  }

  const code = "RELKIT_CLI_START_FAILED";

  throw failWith({
    code,
    message: "A module of the RelKit CLI could not be loaded.",
    causes: [causeOf(error, code)],
  });
}
