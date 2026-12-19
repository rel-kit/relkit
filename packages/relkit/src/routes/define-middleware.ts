/**
 * `defineMiddleware`, the one authoring entry for HTTP middleware: a handler or options at a path,
 * middleware a service owns without a path, and a mount of owned middleware by name (design D16).
 * Each form runs a lazy, observed Effect at this synchronous boundary and returns a frozen descriptor.
 */
import { createDescriptorBase, deepFreeze } from "../contracts/index.js";
import { Effect } from "effect";
import type { StandardSchemaV1 } from "../schema/index.js";
import type { DependencyNameValidation } from "../functions/dependency-names.types.js";
import type { DeclaredClientList } from "./declared-clients.types.js";
import { declaredClientList } from "./declared-clients.js";
import type {
  MiddlewareDefinition,
  MiddlewareDescriptor,
  MiddlewareHandler,
  MiddlewareOptions,
  ProvidedData,
  TypedMiddlewareOptions,
} from "./define-middleware.types.js";
import {
  defineOwnedMiddlewareEffect as ownedMiddlewareEffect,
  isSchema,
  mountMiddlewareEffect,
} from "./define-owned-middleware.js";
import { keepingDefinitions } from "../invocation/kept-definition.js";
import { middlewarePath } from "./middleware-path.js";
import type {
  MountedMiddlewareDescriptor,
  OwnedMiddlewareDescriptor,
  OwnedMiddlewareName,
  ProvidedByMiddlewareName,
} from "./owned-middleware.types.js";
import {
  RouteInputError,
  RouteOperationError,
  measureRoute,
  routeAttempt,
  routeIdentity,
  runRouteSync,
} from "./route-observability.js";

export type {
  MiddlewareContext,
  MiddlewareDescriptor,
  MiddlewareHandler,
  MiddlewareOptions,
  MiddlewareServices,
  ProvidedData,
  TypedMiddlewareOptions,
} from "./define-middleware.types.js";
export type {
  MountedMiddlewareDescriptor,
  OwnedMiddlewareDescriptor,
  OwnedMiddlewareName,
  ProvidedByMiddlewareName,
} from "./owned-middleware.types.js";
export { mountMiddlewareEffect } from "./define-owned-middleware.js";
export { isMiddlewarePath, isMiddlewarePathEffect } from "./middleware-path.js";
export { isMiddlewareDescriptor, isMiddlewareDescriptorEffect } from "./middleware-path.js";
export type { DeclaredClientList, DeclaredClients } from "./declared-clients.types.js";

/**
 * Defines middleware a service owns through a typed Effect, keeping how it was defined so an import
 * can define it again under the importer's names (design D8).
 * @param definition - The handler, with optional `provides` and `dependencies`.
 * @returns A lazy Effect of the frozen descriptor; RouteOperationError for invalid input.
 * @experimental
 * @example Effect.runSync(defineOwnedMiddlewareEffect({ handler }));
 */
export const defineOwnedMiddlewareEffect = keepingDefinitions(
  ownedMiddlewareEffect,
  () => defineMiddleware as (options: never) => object,
);

/** Defines path-scoped middleware through a typed Effect.
 * @param path - Absolute pattern or wildcard.
 * @param handler - Middleware callback.
 * @returns Frozen descriptor or tagged invalid-input failure.
 * @example Effect.runSync(defineMiddlewareEffect("/orders/*", handler));
 */
export const defineMiddlewareEffect = Effect.fn("routes.middleware.define")(
  (
    path: string,
    definition: MiddlewareHandler | MiddlewareDefinition,
  ): Effect.Effect<MiddlewareDescriptor<string, any>, RouteOperationError> =>
    measureRoute(
      "middleware.define",
      Effect.gen(function* () {
        const typed = typeof definition === "function" ? undefined : definition;
        const handler = (
          typed === undefined ? definition : typed.handler
        ) as MiddlewareHandler<any>;
        const normalizedPath = yield* routeAttempt("middleware.define", () => {
          if (typeof handler !== "function")
            throw new RouteInputError("Middleware handler must be a function");
          if (typed !== undefined && !validProvides(typed))
            throw new RouteInputError("Middleware provides must be a Standard Schema");
          return middlewarePath(path);
        });
        const dependencies = yield* routeAttempt("middleware.define", () =>
          typed?.dependencies === undefined ? undefined : declaredClientList(typed.dependencies),
        );
        const id = yield* routeIdentity("middleware.define");
        return yield* routeAttempt("middleware.define", () =>
          deepFreeze({
            ...createDescriptorBase("middleware", id),
            path: normalizedPath,
            handler,
            ...(typed?.provides === undefined ? {} : { provides: typed.provides }),
            ...(dependencies === undefined ? {} : { dependencies }),
          }),
        );
      }),
    ),
);

/**
 * Defines one automatically discovered path-scoped HTTP middleware handler.
 *
 * @example
 * ```ts
 * import { defineMiddleware } from "relkit/routes"
 *
 * export const orderAuth = defineMiddleware("/orders/*", async (context, next) => {
 *   if (context.req.header("authorization") === undefined) {
 *     return context.json({ error: "unauthorized" }, 401)
 *   }
 *   await next()
 * })
 * ```
 * @category Routes
 * @since 0.1.0
 * @param path - Absolute pattern or wildcard.
 * @param handler - Middleware callback.
 * @returns Frozen descriptor.
 * @throws TypeError for an invalid path or handler.
 */
