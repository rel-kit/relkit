/**
 * Checks the list form of `dependencies` (design D3, D6): a name must name a descriptor of its kind,
 * and a descriptor of another service must be one that service lists. Types hold every name of a
 * kind, so privacy is this check (`RELKIT_DEPENDENCY_PRIVATE`), not a type.
 */
import { nameOfStoredId } from "relkit/contracts";
import { add } from "./normalize-pass-support.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "./normalize-types.js";
import {
  isEventOnly,
  isOutsideServices,
  listOwnerId,
  LISTABLE,
  LISTED_KINDS,
  listedEntries,
  listedMembers,
  nameIndex,
  serviceOf,
  type ListedEntry,
} from "./dependency-lists.js";

/**
 * Reports each listed name that names nothing, and each that another service keeps internal.
 * @param work - Normalization state; findings append to its diagnostics.
 * @param descriptor - The declaring function or task.
 * @param dependencies - Its declared dependencies.
 * @returns Nothing; a map-form declaration is left to the earlier check.
 */
export function checkDependencyLists(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  dependencies: unknown,
): void {
  const entries = listedEntries(dependencies, work, listOwnerId(descriptor));
  if (entries === undefined) return;
  for (const listed of entries) {
    if (listed.kind === "databases") checkDatabase(work, descriptor, listed);
    else if (listed.service) checkWholeService(work, descriptor, listed);
    else checkName(work, descriptor, listed);
  }
}

/** A database entry names the default database or a database service. */
function checkDatabase(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  { entry, targets }: ListedEntry,
): void {
  if (entry === "database" || targets.length > 0) return;
  add(
    work,
    descriptor,
    NORMALIZE_CODES.missingTarget,
    `"${entry}" in databases names no database service.`,
  );
}

/** A whole-service entry names a service, and from outside only a kind a service lists. */
function checkWholeService(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  { kind, entry }: ListedEntry,
): void {
  if (!listedMembers(work).has(entry) && !hasService(work, kind, entry))
    add(work, descriptor, NORMALIZE_CODES.missingTarget, `"${entry}" in ${kind} names no service.`);
  else if (entry !== serviceOf(listOwnerId(descriptor)) && !LISTABLE.has(kind))
    add(
      work,
      descriptor,
      NORMALIZE_CODES.dependencyPrivate,
      `${descriptor.id} lists the ${kind} of service ${entry}, which a service keeps to itself.`,
      "error",
      undefined,
      `Call a function that ${entry} lists to use them.`,
    );
}

/** A single name names a descriptor of its kind that can be called and that its service shares. */
function checkName(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  { kind, entry, targets }: ListedEntry,
): void {
  const what = LISTED_KINDS[kind] ?? kind;
  const [target] = targets;
  if (target === undefined) {
    add(work, descriptor, NORMALIZE_CODES.missingTarget, `"${entry}" in ${kind} names no ${what}.`);
    return;
  }
  if (kind === "functions" && isEventOnly(target)) {
    add(
      work,
      descriptor,
      NORMALIZE_CODES.eventOnlyTarget,
      `${descriptor.id} lists event-only function ${entry}, which only its event runs.`,
      "error",
      target,
      "List a callable defineFunction, or publish the event.",
    );
    return;
  }
  const owner = serviceOf(target.id);
  if (owner === undefined || owner === serviceOf(listOwnerId(descriptor))) return;
  // Middleware and raw routes may name a cache, bucket, channel, agent, email or PDF, as the handle
  // `getRelkit()` gives them all; functions, events, tasks and jobs must be ones their service lists.
  if (!LISTABLE.has(kind) && isOutsideServices(descriptor)) return;
  if (!LISTABLE.has(kind)) {
    add(
      work,
      descriptor,
      NORMALIZE_CODES.dependencyPrivate,
      `${descriptor.id} lists ${entry}, a ${what} of service ${owner}, which a service keeps to itself.`,
      "error",
      target,
      `Call a function that ${owner} lists to use it.`,
    );
    return;
  }
  if (listedMembers(work).get(owner)?.has(target.id) === true) return;
  const declared = work.descriptors.find(
    (candidate) => candidate.kind === "service" && nameOfStoredId(candidate.id) === owner,
  );
  const where =
    declared?.source === undefined
      ? `the service ${owner}`
      : `${declared.source.file}:${declared.source.line}`;
  add(
    work,
    descriptor,
    NORMALIZE_CODES.dependencyPrivate,
    `${descriptor.id} lists ${entry}, which service ${owner} does not list: it is internal to ${owner}.`,
    "error",
    declared ?? target,
    `Add "${entry}" to the ${kind} of ${where}, or call a ${what} that ${owner} lists.`,
  );
}

/** Whether any name of the kind belongs to the service. */
function hasService(work: NormalizationWork, kind: string, service: string): boolean {
  return [...(nameIndex(work).get(kind)?.keys() ?? [])].some((name) =>
    name.startsWith(`${service}.`),
  );
}
