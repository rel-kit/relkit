/**
 * The guard of `relkit check` and `relkit dev`: when the application has a Better Auth config and
 * a `relkit/database` service, the auth worker compares the config's tables with the hash of the
 * generated `auth.entities.ts`, and a difference fails the command with
 * `RELKIT_AUTH_ENTITIES_STALE` before anything else runs. An application without both spawns
 * nothing.
 */
import { Effect, Layer } from "effect";
import { runAuthWorker } from "../commands/auth.js";
import { observeCli } from "../cli-runtime.js";
import { processLayer } from "../services/process.service.js";
import { fileSystemLayer } from "../services/filesystem.service.js";
import { findAuthConfig, findDatabaseFolder } from "./auth-application.js";
import { CliFailureError, cliPromise } from "../cli-errors.js";
import type { AuthResponse } from "./auth.schemas.js";

export { projectRootOf } from "../project-root-option.js";

/**
 * Runs the stale check when it applies.
 * @param root - The application root.
 * @returns The worker's failure, or undefined when the entities match or there is nothing to check.
 */
export const authStaleGate = Effect.fn("Cli.auth.stale")(
  function* (root: string) {
    const applies = yield* cliPromise("auth.staleGate.read", async () => {
      // With several configs, none of them is the one a file was generated from.
      const config = await findAuthConfig(root).catch(whenAmbiguous(undefined));
      if (config === undefined) return false;
      // Several database services make the folder ambiguous; the worker then picks the generated one.
      return (await findDatabaseFolder(root, undefined).catch(whenAmbiguous(root))) !== undefined;
    });
    if (!applies) return undefined;
    const result: AuthResponse = yield* runAuthWorker(root, ["check"]).pipe(
      Effect.provide(Layer.merge(processLayer, fileSystemLayer)),
    );

    return result.ok ? undefined : result;
  },
  (effect) => observeCli("auth.staleGate", effect),
);

/** Only a refusal to choose has an answer here: a file that cannot be read fails the command. */
function whenAmbiguous<Value>(value: Value) {
  return (error: unknown): Value => {
    if (!(error instanceof CliFailureError)) {
      throw error;
    }

    return value;
  };
}
