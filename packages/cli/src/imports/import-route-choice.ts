/**
 * Decides the suggested routes of an import and the prefix they go under (design D16 and D23,
 * Labs). A route file that exists, or a method and path already served, asks for another prefix
 * at a terminal and fails headless with `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT`.
 */
import { Effect } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import type { ExportContract } from "relkit/services";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import { routeMountFilesEffect, type RouteMount } from "./import-mount-files.js";
import type { ImportAsker } from "./import-prompts.js";
import type { ImportRequest } from "./import-request.js";

/**
 * What every mount choice reads.
 * @experimental
 */
export interface MountScope {
  readonly folder: string;
  readonly contract: ExportContract;
  readonly request: Pick<
    ImportRequest,
    "middleware" | "routes" | "noMiddleware" | "noRoutes" | "yes"
  >;
  readonly mounted: ReadonlySet<string>;
  readonly exists: (path: string) => Effect.Effect<boolean>;
  readonly asker: ImportAsker | undefined;
}

/**
 * Decides the suggested routes and the prefix they go under.
 * @param scope - The import, its flags and the project.
 * @param served - The keys of the methods and paths already served.
 * @returns The route files, the skipped lines, and the prefix used: `--routes` or `/<folder>` when
 *   no route is written.
 * @experimental
 */
export const chooseRoutesEffect = Effect.fn("Imports.chooseRoutes")(function* (
  { folder, contract, request, mounted, exists, asker }: MountScope,
  served: ReadonlySet<string>,
) {
  const fallback =
    request.routes === undefined || request.routes === "" ? `/${folder}` : request.routes;
  const routes = routesOf(contract, camelCaseSegment(folder)).filter(
    (route) => !mounted.has(route.target),
  );
  if (routes.length === 0) return { prefix: fallback, files: [], skipped: [] };
  const listed = routes
    .map((route) => `${route.method} ${route.path} -> ${route.target}`)
    .join(", ");
  let prefix = request.routes !== undefined || request.yes ? fallback : undefined;
  if (request.routes === undefined && !request.yes && !request.noRoutes && asker !== undefined)
    prefix = (yield* asker.confirm(`Write the suggested routes (${listed})?`, true))
      ? yield* asker.text("Prefix of the routes", fallback)
      : undefined;
  if (prefix === undefined)
    return {
      prefix: fallback,
      files: [],
      skipped: [`Not served: ${listed}. Write them with --routes [/<prefix>].`],
    };
  const free = yield* freeRouteFiles(prefix, routes, served, exists, asker);
  return { prefix: free.prefix, files: free.files, skipped: [] };
});

/**
 * The route files under a prefix, asking for another prefix while one of them exists or serves
 * a method and path that is already served.
 * @param start - The first prefix.
 * @param routes - The routes.
 * @param served - The keys of the methods and paths already served.
 * @param exists - Whether a file exists.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The prefix used and its files, none of which exists. Fails headless with `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT`.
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
    if (taken.length === 0 && clashes.length === 0) return { prefix, files };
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
  return contract.mounts
    .filter((mount) => mount.kind === "route")
    .map((mount) => ({
      method: mount.method,
      path: mount.path,
      target: mount.target.startsWith(`${contract.service}.`)
        ? `${service}.${wordOf(mount.target)}`
        : mount.target,
      options: mount.options,
    }));
}

/** The word of a `<service>.<word>` name. */
function wordOf(name: string): string {
  return name.slice(name.indexOf(".") + 1);
}
