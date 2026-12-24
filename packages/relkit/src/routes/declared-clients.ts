/**
 * Validates the `dependencies` of middleware and a raw route (design D9) when they are defined: lists
 * of names by kind, the list form only, without constants and prompts. The runtime builds the clients
 * from the copy this returns, and the compiler reads it for graph edges.
 */
import type { DeclaredClientList } from "./declared-clients.types.js";
import { RouteInputError } from "./route-observability.js";

/** The kinds middleware and a raw route may list. */
const DECLARED_KINDS: ReadonlySet<string> = new Set([
  "functions",
  "tasks",
  "jobs",
  "events",
  "channels",
  "buckets",
  "cache",
  "agents",
  "emails",
  "pdfs",
  "notifications",
  "databases",
  "hooks",
]);

/**
 * Copies a declared list after checking its shape.
 * @param value - The authored `dependencies`.
 * @returns A frozen copy, each kind a frozen array of names.
 * @throws RouteInputError for a value that is not lists of names, or an unknown kind.
 * @example declaredClientList({ jobs: ["orders.exportOrders"] });
 */
export function declaredClientList(value: unknown): DeclaredClientList {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new RouteInputError("dependencies must be an object of name lists");
  const copy: Record<string, readonly string[]> = {};
  for (const [kind, list] of Object.entries(value)) {
    if (!DECLARED_KINDS.has(kind))
      throw new RouteInputError(
        `dependencies cannot list ${kind}; the kinds are ${[...DECLARED_KINDS].join(", ")}`,
      );
    if (!Array.isArray(list) || !list.every((name) => typeof name === "string"))
      throw new RouteInputError(`dependencies.${kind} must be a list of names`);
    copy[kind] = Object.freeze([...list]);
  }
  return Object.freeze(copy);
}
