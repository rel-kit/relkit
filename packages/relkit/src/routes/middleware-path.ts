/**
 * The path grammar of HTTP middleware: `*`, `/`, or an absolute path of static segments and
 * `:params` with an optional trailing `*`. `defineMiddleware` validates a path with it before it
 * builds a descriptor, and the descriptor guards here read it to recognize a path-form descriptor.
 */
import { isDescriptor } from "../contracts/index.js";
import { Effect } from "effect";
import type { MiddlewareDescriptor } from "./define-middleware.types.js";
import { RouteInputError, routeTry, runRouteSync } from "./route-observability.js";

/** Checks an HTTP middleware path through Effect.
 * @param value - Candidate path.
 * @returns Whether the path follows the middleware pattern syntax.
 * @example Effect.runSync(isMiddlewarePathEffect("/orders/*"));
 */
export const isMiddlewarePathEffect = Effect.fn("routes.middleware.is-path")((value: unknown) =>
  routeTry("middleware.is-path", () => isMiddlewarePathValue(value)),
);

/** Checks a middleware path synchronously.
 * @param value - Candidate path.
 * @returns Whether the path follows the middleware pattern syntax.
 * @example isMiddlewarePath("/orders/*");
 */
export function isMiddlewarePath(value: unknown): value is string {
  return runRouteSync(isMiddlewarePathEffect(value));
}

/**
 * Whether a value follows the middleware path grammar, without observation.
 * @param value - Candidate path.
 * @returns True for `*`, `/` and absolute paths with an optional trailing `*`.
 */
export function isMiddlewarePathValue(value: unknown): value is string {
  if (value === "*") return true;
  if (typeof value !== "string" || !value.startsWith("/")) return false;
  if (value === "/") return true;
  const segments = value.slice(1).split("/");
  if (segments.some((segment) => segment === "")) return false;
  return segments.every((segment, index) => {
    if (segment === "*") return index === segments.length - 1;
    if (/^:[A-Za-z_][A-Za-z0-9_]*$/.test(segment)) return true;
    return !/[*:?{}]/.test(segment);
  });
}

/**
 * Returns a valid middleware path.
 * @param value - Candidate path.
 * @returns The path unchanged.
 * @throws RouteInputError when the path does not follow the grammar.
 */
export function middlewarePath(value: unknown): string {
  if (!isMiddlewarePathValue(value)) {
    throw new RouteInputError(
      'Middleware path must be "*" or an absolute path containing static segments, :params, and an optional trailing *',
    );
  }
  return value;
}

/** Checks a middleware descriptor through Effect.
 * @param value - Candidate descriptor.
 * @returns Whether the candidate has a valid middleware shape.
 * @example Effect.runSync(isMiddlewareDescriptorEffect(value));
 */
export const isMiddlewareDescriptorEffect = Effect.fn("routes.middleware.is-descriptor")(
  (value: unknown) =>
    routeTry("middleware.is-descriptor", () => isMiddlewareDescriptorValue(value)),
);

/** Checks a middleware descriptor synchronously.
 * @param value - Candidate descriptor.
 * @returns Whether the candidate has a valid middleware shape.
 * @example isMiddlewareDescriptor(value);
 */
export function isMiddlewareDescriptor(value: unknown): value is MiddlewareDescriptor {
  return runRouteSync(isMiddlewareDescriptorEffect(value));
}

function isMiddlewareDescriptorValue(value: unknown): value is MiddlewareDescriptor {
  const candidate = value as Partial<MiddlewareDescriptor>;
  return (
    isDescriptor(value, "middleware") &&
    typeof candidate.path === "string" &&
    isMiddlewarePathValue(candidate.path) &&
    typeof candidate.handler === "function"
  );
}
