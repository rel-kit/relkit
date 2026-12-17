/**
 * Decides which suggested mounts of an import are written (design D16 and D23, Labs). Mounts are
 * offered, never assumed: a flag answers (`--middleware`, `--routes`, `--no-middleware`,
 * `--no-routes`, `--yes`), else a terminal question, else the mount is skipped and the result names
 * the flag that would write it. A mount whose file exists is never overwritten: the command asks
 * for another prefix, or fails headless with `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT` before anything
 * is written. A route whose method and path a file under `src/routes` already serves, under any
 * parameter name, counts as a file that exists. `--update` passes the targets application files already name, so only new
 * suggestions are offered. The routes are decided first, and a suggested middleware path under the
 * package's own `/<service>` moves to the prefix they are written under (`--routes`, the answer at
 * the terminal, or `/<folder>`), so a middleware stays with the routes it guards.
 */
import { Effect } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import type { ExportContract } from "relkit/services";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import { isMiddlewarePath, middlewareMountFile, type MountFile } from "./import-mount-files.js";
import type { ImportAsker } from "./import-prompts.js";
import type { ImportRequest } from "./import-request.js";
import { chooseRoutesEffect, type MountScope } from "./import-route-choice.js";

/**
 * What the mount step decided.
 * @experimental
 */
export interface MountPlan {
  /** The files to write. */
  readonly files: readonly MountFile[];
  /** A line per suggestion left out, with the flag or command that mounts it. */
  readonly skipped: readonly string[];
}

/**
 * Decides an import's mounts.
 * @param folder - The import's folder.
 * @param contract - The export's contract.
 * @param request - The mount flags.
 * @param mounted - The `<service>.<word>` names application files already name.
 * @param served - The `servedRouteKey` of each method and path `src/routes` already serves.
 * @param exists - Whether a project-relative file exists, or is already planned.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The files to write and the lines for what was skipped. Fails with `RELKIT_ADD_USAGE`
 *   for a `--middleware` word the export does not own or a bad path, and with
 *   `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT` for a file that exists, headless.
 * @experimental
 */
export const chooseMountsEffect = Effect.fn("Imports.chooseMounts")(function* (
  folder: string,
  contract: ExportContract,
  request: Pick<ImportRequest, "middleware" | "routes" | "noMiddleware" | "noRoutes" | "yes">,
  mounted: ReadonlySet<string>,
  served: ReadonlySet<string>,
  exists: (path: string) => Effect.Effect<boolean>,
  asker: ImportAsker | undefined,
) {
  const owned = contract.middleware.map(wordOf);
  for (const choice of request.middleware)
    if (!owned.includes(choice.word))
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.usage,
          `--middleware ${choice.word}: ${contract.service} owns no such middleware. It owns: ${owned.join(", ") || "none"}.`,
        ),
      );
  const scope = { folder, contract, request, mounted, exists, asker };
  // The routes come first, so a middleware that guards them follows the prefix they end up under.
  const routes = yield* chooseRoutesEffect(scope, served);
  const middleware = yield* chooseMiddlewareEffect(scope, routes.prefix);
  return {
    files: [...middleware.files, ...routes.files],
    skipped: [...middleware.skipped, ...routes.skipped],
  } satisfies MountPlan;
});

/**
 * Decides the suggested middleware and any `--middleware` choice.
 * @param scope - The import, its flags and the project.
 * @param prefixOfRoutes - The routes' prefix, which a path under the package's own `/<service>` moves to.
 * @returns The middleware files and the skipped lines.
 */
const chooseMiddlewareEffect = Effect.fn("Imports.chooseMiddleware")(function* (
  { folder, contract, request, mounted, exists, asker }: MountScope,
  prefixOfRoutes: string,
) {
  const service = camelCaseSegment(folder);
  const files: MountFile[] = [];
  const skipped: string[] = [];
  const suggested = contract.mounts
    .filter((mount) => mount.kind === "middleware")
    .map((mount) => ({
      word: wordOf(mount.target),
      path: rebased(mount.path, `/${contract.service}`, prefixOfRoutes),
    }));
  const words = [
    ...new Set([
      ...suggested.map((item) => item.word),
      ...request.middleware.map((item) => item.word),
    ]),
  ];
  for (const word of words) {
    const choice = request.middleware.find((item) => item.word === word);
    const fallback = suggested.find((item) => item.word === word)?.path;
    const name = `${service}.${word}`;
    if (choice === undefined && mounted.has(name)) continue;
    let path: string | undefined =
      choice?.path ?? (choice !== undefined || request.yes ? fallback : undefined);
    if (choice === undefined && !request.yes && !request.noMiddleware && asker !== undefined)
      path = (yield* asker.confirm(`Mount the middleware ${name}?`, true))
        ? yield* asker.text(`Path to mount ${name} at`, fallback)
        : undefined;
    if (path === undefined) {
      skipped.push(
        `Not mounted: ${name}${fallback === undefined ? "" : ` at ${fallback}`}. Mount it with --middleware ${word}[=<path>] or relkit add middleware ${name}.`,
      );
      continue;
    }
    if (!isMiddlewarePath(path))
      return yield* Effect.fail(
        importFailure(IMPORT_COMMAND_CODES.usage, `Invalid middleware path for ${name}: ${path}.`),
      );
    const file = middlewareMountFile(folder, word, path);
    if (yield* exists(file.path)) {
      if (
        asker !== undefined &&
        (yield* asker.confirm(`${file.path} exists. Skip ${name}?`, true))
      ) {
        skipped.push(`Not mounted: ${name}, because ${file.path} exists.`);
        continue;
      }
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.mountConflict,
          `${file.path} already exists, so ${name} was not mounted. Pass --no-middleware, or mount it later with relkit add middleware ${name} --path <path>.`,
        ),
      );
    }
    files.push(file);
  }
  return { files, skipped };
});

/**
 * A path under `from` moved under `to`; any other path unchanged.
 * @param path - The suggested path, such as `/moyasar/webhook`.
 * @param from - The package's own prefix, such as `/moyasar`.
 * @param to - The import's prefix, such as `/payments`.
 * @returns The path under `to`, such as `/payments/webhook`.
 */
function rebased(path: string, from: string, to: string): string {
  if (path === from) return to;
  return path.startsWith(`${from}/`) ? `${to.replace(/\/$/, "")}${path.slice(from.length)}` : path;
}

/** The word of a `<service>.<word>` name. */
function wordOf(name: string): string {
  return name.slice(name.indexOf(".") + 1);
}
