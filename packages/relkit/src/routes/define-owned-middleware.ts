/**
 * Builds the two descriptors of design D16 (Labs). `defineOwnedMiddlewareEffect` makes middleware a
 * service owns: a handler with optional `provides` and `dependencies` and no path, which the compiler
 * names `<service>.<word>` from its file in `src/services/<name>/middleware/`. `mountMiddlewareEffect`
 * makes a mount: a path and the name of owned middleware, with no handler; the runtime runs the named
 * middleware's handler at that path. Both are lazy, observed as `middleware.define`, and fail with
 * `RouteOperationError` for invalid input.
 */
import { createDescriptorBase, deepFreeze } from "../contracts/index.js";
import { Effect } from "effect";
import { isDescriptorName } from "../invocation/descriptor-names.js";
import { declaredClientList } from "./declared-clients.js";
import type { MiddlewareDefinition } from "./define-middleware.types.js";
import { middlewarePath } from "./middleware-path.js";
import type {
  MountedMiddlewareDescriptor,
  OwnedMiddlewareDescriptor,
} from "./owned-middleware.types.js";
import {
  RouteInputError,
  type RouteOperationError,
  measureRoute,
  routeAttempt,
  routeIdentity,
} from "./route-observability.js";

/**
 * Defines middleware a service owns through a typed Effect.
 * @param definition - The handler, with optional `provides` and `dependencies`.
 * @returns A lazy Effect of the frozen descriptor, without a path; RouteOperationError for an invalid
 * handler, schema or list.
 * @experimental
 * @example Effect.runSync(defineOwnedMiddlewareEffect({ handler }));
 */
export const defineOwnedMiddlewareEffect = Effect.fn("routes.middleware.define-owned")(
  (
    definition: MiddlewareDefinition,
  ): Effect.Effect<OwnedMiddlewareDescriptor<string, any>, RouteOperationError> =>
    measureRoute(
      "middleware.define",
      Effect.gen(function* () {
        yield* routeAttempt("middleware.define", () => {
          if (definition === null || typeof definition !== "object")
            throw new RouteInputError(
              "defineMiddleware without a path takes an options object, such as { handler }",
            );
          if (typeof definition.handler !== "function")
            throw new RouteInputError("Middleware handler must be a function");
          if (definition.provides !== undefined && !isSchema(definition.provides))
            throw new RouteInputError("Middleware provides must be a Standard Schema");
        });
        const dependencies = yield* routeAttempt("middleware.define", () =>
          definition.dependencies === undefined
            ? undefined
            : declaredClientList(definition.dependencies),
        );
        // An import defines its instance again with the importer's name as `id` (design D8).
        const named = (definition as { readonly id?: unknown }).id;
        const id =
          typeof named === "string" && isDescriptorName(named)
            ? named
            : yield* routeIdentity("middleware.define");
        return yield* routeAttempt("middleware.define", () =>
          deepFreeze({
            ...createDescriptorBase("middleware", id),
            handler: definition.handler,
            ...(definition.provides === undefined ? {} : { provides: definition.provides }),
            ...(dependencies === undefined ? {} : { dependencies }),
          }),
        );
      }),
    ),
);

/**
 * Mounts middleware a service owns at a path, by its name, through a typed Effect.
 * @param path - Absolute pattern or wildcard.
 * @param name - The owned middleware's name, such as `"posthog.track"`.
 * @returns A lazy Effect of the frozen mount descriptor; RouteOperationError for an invalid path or
 * name. Whether the name exists is checked by `relkit check` (`RELKIT_MISSING_TARGET`).
 * @experimental
 * @example Effect.runSync(mountMiddlewareEffect("*", "posthog.track"));
 */
export const mountMiddlewareEffect = Effect.fn("routes.middleware.mount")(
  (
    path: string,
    name: string,
  ): Effect.Effect<MountedMiddlewareDescriptor<string, any>, RouteOperationError> =>
    measureRoute(
      "middleware.define",
      Effect.gen(function* () {
        const normalizedPath = yield* routeAttempt("middleware.define", () => {
          if (!isDescriptorName(name) || !name.includes("."))
            throw new RouteInputError(
              `Mount middleware by its name, such as "posthog.track", not ${JSON.stringify(name)}`,
            );
          return middlewarePath(path);
        });
        const id = yield* routeIdentity("middleware.define");
        return yield* routeAttempt("middleware.define", () =>
          deepFreeze({
            ...createDescriptorBase("middleware", id),
            path: normalizedPath,
            target: name,
          }),
        );
      }),
    ),
);

/**
 * Whether a value is a Standard Schema.
 * @param value - Candidate `provides`.
 * @returns True when the value carries the `~standard` property.
 * @experimental
 */
export function isSchema(value: unknown): boolean {
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    "~standard" in value
  );
}
