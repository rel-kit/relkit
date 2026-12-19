/**
 * The files that mount a service's middleware and serve an import's suggested routes (design D16
 * and D23, Labs). They are ordinary application files under `src/routes`: a middleware file names
 * the middleware by `<service>.<word>`, and a route file names each function by the import's name,
 * with the route options the package suggests. A route's path goes through the router's own file
 * rule, so a `.` or `..` segment is refused. Paths are project-relative; nothing here reads or
 * writes the disk.
 */
import { Effect } from "effect";
import type { ExportSuggestedMount } from "relkit/services";
import {
  parseRouteFilePathEffect,
  routePathToFilePathEffect,
  type ParsedRouteFilePath,
} from "../compiler/route-file.js";
import { normalizeArtifactName } from "../scaffolding/add-name.js";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";

/**
 * One file to write, project-relative.
 * @experimental
 */
export interface MountFile {
  /** The file's path, such as `src/routes/middleware/payments-verify-signature.middleware.ts`. */
  readonly path: string;
  /** The file's text. */
  readonly content: string;
  /** For a route file, each method and path it serves. */
  readonly serves?: readonly { readonly key: string; readonly label: string }[];
}

/**
 * One suggested route of an import, with its target renamed to the import's name.
 * @experimental
 */
export interface RouteMount {
  /** The HTTP method, such as `POST`. */
  readonly method: string;
  /** The path relative to the prefix, such as `/webhook` or `/:id`. */
  readonly path: string;
  /** The function, such as `payments.handleWebhook`. */
  readonly target: string;
  /** The route options the package's own file sets. */
  readonly options: Extract<ExportSuggestedMount, { readonly kind: "route" }>["options"];
}

/**
 * The file that mounts a service's middleware.
 * @param service - The service's name or folder, such as `payments` or `payments-eu`.
 * @param word - The middleware's word, such as `verifySignature`.
 * @param path - The path to mount it at, such as `*` or `/api/*`.
 * @returns `src/routes/middleware/<service>-<word>.middleware.ts`, calling
 *   `defineMiddleware(path, "<service>.<word>")`.
 * @experimental
 */
export function middlewareMountFile(service: string, word: string, path: string): MountFile {
  const name = normalizeArtifactName(`${service}-${word}`);
  const target = `${normalizeArtifactName(service).identifier}.${word}`;
  return {
    path: `src/routes/middleware/${name.fileStem}.middleware.ts`,
    content: `/** Mounts ${target} at ${path}. */
import { defineMiddleware } from "relkit/routes";

export const ${name.identifier} = defineMiddleware(${JSON.stringify(path)}, ${JSON.stringify(target)});
`,
  };
}

/**
 * A route file to write, with each method and path it serves.
 * @experimental
 */
export interface RouteMountFile extends MountFile {
  /** Each served route: its `servedRouteKey` and a label such as `GET /payments/:id`. */
  readonly serves: readonly { readonly key: string; readonly label: string }[];
}

/**
 * The route files that serve suggested routes under a prefix, one per path.
 * @param prefix - The prefix, such as `/payments` or `/`.
 * @param routes - The routes.
 * @returns One `route.ts` per path, each naming the function of every method on that path. Fails
 *   with `RELKIT_ADD_USAGE` for a path the router refuses, such as one with a `..` segment.
 * @experimental
 */
export const routeMountFilesEffect = Effect.fn("Imports.routeMountFiles")(function* (
  prefix: string,
  routes: readonly RouteMount[],
) {
  const byPath = new Map<string, { parsed: ParsedRouteFilePath; mounts: RouteMount[] }>();
  for (const route of routes) {
    const segments = `${prefix}/${route.path}`.split("/").filter((segment) => segment !== "");
    const routePath = `/${segments.join("/")}`;
    const parsed = yield* routePathToFilePathEffect(routePath).pipe(
      Effect.flatMap(parseRouteFilePathEffect),
      Effect.mapError(() =>
        importFailure(
          IMPORT_COMMAND_CODES.usage,
          `${route.method} ${routePath} is not a route path RelKit can serve, so nothing was written.`,
        ),
      ),
    );
    const entry = byPath.get(parsed.sourcePath) ?? { parsed, mounts: [] };
    byPath.set(parsed.sourcePath, { parsed, mounts: [...entry.mounts, route] });
  }
  return [...byPath].map(([path, { parsed, mounts }]): RouteMountFile => ({
    path,
    serves: mounts.map((mount) => ({
      key: servedRouteKey(mount.method, parsed),
      label: `${mount.method} ${parsed.canonicalPath}`,
    })),
    content: `/** Serves ${mounts.map((mount) => mount.target).join(", ")} under ${prefix}. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
${mounts.map(routeLine).join("\n")}
});
`,
  }));
});

/** The shape of each parameter segment, whatever its name. */
const PARAMETER_SHAPES = { dynamic: ":", "catch-all": "*", "optional-catch-all": "*?" } as const;

/**
 * The key of a served method and path, the same for every parameter name: `GET /a/:` serves what
 * both `src/routes/a/[id]/route.ts` and `src/routes/a/[paymentId]/route.ts` serve.
 * @param method - The HTTP method.
 * @param parsed - The route file's parsed path.
 * @returns The key, such as `GET /payments/:`.
 * @experimental
 */
export function servedRouteKey(method: string, parsed: ParsedRouteFilePath): string {
  const shape = parsed.segments.map((segment) =>
    segment.kind === "static" ? segment.value : PARAMETER_SHAPES[segment.kind],
  );
  return `${method} /${shape.join("/")}`;
}

/**
 * Whether a middleware path has the form the router accepts: `*`, `/`, or segments from `/`.
 * @param path - The path given.
 * @returns True for a usable path.
 * @experimental
 */
export function isMiddlewarePath(path: string): boolean {
  return path === "*" || path === "/" || (path.startsWith("/") && !path.endsWith("/"));
}

/** One method's line in `defineRoutes`, with the route's options when it has any. */
function routeLine(route: RouteMount): string {
  const options = Object.entries(route.options);
  if (options.length === 0) return `  ${route.method}: ${JSON.stringify(route.target)},`;
  const fields = options.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(", ");
  return `  ${route.method}: { target: ${JSON.stringify(route.target)}, ${fields} },`;
}