export function defineMiddleware(
  path: string,
  handler: MiddlewareHandler,
): MiddlewareDescriptor<string>;
/** Mounts middleware a service owns at a path, by its name (Labs). The name is typed from
 * `Relkit.Names.Middleware`; `http.from` reads the data the named middleware provides.
 * @param path - Absolute pattern or wildcard.
 * @param name - The owned middleware's name, `<service>.<word>`.
 * @returns Frozen mount descriptor carrying the named middleware's provided data type.
 * @throws TypeError for an invalid path or name.
 * @experimental
 * @example defineMiddleware("*", "posthog.track");
 */
export function defineMiddleware<const Name extends OwnedMiddlewareName>(
  path: string,
  name: Name,
): MountedMiddlewareDescriptor<Name, ProvidedByMiddlewareName<Name>>;
/** Defines typed middleware that provides validated data to routes through `http.from`.
 * @param path - Absolute pattern or wildcard.
 * @param options - `provides` schema and the handler that calls `relkit.provide(data)`.
 * @returns Frozen descriptor carrying the provided data type.
 * @throws TypeError for an invalid path, handler or schema.
 * @example defineMiddleware("/orders/*", { provides: s.object({ tenantId: s.string() }), handler });
 */
export function defineMiddleware<const Schema extends StandardSchemaV1>(
  path: string,
  options: TypedMiddlewareOptions<Schema>,
): MiddlewareDescriptor<string, ProvidedData<Schema>>;
/** Defines middleware whose handler receives the clients it declares in `dependencies`, as names,
 * bound to the running application and calling as `system` (design D9).
 * @param path - Absolute pattern or wildcard.
 * @param options - `dependencies`, an optional `provides` schema and the handler.
 * @returns Frozen descriptor carrying the provided data type.
 * @throws TypeError for an invalid path, handler, schema or list.
 * @example defineMiddleware("/orders/*", { dependencies: { functions: ["orders.authorizeOrder"] }, handler });
 */
export function defineMiddleware<
  const Dependencies extends DeclaredClientList,
  const Schema extends StandardSchemaV1 | undefined = undefined,
>(
  path: string,
  // The names are here only so a wrong name's error, reported on this last overload, shows it.
  options:
    | (MiddlewareOptions<Schema, Dependencies> & DependencyNameValidation<NoInfer<Dependencies>>)
    | OwnedMiddlewareName,
): MiddlewareDescriptor<string, Schema extends StandardSchemaV1 ? ProvidedData<Schema> : never>;
/** Defines middleware a service owns, with `provides` (Labs). It has no path; a file mounts it by name.
 * @param options - `provides` schema and the handler that calls `relkit.provide(data)`.
 * @returns Frozen descriptor carrying the provided data type.
 * @throws TypeError for an invalid handler or schema.
 * @experimental
 * @example export const tenant = defineMiddleware({ provides: s.object({ tenantId: s.string() }), handler });
 */
export function defineMiddleware<const Schema extends StandardSchemaV1>(
  options: TypedMiddlewareOptions<Schema>,
): OwnedMiddlewareDescriptor<string, ProvidedData<Schema>>;
/** Defines middleware a service owns, with `dependencies` (Labs). Its handler reaches its own
 * service's members as a function's handler does.
 * @param options - `dependencies`, an optional `provides` schema and the handler.
 * @returns Frozen descriptor carrying the provided data type.
 * @throws TypeError for an invalid handler, schema or list.
 * @experimental
 * @example export const track = defineMiddleware({ dependencies: { functions: ["posthog.capture"] }, handler });
 */
export function defineMiddleware<
  const Dependencies extends DeclaredClientList,
  const Schema extends StandardSchemaV1 | undefined = undefined,
>(
  options: MiddlewareOptions<Schema, Dependencies> &
    DependencyNameValidation<NoInfer<Dependencies>>,
): OwnedMiddlewareDescriptor<
  string,
  Schema extends StandardSchemaV1 ? ProvidedData<Schema> : never
>;
/** Defines middleware a service owns with a handler alone (Labs).
 * @param options - The handler.
 * @returns Frozen descriptor that provides nothing.
 * @throws TypeError for an invalid handler.
 * @experimental
 * @example export const audit = defineMiddleware({ handler: async (_context, next) => next() });
 */
export function defineMiddleware(options: {
  readonly handler: MiddlewareHandler;
}): OwnedMiddlewareDescriptor<string>;
export function defineMiddleware(
  pathOrOptions: string | MiddlewareDefinition,
  definition?: MiddlewareHandler | MiddlewareDefinition | string,
):
  | MiddlewareDescriptor<string, any>
  | OwnedMiddlewareDescriptor<string, any>
  | MountedMiddlewareDescriptor<string, any> {
  if (typeof pathOrOptions !== "string")
    return runRouteSync(defineOwnedMiddlewareEffect(pathOrOptions));
  if (typeof definition === "string")
    return runRouteSync(mountMiddlewareEffect(pathOrOptions, definition));
  return runRouteSync(defineMiddlewareEffect(pathOrOptions, definition as MiddlewareHandler));
}

/** Whether path-form options give a valid `provides`: a schema, or none beside `dependencies`. */
function validProvides(options: MiddlewareDefinition): boolean {
  if (options.provides === undefined) return options.dependencies !== undefined;
  return isSchema(options.provides);
}
