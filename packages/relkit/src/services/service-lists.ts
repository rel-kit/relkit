/**
 * Name lists of a service (design D7): `functions: ["orders.createOrder"]` instead of a map. A list
 * has no member key, so the service object exposes no members; one call uses lists or maps.
 */
import { Effect } from "effect";
import { isDescriptorName } from "../invocation/descriptor-names.js";
import { ServiceValidationError } from "./service-error.js";

/** The option keys that take a list or a map; `middleware` takes a list only (design D16, Labs). */
export const SERVICE_LIST_KEYS = ["functions", "events", "tasks", "jobs", "middleware"] as const;

/** The lists of a list service, as stored on its descriptor. */
export type ServiceListRecord = Partial<
  Record<(typeof SERVICE_LIST_KEYS)[number], readonly string[]>
>;

/**
 * Reads the lists of a service's options.
 * @param options - The options passed to `defineService`.
 * @returns The frozen lists, or undefined when the call uses maps or neither.
 */
export const serviceListsEffect = Effect.fn("Services.lists")(function* (
  options: Readonly<Record<string, unknown>>,
) {
  if (options["middleware"] !== undefined && !Array.isArray(options["middleware"]))
    return yield* new ServiceValidationError({
      message:
        'Service middleware is a list of names, such as ["posthog.track"]; it has no map form.',
    });
  const listed = SERVICE_LIST_KEYS.filter((key) => Array.isArray(options[key]));
  if (listed.length === 0) return undefined;
  const mapped = SERVICE_LIST_KEYS.filter(
    (key) => options[key] !== undefined && !Array.isArray(options[key]),
  );
  if (mapped.length > 0)
    return yield* new ServiceValidationError({
      message: `A service lists its members or maps them, not both: ${listed.join(", ")} ${listed.length === 1 ? "is a list" : "are lists"} and ${mapped.join(", ")} ${mapped.length === 1 ? "is a map" : "are maps"}.`,
    });
  const lists: Record<string, readonly string[]> = {};
  for (const key of listed) {
    const names: readonly unknown[] = options[key] as readonly unknown[];
    for (const name of names)
      if (!isDescriptorName(name))
        return yield* new ServiceValidationError({
          message: `Service ${key} lists ${JSON.stringify(name)}, which is not a name such as "orders.createOrder".`,
        });
    lists[key] = Object.freeze([...(names as readonly string[])]);
  }
  return lists as ServiceListRecord;
});
