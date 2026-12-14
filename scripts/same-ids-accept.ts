/**
 * The accepted list of the same-ID check: stored IDs a migration was allowed to move, such as the
 * template IDs `relkit migrate --accept-identity-change` moved to their words. The file
 * is a JSON object from each old stored ID to its new one. Before comparing, every place the old ID
 * appears in the earlier snapshot is renamed, so only the recorded moves are accepted.
 *
 *   bun scripts/same-ids.ts compare before.json after.json --migrated --accept moved.json
 */
import { Schema } from "effect";
import type { SameIdSnapshot } from "./same-ids.schemas.js";

/** Old stored ID to new stored ID. */
export const AcceptedIds = Schema.Record(Schema.String, Schema.String);

/** A decoded accepted list. */
export type AcceptedIds = typeof AcceptedIds.Type;

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/**
 * Renames one string: the old ID as a whole, or as a dotted or spaced part of a longer value
 * (`job.orders.export-orders-job`, `relkit.agent.<id>.invoke`, an OpenAPI line).
 * @param value - A string of the snapshot.
 * @param accepted - The accepted moves.
 * @returns The string with each accepted old ID replaced by its new one.
 */
function rename(value: string, accepted: AcceptedIds): string {
  return Object.entries(accepted).reduce(
    (text, [from, to]) =>
      text.replace(
        new RegExp(`(^|[.\\s])${escape(from)}(?=$|[.\\s])`, "gu"),
        (_, before: string) => `${before}${to}`,
      ),
    value,
  );
}

/**
 * Applies the accepted moves to a snapshot.
 * @param snapshot - The snapshot before the change.
 * @param accepted - The accepted moves.
 * @returns The snapshot with every accepted ID renamed.
 */
export function acceptMoves(snapshot: SameIdSnapshot, accepted: AcceptedIds): SameIdSnapshot {
  const walk = (value: unknown): unknown => {
    if (typeof value === "string") return rename(value, accepted);
    if (Array.isArray(value)) return value.map(walk);
    if (value !== null && typeof value === "object")
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]));
    return value;
  };
  // `walk` keeps every key and the type of every value, so the result has the snapshot's shape;
  // the comparison reads each section as a set, so order does not matter.
  return walk(snapshot) as SameIdSnapshot;
}
