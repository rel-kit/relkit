/**
 * Decides which suggested mounts of an import are written (design D16 and D23, Labs). Mounts are
 * offered, never assumed: a flag answers (`--middleware`, `--routes`, `--no-middleware`,
 * `--no-routes`, `--yes`), else a terminal question, else the mount is skipped and the result names
 * the flag that would write it. A mount whose file exists is never overwritten: the command asks
 * for another prefix, or fails headless with `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT` before anything
 * is written. A route whose method and path a file under `src/routes` already serves, under any
 * parameter name, counts as a file that exists. `--update` passes the targets application files already name, so only new
 * suggestions are offered.
 */
import { Effect } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import type { ExportContract } from "relkit/services";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import {
  isMiddlewarePath,
  middlewareMountFile,
  routeMountFilesEffect,
  type MountFile,
  type RouteMount,
} from "./import-mount-files.js";
import type { ImportAsker } from "./import-prompts.js";
import type { ImportRequest } from "./import-request.js";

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
  const service = camelCaseSegment(folder);
  const owned = contract.middleware.map((name) => name.slice(name.indexOf(".") + 1));
  const files: MountFile[] = [];
  const skipped: string[] = [];
  for (const choice of request.middleware)
    if (!owned.includes(choice.word))
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.usage,
          `--middleware ${choice.word}: ${contract.service} owns no such middleware. It owns: ${owned.join(", ") || "none"}.`,
        ),
      );
  const suggested = contract.mounts.flatMap((mount) =>
    mount.kind === "middleware" ? [{ word: wordOf(mount.target), path: mount.path }] : [],
  );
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
  const routes = routesOf(contract, service).filter((route) => !mounted.has(route.target));
  if (routes.length > 0) {
    const listed = routes
      .map((route) => `${route.method} ${route.path} -> ${route.target}`)
      .join(", ");
    let prefix =
      request.routes === "" || (request.routes === undefined && request.yes)
        ? `/${folder}`
        : request.routes;
    if (request.routes === undefined && !request.yes && !request.noRoutes && asker !== undefined)
      prefix = (yield* asker.confirm(`Write the suggested routes (${listed})?`, true))
        ? yield* asker.text("Prefix of the routes", `/${folder}`)
        : undefined;
    if (prefix === undefined)
      skipped.push(`Not served: ${listed}. Write them with --routes [/<prefix>].`);
    else files.push(...(yield* freeRouteFiles(prefix, routes, served, exists, asker)));
  }

  return { files, skipped } satisfies MountPlan;
});

/**
 * The route files under a prefix, asking for another prefix while one of them exists or serves
 * a method and path that is already served.
 * @param start - The first prefix.
 * @param routes - The routes.
 * @param served - The keys of the methods and paths already served.
 * @param exists - Whether a file exists.
 * @param asker - The terminal's questions; undefined headless.
 * @returns Files that do not exist. Fails headless with `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT`.
 */
const freeRouteFiles = Effect.fn("Imports.freeRouteFiles")(function* (
  start: string,
  routes: readonly RouteMount[],
  served: ReadonlySet<string>,
  exists: (path: string) => Effect.Effect<boolean>,
  asker: ImportAsker | undefined,
) {
  for (let prefix = start; ;) {
    if (!prefix.startsWith("/"))
      return yield* Effect.fail(
        importFailure(IMPORT_COMMAND_CODES.usage, `A route prefix starts with /; got ${prefix}.`),
      );
    const files = yield* routeMountFilesEffect(prefix, routes);
    const taken = yield* Effect.filter(files, (file) => exists(file.path));
    const clashes = files.flatMap((file) =>
      file.serves.filter((route) => served.has(route.key)).map((route) => route.label),
    );
    if (taken.length === 0 && clashes.length === 0) return files;
    if (taken.length === 0) {
      const routesTaken = clashes.join(", ");
      if (asker === undefined)
        return yield* Effect.fail(
          importFailure(
            IMPORT_COMMAND_CODES.mountConflict,
            `${routesTaken} is already served, so the routes under ${prefix} would collide with it. Pass --routes /<prefix> with another prefix, or --no-routes.`,
          ),
        );
      prefix = yield* asker.text(
        `${routesTaken} is already served. Another prefix for the routes`,
        `${prefix}-2`,
      );
      continue;
    }
    const paths = taken.map((file) => file.path).join(", ");
    if (asker === undefined)
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.mountConflict,
          `${paths} already exists, so the routes under ${prefix} would replace what it serves. Pass --routes /<prefix> with another prefix, or --no-routes.`,
        ),
      );
    prefix = yield* asker.text(`${paths} exists. Another prefix for the routes`, `${prefix}-2`);
  }
});

/** The suggested routes with their targets renamed to the import's service name. */
function routesOf(contract: ExportContract, service: string): readonly RouteMount[] {
  return contract.mounts.flatMap((mount) =>
    mount.kind === "route"
      ? [
          {
            method: mount.method,
            path: mount.path,
            target: mount.target.startsWith(`${contract.service}.`)
              ? `${service}.${wordOf(mount.target)}`
              : mount.target,
            options: mount.options,
          },
        ]
      : [],
  );
}

/** The word of a `<service>.<word>` name. */
function wordOf(name: string): string {
  return name.slice(name.indexOf(".") + 1);
}
