/**
 * The files that mount a service's middleware and serve an import's suggested routes (design D16
 * and D23, Labs). They are ordinary application files under `src/routes`: a middleware file names
 * the middleware by `<service>.<word>`, and a route file names each function by the import's name,
 * with the route options the package suggests. Paths are project-relative; nothing here reads or
 * writes the disk.
 */
import type { ExportSuggestedMount } from "relkit/services";
import { normalizeArtifactName } from "../scaffolding/add-name.js";

/**
 * One file to write, project-relative.
 * @experimental
 */
export interface MountFile {
  /** The file's path, such as `src/routes/middleware/payments-verify-signature.middleware.ts`. */
  readonly path: string;
  /** The file's text. */
  readonly content: string;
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
 * The route files that serve suggested routes under a prefix, one per path.
 * @param prefix - The prefix, such as `/payments` or `/`.
 * @param routes - The routes.
 * @returns One `route.ts` per path, each naming the function of every method on that path.
 * @experimental
 */
export function routeMountFiles(
  prefix: string,
  routes: readonly RouteMount[],
): readonly MountFile[] {
  const byPath = new Map<string, RouteMount[]>();
  for (const route of routes) {
    const path = routeFilePath(prefix, route.path);
    byPath.set(path, [...(byPath.get(path) ?? []), route]);
  }
  return [...byPath].map(([path, mounts]) => ({
    path,
    content: `/** Serves ${mounts.map((mount) => mount.target).join(", ")} under ${prefix}. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
${mounts.map(routeLine).join("\n")}
});
`,
  }));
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

/**
 * The route file of a path under a prefix: `:name` segments become `[name]` folders.
 * @param prefix - The prefix, such as `/pay`.
 * @param path - The route's path relative to it, such as `/webhook`.
 * @returns The project-relative file, such as `src/routes/pay/webhook/route.ts`.
 */
function routeFilePath(prefix: string, path: string): string {
  const segments = `${prefix}/${path}`
    .split("/")
    .filter((segment) => segment !== "")
    .map((segment) => (segment.startsWith(":") ? `[${segment.slice(1)}]` : segment));
  return ["src/routes", ...segments, "route.ts"].join("/");
}

/** One method's line in `defineRoutes`, with the route's options when it has any. */
function routeLine(route: RouteMount): string {
  const options = Object.entries(route.options);
  if (options.length === 0) return `  ${route.method}: ${JSON.stringify(route.target)},`;
  const fields = options.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(", ");
  return `  ${route.method}: { target: ${JSON.stringify(route.target)}, ${fields} },`;
}
