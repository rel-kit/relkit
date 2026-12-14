/**
 * The function route of a route map entry that names its target (design D8):
 * `GET: "orders.getOrder"` or `DELETE: { target: "orders.deleteOrder", successStatus: 202 }`. The
 * function is not imported, so the descriptor keeps the name under `targetName`, which the compiler
 * reads to give the route the function an import gives, and reads `target` once the generated
 * manifest has bound that function. The other options are checked here as `defineRoute` checks them;
 * a stream format is compared with the function's output by `relkit check`.
 */
import { createDescriptorBase, deepFreeze } from "../contracts/index.js";
import type { FunctionRefAny } from "../functions/index.js";
import { isDescriptorName, namedDescriptorLookup } from "../invocation/descriptor-names.js";
import type { HttpRouteRequest } from "./http-dsl.types.js";
import { functionRouteFields } from "./route-definition.js";
import { RouteInputError } from "./route-observability.js";
import type { FunctionRouteDescriptor, FunctionRouteOptions } from "./route.types.js";

/** Options of a map entry with a named target, after a bare name became `{ target: name }`. */
export type NamedRouteOptions = Omit<
  FunctionRouteOptions<string, FunctionRefAny, HttpRouteRequest | undefined>,
  "target"
> & { readonly target: string };

/**
 * Validates a named-target entry before an identity is acquired.
 * @param options - The entry's options with the function's name as `target`.
 * @returns A builder that creates the frozen descriptor with a resolved ID.
 * @throws RouteInputError when the target is not a name or another option is invalid.
 * @example prepareNamedRouteValue({ target: "orders.getOrder" })("route.get.orders");
 */
export function prepareNamedRouteValue(
  options: NamedRouteOptions,
): (id: string) => FunctionRouteDescriptor<string> {
  const name = options.target;
  if (!isDescriptorName(name))
    throw new RouteInputError(
      `Route target ${JSON.stringify(name)} is not a function's name such as "orders.getOrder"`,
    );
  const { target: _target, ...rest } = options;
  const fields = functionRouteFields(rest, undefined);
  return (id) => {
    const descriptor: Record<string, unknown> = {
      ...createDescriptorBase("route", id, rest),
      ...fields,
      targetName: name,
    };
    const lookup = namedDescriptorLookup("function", name);
    Object.defineProperty(descriptor, "target", {
      enumerable: true,
      // Undefined before the bind, so copying the descriptor reads nothing; see `targetName`.
      get: () => lookup() as FunctionRefAny | undefined,
    });
    return deepFreeze(descriptor) as unknown as FunctionRouteDescriptor<string>;
  };
}
