/**
 * Stored IDs in a service written in the name form (design D1). A service is in the name form when
 * `service.ts` exports it by name and it declares no member map; there, every descriptor's stored
 * ID is `<service>.<word>`, the word being its `id` or its file name in camelCase, and a dotted
 * `id` is kept as written. Every other service derives and reads its IDs as before.
 */
import { camelCaseSegment, descriptorWord } from "relkit/contracts";
import { isRecord } from "./normalize-utils.js";
import type { IdentityCandidate } from "./normalize-source-identities.types.js";
import type { NormalizedDescriptor } from "./normalize-types.js";

/** Kinds whose stored ID the name form decides. Routes, jobs and the application keep theirs. */
const NAME_FORM_KINDS = new Set([
  "function",
  "constants",
  "prompt",
  "task",
  "event",
  "bucket",
  "cache",
  "tool",
  "agent",
  "channel",
  "error",
  "middleware",
  "transform",
  "email",
  "pdf",
  "notification",
]);

/** The member maps a service written in the earlier form declares. */
const MEMBER_MAPS = ["functions", "events", "tasks", "jobs"] as const;

const folderOf = (file: string): string => {
  const path = file.replaceAll("\\", "/");
  return path.slice(0, path.lastIndexOf("/") + 1);
};

/**
 * Finds the services written in the name form.
 * @param descriptors - Every descriptor of the compilation.
 * @returns Each name-form service's folder, ending with `/`, mapped to the service's name.
 */
export function nameFormServices(
  descriptors: readonly NormalizedDescriptor[],
): ReadonlyMap<string, string> {
  const services = new Map<string, string>();
  for (const descriptor of descriptors) {
    if (descriptor.kind !== "service" || descriptor.exportKind === "default") continue;
    const value = isRecord(descriptor.value) ? descriptor.value : {};
    // The evaluated service spreads its members onto itself, so its source says whether it
    // declares member maps.
    const members = descriptor.facts?.serviceMembers ?? [];
    if (members.length > 0 || MEMBER_MAPS.some((key) => isRecord(value[key]))) continue;
    const folder = folderOf(descriptor.source.file);
    const name = folder
      .split("/")
      .filter((segment) => segment !== "")
      .at(-1);
    if (name !== undefined) services.set(folder, camelCaseSegment(name));
  }
  return services;
}

/**
 * The name-form service a descriptor belongs to: the nearest such folder that holds its file.
 * @param descriptor - Descriptor to place.
 * @param services - The name-form services.
 * @returns The service's name, or undefined when the descriptor keeps the earlier derivation.
 */
export function nameFormServiceOf(
  descriptor: NormalizedDescriptor,
  services: ReadonlyMap<string, string>,
): string | undefined {
  if (!NAME_FORM_KINDS.has(descriptor.kind) || services.size === 0) return undefined;
  const file = descriptor.source.file.replaceAll("\\", "/");
  let found: { readonly folder: string; readonly name: string } | undefined;
  for (const [folder, name] of services)
    if (file.startsWith(folder) && (found === undefined || folder.length > found.folder.length))
      found = { folder, name };
  return found?.name;
}

/**
 * The stored ID of a descriptor in a name-form service.
 * @param descriptor - Descriptor of that service.
 * @param service - The service's name.
 * @returns `<service>.<word>` with a one-word `id` as written, or undefined for a dotted `id`,
 *   which is kept as written.
 */
export function nameFormId(descriptor: NormalizedDescriptor, service: string): string | undefined {
  const declared = descriptor.id.startsWith("unbound.") ? undefined : descriptor.id;
  if (declared?.includes(".")) return undefined;
  return `${service}.${declared ?? descriptorWord({ file: descriptor.source.file })}`;
}

/**
 * The key under which a one-word `id` is rewritten. A word is unique only within its service and
 * kind, so its references are matched by kind as well.
 * @param kind - The descriptor's kind.
 * @param word - The declared one-word `id`.
 * @returns The rewrite key.
 */
export const wordIdentityKey = (kind: string, word: string): string => `${kind}\0${word}`;

/**
 * Resolves a descriptor of a name-form service and records how its references are rewritten.
 * @param entry - The descriptor's identity candidate; its `resolved` ID is set.
 * @param services - The name-form services.
 * @param identities - Earlier IDs mapped to stored IDs, for an ID-less descriptor; a one-word `id`
 *   is added under its kind, unless two descriptors of one kind declare the same word.
 * @param objects - Descriptor objects mapped to stored IDs, for a one-word `id`.
 * @returns Whether the name form decided the descriptor's stored ID.
 */
export function claimNameForm(
  entry: IdentityCandidate,
  services: ReadonlyMap<string, string>,
  identities: Map<string, string>,
  objects: Map<object, string>,
): boolean {
  const service = nameFormServiceOf(entry.descriptor, services);
  const named = service === undefined ? undefined : nameFormId(entry.descriptor, service);
  if (named === undefined) return false;
  entry.resolved = named;
  if (entry.originalId.startsWith("unbound.")) {
    identities.set(entry.originalId, named);
    return true;
  }
  if (isRecord(entry.descriptor.value)) objects.set(entry.descriptor.value, named);
  const key = wordIdentityKey(entry.descriptor.kind, entry.originalId);
  const earlier = identities.get(key);
  identities.set(key, earlier === undefined || earlier === named ? named : "");
  return true;
}
