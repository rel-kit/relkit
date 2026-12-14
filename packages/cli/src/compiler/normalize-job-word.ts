/**
 * A job's name when it declares none (TJ-044, design D12). `defineJob` already names a job with an
 * `id` after the `id`'s last segment; a job with neither `name` nor `id` is named after its file,
 * which only the compiler knows, and its stored ID is that name, as a job's ID defaults to its name.
 * The name then meets every rule of TJ-044 like a declared one: grammar, the reserved set and
 * uniqueness across the application (`jobs/names.ts`).
 */
import { descriptorWord } from "relkit/contracts";
import { isRecord } from "./normalize-utils.js";
import type { IdentityCandidate } from "./normalize-source-identities.types.js";
import type { NormalizedDescriptor } from "./normalize-types.js";

/**
 * Gives a job with neither `name` nor `id` its file's word as its stored ID.
 * @param entry - The job's identity candidate; its `resolved` ID is set.
 * @param identities - Earlier IDs mapped to stored IDs, so references to the job are rewritten.
 * @returns Whether the candidate was such a job.
 */
export function claimJobWord(entry: IdentityCandidate, identities: Map<string, string>): boolean {
  if (entry.descriptor.kind !== "job" || !entry.originalId.startsWith("unbound.")) return false;
  const word = descriptorWord({ file: entry.descriptor.source.file });
  entry.resolved = word;
  identities.set(entry.originalId, word);
  return true;
}

/**
 * Sets the name of a job that declares none: the word of its stored ID, which is the `id`'s last
 * segment or, without an `id`, the file's word.
 * @param descriptor - The descriptor, with its stored ID resolved.
 * @param value - Its metadata after identity rewriting.
 * @returns The metadata, with `name` set for such a job.
 */
export function withJobWordName(descriptor: NormalizedDescriptor, value: unknown): unknown {
  if (descriptor.kind !== "job" || !isRecord(value)) return value;
  // `defineJob` names a job with an `id` itself; only a job with neither has an unbound name.
  const named = typeof value.name === "string" && !value.name.startsWith("unbound.");
  if (named) return value;
  return { ...value, name: descriptorWord({ id: descriptor.id, file: descriptor.source.file }) };
}
