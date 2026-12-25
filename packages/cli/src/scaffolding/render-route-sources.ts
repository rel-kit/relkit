/** Renders HTTP source declarations using the selected physical service boundary. */

import type { RouteMethod } from "create-relkit/add-types";

/**
 * Renders a route map that names its functions (design D8).
 * @param maps - HTTP method to the name of the function it calls.
 * @param queries - Methods whose generated client only reads, so its hooks can cache the answer.
 * @returns Route source exporting one `defineRoutes` map.
 */
export function serviceRouteSource(
  maps: Readonly<Partial<Record<RouteMethod, string>>>,
  queries: readonly RouteMethod[] = [],
): string {
  const methods = Object.keys(maps) as RouteMethod[];
  const target = (method: RouteMethod) =>
    queries.includes(method)
      ? `{ target: "${maps[method]}", client: { operation: "query" } }`
      : `"${maps[method]}"`;
  return `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
${methods.map((method) => `  ${method}: ${target(method)},`).join("\n")}
});
`;
}

/**
 * Renders route Source as source text without executing user modules.
 * @returns A route map with one raw GET handler that answers with JSON.
 */
export function routeSource(): string {
  return `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { handler: async () => Response.json({ ok: true }) },
});
`;
}

/**
 * Renders middleware Source as source text without executing user modules.
 * @param path - Requested middleware match path.
 * @param binding - The middleware's word, its export name.
 * @returns Middleware source matching the selected path and forwarding to the next handler.
 */
export function middlewareSource(path: string, binding: string): string {
  return `import { defineMiddleware } from "relkit/routes";

export const ${binding} = defineMiddleware(${JSON.stringify(path)}, async (_context, next) => {
  await next();
});
`;
}

/**
 * Renders transform Source as source text without executing user modules.
 * @param binding - The transform's word, its export name.
 * @returns Transform descriptor source with an example string schema.
 */
export function transformSource(binding: string): string {
  return `import { defineTransform } from "relkit/routes";
import { s } from "relkit/schema";

export const ${binding} = defineTransform({ schema: s.string() });
`;
}
