/**
 * Runs `relkit cache clear`: deletes the project's `.relkit/cache` and nothing else beside it.
 * The generated files, the build, the local state and the observability data stay, and so does
 * a kept generation a running `relkit dev` serves. A project without a cache succeeds the same way.
 */
import { resolve } from "node:path";
import { Effect } from "effect";
import { cliValidation } from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";
import { observeCli } from "../cli-runtime.js";
import { CLI_EXIT_CODES, fail, type CliCommandContext } from "../main-support.js";
import { CliCache } from "../cache/cache.service.js";
import { CACHE_DIRECTORY } from "../cache/cache-paths.js";

/**
 * Clears one project's cache.
 * @param args - Normalized `clear` and an optional `--project-root` pair from the parser.
 * @param context - Working directory and reporter.
 * @returns The success exit code; an unknown subcommand is a usage failure. Requires CliCache.
 */
export const runCacheEffect = Effect.fn("Cli.cache")(
  function* (args: readonly string[], context: CliCommandContext) {
    const projectRoot = yield* cliValidation(() =>
      clearInvocation(args, context.cwd ?? process.cwd()),
    );
    const cache = yield* CliCache;
    yield* cache.clear(projectRoot).pipe(
      Effect.mapError((error) => {
        const record = recordOf(error);

        return failWith({
          ...record,
          message: `${record.message} Part of ${CACHE_DIRECTORY} may be gone. That is safe: RelKit writes again what it needs.`,
        });
      }),
    );
    context.reporter.output({ ok: true, removed: CACHE_DIRECTORY }, `Removed ${CACHE_DIRECTORY}`);
    return CLI_EXIT_CODES.success;
  },
  (effect, _args: readonly string[], _context: CliCommandContext) =>
    observeCli("cache.command", effect),
);

/**
 * Reads the parser's normalized arguments.
 * @param args - `clear`, then an optional `--project-root <path>`.
 * @param cwd - Directory a relative project root resolves against.
 * @returns The absolute project root.
 */
function clearInvocation(args: readonly string[], cwd: string): string {
  const [subcommand, ...rest] = args;
  if (subcommand !== "clear")
    throw fail("RELKIT_CACHE_USAGE", "Usage: relkit cache clear [--project-root <path>]", 2);
  const index = rest.indexOf("--project-root");
  return resolve(cwd, index === -1 ? "." : (rest[index + 1] ?? "."));
}
