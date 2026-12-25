/**
 * The calls that mount a service the application did not write (Labs), listed once. The compiler
 * knows them as factories; the commands that look for a mounted service in source text ask here, so
 * a call that is added is found by all of them. It loads nothing, because the check cache reads it.
 */

/** The calls, by the name a `service.ts` imports: a package's export, and RelKit's own service.
 * @experimental
 */
export const MOUNTING_CALLS = ["importService", "defineNotificationsService"] as const;

/**
 * The type of the export a call mounts by itself, where the `service.ts` names no package. The type
 * of the mounted service would be a cycle when one of its options reaches a function that uses it.
 * @experimental
 */
export const BUILT_IN_EXPORT_TYPE = 'import("relkit/notifications").NotificationsExport';

/**
 * Tells whether a module's text names a call that mounts a service, so that only such a module is
 * loaded or read further.
 * @param text - The module's source text.
 * @returns True when it names one, also in a comment.
 * @example namesMountingCall("export const payments = importService(moyasar);"); // true
 * @experimental
 */
export function namesMountingCall(text: string): boolean {
  return MOUNTING_CALLS.some((call) => text.includes(call));
}

/**
 * Tells whether a factory is a call that mounts a service.
 * @param factory - The factory's name, as the source calls it.
 * @returns True for a call of {@link MOUNTING_CALLS}.
 * @example isMountingCall("defineService"); // false
 * @experimental
 */
export function isMountingCall(factory: string): boolean {
  return (MOUNTING_CALLS as readonly string[]).includes(factory);
}
