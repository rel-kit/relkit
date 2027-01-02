/**
 * The one rule for `id` in scaffolded source: a scaffold writes it only where the service and the
 * name of the export cannot give the stored ID, and then says why in a comment above it.
 */
import type { DomainArtifact, WrittenId } from "./domain-planning.types.js";

/**
 * Where a kind gets its ID from.
 * `derived`: the service and the export name, in every service form.
 * `map`: the same, except in a service with member maps.
 * `code`: an error, whose definition needs its public code.
 * `job`: a job, whose name alone holds no service.
 */
export type IdRule = "derived" | "map" | "code" | "job";

/** Kinds whose `id` a map service cannot derive: there only a function is keyed by its member. */
const DURABLE = new Set([
  ...["event", "task", "job", "cache", "bucket", "channel", "email", "pdf", "notification"],
  // Constants and prompts derive no service prefix.
  ...["constants", "prompt"],
]);

/** Why each rule writes an `id`. */
const REASONS = {
  map: "This service maps its members, so the export name cannot give the stored ID.",
  code: "Part of the public error code that callers match on: keep it when you rename the export.",
  job: "The stored ID. A job without one is stored under its name alone, without the service.",
} as const;

/**
 * The rule of a kind that has none of its own, read from its file suffix.
 * @param fileSuffix - The suffix between the file stem and `.ts`, such as `event`.
 * @returns `map` for a kind a map service cannot name, else `derived`.
 */
export function idRuleOf(fileSuffix: string): IdRule {
  return DURABLE.has(fileSuffix) ? "map" : "derived";
}

/**
 * The `id` a scaffold writes.
 * @param rule - The rule of the kind.
 * @param nameForm - Whether the service lists its members by name.
 * @param names - The artifact's stored ID, and the name of its export.
 * @returns The ID and the reason for it; undefined when the ID is derived.
 */
export function writtenId(
  rule: IdRule,
  nameForm: boolean,
  names: { readonly id: string; readonly word: string },
): WrittenId | undefined {
  if (rule === "derived" || (rule === "map" && nameForm)) return undefined;
  return { id: rule === "code" && nameForm ? names.word : names.id, reason: REASONS[rule] };
}

/**
 * The `id` property a scaffold writes, if any, under the comment that explains it.
 * @param artifact - The artifact being written.
 * @returns Lines that start with a newline, or nothing when the ID is derived.
 */
export function idLine(artifact: DomainArtifact): string {
  const { writeId } = artifact;
  return writeId === undefined ? "" : `\n  // ${writeId.reason}\n  id: "${writeId.id}",`;
}

/**
 * The arguments of a definition that takes its value first and its `id` in a second argument.
 * @param artifact - The artifact being written.
 * @param value - Source text of the value.
 * @returns The value alone when the ID is derived, else the value and the commented `id`.
 */
export function valueArguments(artifact: DomainArtifact, value: string): string {
  const { writeId } = artifact;
  if (writeId === undefined) return value;
  const indented = value.replaceAll("\n", "\n  ");
  return `\n  ${indented},\n  // ${writeId.reason}\n  { id: "${writeId.id}" },\n`;
}
