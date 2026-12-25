/**
 * `RELKIT_ID_FORMAT`: an `id` that is not one camelCase word (design D1). It keeps working as
 * written; the finding says whether the word gives the same stored ID and, where it does not, what is
 * keyed by the stored ID and how `relkit migrate --accept-identity-change` moves it.
 */
import { isImportedMember } from "./imported-members.js";
import { camelCaseSegment, descriptorWord } from "relkit/contracts";
import { add } from "./normalize-pass-utils.js";
import { nameFormServiceOf } from "./normalize-name-form.js";
import type { IdentityCandidate } from "./normalize-source-identities.types.js";
import type { NormalizationWork } from "./normalize-types.js";

/** The code of an `id` that is not one word. */
export const ID_FORMAT = "RELKIT_ID_FORMAT";

/** Kinds whose `id` the finding covers: every authored kind but routes, services and the app. */
const KINDS = new Set([
  "function",
  "constants",
  "prompt",
  "task",
  "job",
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

/** What is keyed by the stored ID of a kind of the second row of design D1's table. */
const KEYED: Readonly<Record<string, string>> = {
  task: "its runs and schedules",
  job: "its runs and schedules",
  event: "its recorded events and the event functions that run on it",
  cache: "its entries",
  bucket: "its objects",
  channel: "its stored messages",
  error: "its public error codes",
  agent: "its threads",
  tool: "its recorded calls",
};

/** What is keyed by an event function's stored ID: its deliveries, though its kind is `function`. */
const DELIVERIES = "its stored deliveries";

/** True for an event function, which the evaluated descriptor marks as event-only. */
function isEventFunction(descriptor: IdentityCandidate["descriptor"]): boolean {
  const value = descriptor.value as { readonly invocationMode?: unknown } | null | undefined;
  return descriptor.kind === "function" && value?.invocationMode === "event-only";
}

/**
 * Reports a declared `id` with `-`, `_` or `.` in a name-form service.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @param entry - The descriptor's identity candidate, with its declared ID.
 * @param services - The name-form services.
 * @returns Nothing; appends at most one warning, whose level `check.idFormat` sets.
 */
export function reportIdFormat(
  work: NormalizationWork,
  entry: IdentityCandidate,
  services: ReadonlyMap<string, string>,
): void {
  const { descriptor, originalId: declared } = entry;
  if (!KINDS.has(descriptor.kind) || declared.startsWith("unbound.")) return;
  if (isImportedMember(descriptor.kind, descriptor.reference)) return;
  if (!/[-_.]/.test(declared)) return;
  // In a service with member maps a word would be stored as written and move the ID; that service
  // is reported as a whole when it moves to the name form.
  const service = nameFormServiceOf(descriptor, services);
  if (service === undefined) return;
  const word = camelCaseSegment(declared.split(".").at(-1) ?? declared);
  const stored = `${service}.${word}`;
  const fileWord = descriptorWord({ file: descriptor.source.file });
  const write = word === fileWord ? `drop the id or write id: "${word}"` : `write id: "${word}"`;
  if (stored === declared) {
    add(
      work,
      descriptor,
      ID_FORMAT,
      `id "${declared}" is not one word. The word "${word}" gives the same stored ID, ${stored}.`,
      "warning",
      undefined,
      `In a service in the name form, ${write}.`,
    );
    return;
  }
  const keyed = KEYED[descriptor.kind] ?? (isEventFunction(descriptor) ? DELIVERIES : undefined);
  add(
    work,
    descriptor,
    ID_FORMAT,
    keyed === undefined
      ? `id "${declared}" is not one word. id: "${word}" stores ${stored}; nothing durable is keyed by the ID, so relkit migrate writes the word.`
      : `id "${declared}" is not one word. id: "${word}" stores ${stored}, but ${keyed} are keyed by ${declared}.`,
    "warning",
    undefined,
    keyed === undefined
      ? `Run relkit migrate, or ${write}.`
      : `Keep the id, or run relkit migrate --accept-identity-change to move it to ${stored}; ${keyed} stay under ${declared}.`,
  );
}
