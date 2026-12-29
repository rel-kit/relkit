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
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import type { AuthError, AuthResponse } from "./auth.schemas.js";

export { projectRootOf } from "../project-root-option.js";

/**
 * Builds the record of a failed stale check.
 * @param stale - What the auth worker answered.
 * @returns The failure the command reports.
 */
export function staleFailure({ code, message }: typeof AuthError.Type): Failure {
  return createFailure({ code, message });
}

/**
 * Runs the stale check when it applies.
 * @param root - The application root.
 * @returns The worker's failure, or undefined when the entities match or there is nothing to check.
 */
export const authStaleGate = Effect.fn("Cli.auth.stale")(
  function* (root: string) {
    const applies = yield* Effect.promise(async () => {
      const config = await findAuthConfig(root).catch(() => undefined);
      if (config === undefined) return false;
      // Several database services make the folder ambiguous; the worker then picks the generated one.
      return (await findDatabaseFolder(root, undefined).catch(() => root)) !== undefined;
    });
    if (!applies) return undefined;
    const result: AuthResponse = yield* runAuthWorker(root, ["check"]).pipe(
      Effect.provide(Layer.merge(processLayer, fileSystemLayer)),
    );

    return result.ok ? undefined : result;
  },
  (effect) => observeCli("auth.staleGate", effect),
);
