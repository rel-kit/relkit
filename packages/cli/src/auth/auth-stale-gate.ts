/**
 * The guard of `relkit check` and `relkit dev`: when the application has a Better Auth config and
 * a `relkit/database` service, the auth worker compares the config's tables with the hash of the
 * generated `auth.entities.ts`, and a difference fails the command with
 * `RELKIT_AUTH_ENTITIES_STALE` before anything else runs. An application without both spawns
 * nothing.
 */
import { resolve } from "node:path";
import { Effect, Layer } from "effect";
import { runAuthWorker } from "../commands/auth.js";
import { observeCli } from "../cli-runtime.js";
import { processLayer } from "../services/process.service.js";
import { fileSystemLayer } from "../services/filesystem.service.js";
import { findAuthConfig, findDatabaseFolder } from "./auth-application.js";
import type { AuthResponse } from "./auth.schemas.js";

/**
 * The application root of a `check` or `dev` invocation.
 * @param args - The command's arguments.
 * @param cwd - The invocation's directory.
 * @returns `--project-root` resolved against it, or the directory itself.
 */
export function projectRootOf(args: readonly string[], cwd: string): string {
  const at = args.indexOf("--project-root");
  const inline = args.find((arg) => arg.startsWith("--project-root="));
  const value = at === -1 ? inline?.slice("--project-root=".length) : args[at + 1];
  return value === undefined ? cwd : resolve(cwd, value);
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
