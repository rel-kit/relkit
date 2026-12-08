/**
 * Checks the `hooks` and `audit` options of an entity (Labs).
 * @experimental Labs: entity hooks and the audit trail can change in any release.
 */
import type { EntityHooksRuntime } from "./entity-hooks.types.js";

/** The hook names an entity may declare. */
export const HOOK_NAMES = new Set([
  ...["beforeInsert", "afterInsert", "beforeUpdate", "afterUpdate"],
  ...["beforeUpsert", "afterUpsert", "beforeDelete", "afterDelete"],
]);

/**
 * Validates the options.
 * @param name - The entity name, for messages.
 * @param options - The authored `hooks` and `audit`.
 * @returns The run-time fields; empty when neither is set.
 * @throws TypeError for an unknown hook, a hook that is not a function, or an `audit` that is not a
 * boolean.
 */
export function entityLifecycleOptions(
  name: string,
  options: { readonly hooks?: unknown; readonly audit?: unknown },
): { readonly hooks?: EntityHooksRuntime; readonly audit?: true } {
  const { hooks, audit } = options;
  if (audit !== undefined && typeof audit !== "boolean")
    throw new TypeError(`Entity ${name} audit must be true or false`);
  if (hooks !== undefined) {
    if (typeof hooks !== "object" || hooks === null || Array.isArray(hooks))
      throw new TypeError(`Entity ${name} hooks must be an object of hook functions`);
    for (const [key, hook] of Object.entries(hooks)) {
      if (!HOOK_NAMES.has(key))
        throw new TypeError(
          `Entity ${name} has an unknown hook "${key}"; use ${[...HOOK_NAMES].join(", ")}`,
        );
      if (typeof hook !== "function")
        throw new TypeError(`Entity ${name} hook ${key} must be a function`);
    }
  }
  return {
    ...(hooks === undefined ? {} : { hooks: Object.freeze({ ...hooks }) as EntityHooksRuntime }),
    ...(audit === true ? { audit: true as const } : {}),
  };
}
