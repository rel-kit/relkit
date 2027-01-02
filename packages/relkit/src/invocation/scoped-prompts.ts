/**
 * The prompts of each descriptor, kept beside the prompts object a handler context carries. A
 * reload of `relkit dev` evaluates a prompt file while requests run, and the name index then gives
 * the new descriptor; a listed prompt read from here keeps the value its invocation started with.
 */
import { sharedAcrossCopies } from "./package-identity.js";

/** Prompt values by the stored ID of their descriptor. */
export type ScopedPrompts = ReadonlyMap<string, string | readonly string[]>;

// Shared so the engine of one package copy finds what the resolver of another recorded.
const scopes = sharedAcrossCopies("scoped-prompts@1", () => new WeakMap<object, ScopedPrompts>());

/**
 * Records the value of each prompt for one resolved prompts object.
 * @param prompts - The prompts object a handler context carries.
 * @param scoped - The same prompts by stored ID.
 */
export function recordScopedPrompts(prompts: object, scoped: ScopedPrompts): void {
  scopes.set(prompts, scoped);
}

/**
 * The prompts recorded for a prompts object.
 * @param prompts - The prompts object a handler context carries, if it has one.
 * @returns Values by stored ID; undefined when no resolver recorded them, as in a test's own object.
 */
export function scopedPromptsOf(prompts: object | undefined): ScopedPrompts | undefined {
  return prompts === undefined ? undefined : scopes.get(prompts);
}
