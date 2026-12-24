/**
 * How a send wakes the worker of its own process (Labs, design D8), so that a push leaves at once
 * and not at the next look. It is a hint: a worker that misses it finds the push within a second,
 * as the workers of other processes do.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";

// Shared so the worker one package copy starts is woken by the service of another. The key is what
// the mounting call keeps, as for the push entries.
const wakers = sharedAcrossCopies("push-wakers@1", () => new WeakMap<object, () => void>());

/**
 * Sets what a send of the application calls when it stored a push that may leave at once.
 * @param settings - What the mounting call keeps for the service.
 * @param wake - Wakes the worker. The send's transaction may still be open when it is called.
 */
export function onPushStored(settings: object | undefined, wake: () => void): void {
  if (settings !== undefined) wakers.set(settings, wake);
}

/**
 * Wakes the worker, when this process runs one.
 * @param settings - What the mounting call keeps for the service.
 */
export function wakePushWorker(settings: object | undefined): void {
  if (settings !== undefined) wakers.get(settings)?.();
}
