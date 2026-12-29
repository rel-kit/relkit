/**
 * `relkit add middleware <service>.<word> [--path <path>]` (design D16 and D23, Labs): mounts the
 * middleware a service owns, the application's own or an import's, by writing
 * `src/routes/middleware/<service>-<word>.middleware.ts` with `defineMiddleware(path, name)`. The
 * path is `--path`, else the path the import's contract suggests, else a question; headless
 * without one it fails. An unknown name writes nothing and lists the middleware that exist.
 */
import { Effect, Option } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import type { Failure } from "relkit/diagnostics/failure";
import { failWith, recordOf } from "../cli-failure.js";
import { cliPromise } from "../cli-errors.js";
import { CLI_EXIT_CODES, type CliCommandContext } from "../main-support.js";
import { one, parseAddArguments } from "../scaffolding/add-options-parser.js";
import { discoverProject } from "../scaffolding/project-discovery.js";
import { applyImportWritesEffect } from "./import-apply.js";
import { IMPORT_COMMAND_CODES, importFailure, publicFailure } from "./import-codes.js";
import { isMiddlewarePath, middlewareMountFile } from "./import-mount-files.js";
import { ownedMiddlewareEffect, projectImportsEffect } from "./import-project.js";
import type { ImportAsker } from "./import-prompts.js";
import { installedContractsEffect } from "./installed-contract.js";

/**
 * Mounts one middleware.
 * @param args - The add arguments, `middleware` first.
 * @param context - The invocation's presentation and cancellation.
 * @param asker - The terminal's questions; undefined headless.
 * @returns Success. Fails with `RELKIT_MIDDLEWARE_UNKNOWN`, `RELKIT_ADD_USAGE` for a missing or bad
 *   path, or `RELKIT_ADD_COLLISION` when the file exists.
 * @experimental
 */
export const middlewareMountEffect = Effect.fn("Imports.middlewareMount")(function* (
  args: readonly string[],
  context: CliCommandContext,
  asker: ImportAsker | undefined,
) {
  const request = yield* Effect.try({
    try: () => parseAddArguments(args, context.cwd ?? process.cwd()),
    catch: publicFailure,
  });
  const root = request.projectRoot;
  const name = request.positional!;
  const known = new Map<string, string | undefined>();
  // The middleware of such a package is unknown, which matters only for a name nobody owns.
  const unreadable: Failure[] = [];
  for (const owned of yield* ownedMiddlewareEffect(root)) known.set(owned, undefined);
  for (const { folder, facts } of yield* projectImportsEffect(root)) {
    const installed = yield* installedContractsEffect(root, facts.packageName).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          unreadable.push(recordOf(error));

          return Option.none();
        }),
      ),
    );
    const contract = Option.isSome(installed)
      ? installed.value.contracts[facts.exportName]
      : undefined;
    for (const owned of contract?.middleware ?? []) {
      const word = owned.slice(owned.indexOf(".") + 1);
      const suggested = contract!.mounts.find(
        (mount) => mount.kind === "middleware" && mount.target === owned,
      );
      known.set(`${camelCaseSegment(folder)}.${word}`, suggested?.path);
    }
  }
  if (!known.has(name))
    return yield* Effect.fail(
      failWith({
        code: IMPORT_COMMAND_CODES.unknownMiddleware,
        message: `No service owns the middleware ${name}, so nothing was written. ${
          known.size === 0
            ? "No service owns any middleware."
            : `Middleware that exist: ${[...known.keys()].sort().join(", ")}.`
        }`,
        ...(unreadable.length === 0 ? {} : { causes: unreadable }),
      }),
    );
  let path = one(request.values, "path") ?? known.get(name);
  if (path === undefined && asker !== undefined)
    path = yield* asker.text(`Path to mount ${name} at`, "*");
  if (path === undefined || !isMiddlewarePath(path))
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.usage,
        path === undefined
          ? `${name} has no suggested path. Pass --path, such as --path "/api/*".`
          : `Invalid middleware path: ${path}.`,
      ),
    );
  const [service, word] = name.split(".") as [string, string];
  const file = middlewareMountFile(service, word, path);
  const discovery = yield* cliPromise("import.discover", () => discoverProject(root));
  yield* applyImportWritesEffect(
    discovery,
    { creates: [file], updates: [], env: [] },
    context.signal,
  );
  context.reporter.output(
    { ok: true, middleware: name, path, created: [file.path] },
    `Mounted ${name} at ${path}.\n  Created ${file.path}`,
  );

  return CLI_EXIT_CODES.success;
});
