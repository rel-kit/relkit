/**
 * Functions whose input and output no trace may hold, because both are a user's own messages. The
 * mark is on the handler, which every copy of a descriptor keeps.
 */
import { sharedAcrossCopies } from "./package-identity.js";

const handlers = sharedAcrossCopies("unrecorded-handlers@1", () => new WeakSet<object>());

/**
 * Keeps the input and output of a handler out of its spans.
 * @param handler - The handler of a function.
 */
export function markUnrecorded(handler: object): void {
  handlers.add(handler);
}

/**
 * Whether the values of a function may be recorded.
 * @param target - What runs.
 * @returns False when its handler was marked.
 */
export function isRecorded(target: { readonly handler: object }): boolean {
  return !handlers.has(target.handler);
}
