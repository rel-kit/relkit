/**
 * `defineRoutes(map)` (design D8): a route file's one export, `routes`, maps each HTTP method, or
 * `ALL`, to a function's name, to `{ target, …options }` or to `{ handler, …options }`. Each entry
 * becomes the route descriptor `defineRoute` gives for the same options, with an unbound identity the
 * compiler derives from the method and the file's path, so the map compiles to the routes the same
 * entries exported one by one give. The returned table is frozen and read as `routes.<METHOD>` by the
 * compiler and the generated manifest.
 */
import { Effect } from "effect";
import { defineRouteEffect } from "./define-route.js";
import type {
  CheckedRouteMap,
  RouteMapEntries,
  RouteMapMethod,
  RouteMapOptions,
  RouteMapResult,
} from "./define-routes.types.js";
import type { DeclaredClientList } from "./declared-clients.types.js";
import { SERVICE_ROUTE_METHODS } from "./define-service-routes.js";
import {
  RouteInputError,
  RouteOperationError,
  measureRoute,
  routeAttempt,
  routeIdentity,
  runRouteSync,
} from "./route-observability.js";
import { prepareNamedRouteValue, type NamedRouteOptions } from "./route-map-target.js";
import type { RawRouteOptions, RouteDescriptor } from "./route.types.js";

export type * from "./define-routes.types.js";

/** The keys a route map accepts: the HTTP methods and `ALL`. */
export const ROUTE_MAP_METHODS: readonly RouteMapMethod[] = Object.freeze([
  ...SERVICE_ROUTE_METHODS,
  "ALL",
]);

/**
 * Builds one entry's route: a named target through `prepareNamedRouteValue`, a handler through
 * `defineRoute`'s own operation, so a raw entry is exactly the raw route `defineRoute` gives.
 * @param method - The entry's key.
 * @param entry - A function's name or the entry's options.
 * @returns Effect yielding the frozen descriptor, or RouteOperationError for an invalid entry.
 */
const defineEntry = Effect.fn("routes.route-map.entry")(function* (
  method: RouteMapMethod,
  entry: unknown,
) {
  const options = typeof entry === "string" ? { target: entry } : entry;
  if (!isRecord(options)) return yield* invalid(`Route ${method} needs a name or options`);
  if (Object.hasOwn(options, "handler") && Object.hasOwn(options, "target"))
    return yield* invalid(`Route ${method} has a target or a handler, not both`);
  if (Object.hasOwn(options, "handler"))
    return yield* defineRouteEffect(options as unknown as RawRouteOptions<string>);
  if (method === "ALL") return yield* invalid("ALL takes a handler only");
  if (typeof options.target !== "string")
    return yield* invalid(`Route ${method} names its target, such as target: "orders.getOrder"`);
  const build = yield* routeAttempt("route-map.define", () =>
    prepareNamedRouteValue(options as NamedRouteOptions),
  );
  const id = yield* typeof options.id === "string"
    ? Effect.succeed(options.id)
    : routeIdentity("route-map.define");
  return yield* routeAttempt("route-map.define", () => build(id));
});

/**
 * Defines a route file's routes through Effect.
 * @param map - HTTP method, or `ALL`, to entry.
 * @returns Effect yielding the frozen route table, or RouteOperationError for an invalid entry.
 * @example Effect.runSync(defineRoutesEffect({ GET: "orders.getOrder" }));
 */
export const defineRoutesEffect = Effect.fn("routes.route-map.define")(
  <const Map extends RouteMapOptions>(map: Map & CheckedRouteMap<Map>) =>
    measureRoute(
      "route-map.define",
      Effect.gen(function* () {
        if (!isRecord(map)) return yield* invalid("Routes must be an object");
        const routes: Partial<Record<RouteMapMethod, RouteDescriptor<string>>> = {};
        for (const [method, entry] of Object.entries(map)) {
          if (!ROUTE_MAP_METHODS.includes(method as RouteMapMethod))
            return yield* invalid(`Invalid route method "${method}"`);
          routes[method as RouteMapMethod] = yield* defineEntry(method as RouteMapMethod, entry);
        }
        return Object.freeze(routes) as unknown as RouteMapResult<Map>;
      }),
    ),
);

/** The keys of a map; each entry is typed by `RouteMapEntries`, so a handler's contextual type comes
 * from one place and is typed by its own entry's `dependencies`. */
type RouteMapShape = Partial<Readonly<Record<RouteMapMethod, unknown>>>;

/**
 * Defines the routes of one `src/routes/**\/route.ts` file, exported as `routes`.
 *
 * A method's entry is a public function's name, `{ target, …options }` with the options of a function
 * route, or `{ handler, …options }` with the options of a raw route. `ALL` takes a handler only. The
 * path comes from the file, and each route's ID from its method and path unless the entry sets `id`.
 *
 * @example A route file with a function route, one with options, and a raw route
 * ```ts
 * import { defineRoutes } from "relkit/routes"
 *
 * export const routes = defineRoutes({
 *   GET: "orders.getOrder",
 *   DELETE: { target: "orders.deleteOrder", successStatus: 202 },
 *   POST: { handler: async (request) => Response.json(await request.json()) },
 * })
 * ```
 *
 * @category HTTP
 * @since 1.3.0
 * @param map - HTTP method, or `ALL`, to entry.
 * @returns Frozen route table, one descriptor per method.
 * @throws TypeError for an invalid method or entry.
 */
export function defineRoutes<
  const Map extends RouteMapShape,
  const Get extends DeclaredClientList | undefined = undefined,
  const Post extends DeclaredClientList | undefined = undefined,
  const Put extends DeclaredClientList | undefined = undefined,
  const Patch extends DeclaredClientList | undefined = undefined,
  const Delete extends DeclaredClientList | undefined = undefined,
  const Head extends DeclaredClientList | undefined = undefined,
  const Options extends DeclaredClientList | undefined = undefined,
  const All extends DeclaredClientList | undefined = undefined,
>(
  map: Map &
    CheckedRouteMap<Map> &
    RouteMapEntries<Get, Post, Put, Patch, Delete, Head, Options, All>,
): RouteMapResult<Map> {
  // The entries' types are checked above; the operation reads the map as data.
  return runRouteSync(defineRoutesEffect(map as RouteMapOptions)) as RouteMapResult<Map>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalid(reason: string): Effect.Effect<never, RouteOperationError> {
  return Effect.fail(
    new RouteOperationError({
      operation: "route-map.define",
      reason,
      cause: new RouteInputError(reason),
    }),
  );
}
