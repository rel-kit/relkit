import { Effect } from "effect";
import { importedServiceId } from "./imported-members.js";
import { runCompilerSync } from "./compatibility.js";
import { observeCompiler } from "./observability.js";
import type { IdentityCandidate } from "./normalize-source-identities.types.js";
import {
  encodeSourceId,
  encodeErrorIdEffect,
  encodeSourceIdEffect,
} from "./discovery/source-id.js";
import { add } from "./normalize-pass-utils.js";
import { isRecord } from "./normalize-utils.js";
import {
  addServiceMemberIdentitiesEffect,
  addNestedErrorIdentitiesEffect,
} from "./normalize-source-identities-members.js";
import { rewriteIdentityRef, rewriteIdentityValues } from "./normalize-identity-rewrite.js";
import { claimNameForm, nameFormServices } from "./normalize-name-form.js";
import { reportIdFormat } from "./normalize-id-format.js";
import { claimJobWord, withJobWordName } from "./normalize-job-word.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "./normalize-types.js";
const SOURCE_SCOPED_KINDS = new Set([
  "app",
  "constants",
  "prompt",
  "function",
  "route",
  "service",
  "tool",
  "agent",
  "error",
  "middleware",
  "transform",
]);
/**
 * Resolves source-derived descriptor identities and rewrites their references.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @param descriptors - Ordered descriptors to normalize.
 * @returns A lazy effect yielding the checked result; findings append to the workspace diagnostics.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export const normalizeSourceIdentitiesEffect = Effect.fn("Compiler.normalizeSourceIdentities")(
  function* (work: NormalizationWork, descriptors: readonly NormalizedDescriptor[]) {
    const candidates = descriptors.map(candidate);
    const identities = new Map<string, string>();
    const objects = new Map<object, string>();
    const services = nameFormServices(descriptors);
    yield* Effect.forEach(
      candidates,
      (entry) =>
        Effect.gen(function* () {
          reportIdFormat(work, entry, services);
          if (claimNameForm(entry, services, identities, objects)) return;
          if (claimJobWord(entry, identities)) return;
          if (!entry.inferred) return requireId(work, entry.descriptor);
          const resolved = yield* deriveEffect(entry.descriptor, work);
          if (entry.descriptor.kind === "error")
            reportErrorIdRequired(work, entry.descriptor, resolved);
          if (resolved === undefined) {
            if (entry.descriptor.kind === "error") return;
            add(
              work,
              entry.descriptor,
              NORMALIZE_CODES.identityAmbiguous,
              `Cannot infer a stable ${entry.descriptor.kind} ID from this source binding.`,
              "error",
              undefined,
              "Provide an explicit id or export/bind the descriptor in a statically identifiable form.",
            );
            return;
          }
          entry.resolved = resolved;
          identities.set(entry.originalId, resolved);
        }),
      { discard: true },
    );
    // Errors declared inside another definition's file; a standalone error was reported above.
    for (const { descriptor } of candidates.filter((entry) => entry.descriptor.kind !== "error"))
      for (const binding of descriptor.facts?.errorBindings ?? [])
        if (binding.id === "omitted")
          reportErrorIdRequired(
            work,
            descriptor,
            yield* encodeErrorIdEffect(descriptor.source.file, binding.binding),
            binding.binding,
          );
    yield* addServiceMemberIdentitiesEffect(candidates, identities);
    yield* addNestedErrorIdentitiesEffect(candidates, identities);
    return descriptors.map((descriptor, index) => {
      const entry = candidates[index]!;
      const resolved = entry.resolved ?? descriptor.id;
      const rewritten = rewriteIdentityValues(descriptor.value, identities, new Set(), objects);
      const value =
        isRecord(rewritten) && entry.resolved !== undefined
          ? {
              ...rewritten,
              id: resolved,
              ref: rewriteIdentityRef(rewritten.ref, identities, descriptor.kind, resolved),
            }
          : rewritten;
      return {
        ...descriptor,
        id: resolved,
        identity:
          entry.inferred ||
          (entry.resolved !== undefined && entry.originalId.startsWith("unbound."))
            ? ("inferred" as const)
            : ("explicit" as const),
        value: withJobWordName({ ...descriptor, id: resolved }, value),
        ...(descriptor.reference === undefined
          ? {}
          : { reference: { ...descriptor.reference, descriptorId: resolved } }),
      };
    });
  },
  (effect, work, descriptors) =>
    observeCompiler("normalization", "normalizeSourceIdentities", effect, () => ({
      descriptors: work.descriptors.length,
      diagnostics: work.diagnostics.length,
    })),
);

/**
 * Resolves source-derived descriptor identities and rewrites their references.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @param descriptors - Ordered descriptors to normalize.
 * @returns The checked result after executing the Effect at the compatibility boundary.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export function normalizeSourceIdentities(
  work: NormalizationWork,
  descriptors: readonly NormalizedDescriptor[],
): NormalizedDescriptor[] {
  return runCompilerSync(normalizeSourceIdentitiesEffect(work, descriptors));
}

/**
 * Reports an error declared without an ID; an error's ID is its public code.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @param descriptor - Error, or the descriptor that declares the error inline.
 * @param suggested - The ID earlier versions inferred, which keeps the public code unchanged.
 * @param binding - Local name of an error declared inside another definition's file.
 * @returns Nothing; appends one diagnostic.
 */
function reportErrorIdRequired(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  suggested: string | undefined,
  binding?: string,
): void {
  add(
    work,
    descriptor,
    NORMALIZE_CODES.errorIdRequired,
    `${binding === undefined ? "defineError" : `Error "${binding}"`} needs an explicit id, because an error's ID is its public code.`,
    "error",
    undefined,
    suggested === undefined
      ? "Add an id to defineError."
      : `Add id: "${suggested}" to defineError to keep its current public code.`,
  );
}

/**
 * Reports a descriptor that has no `id` outside a name-form service, where its kind needs one.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @param descriptor - Descriptor whose identity is still unbound.
 * @returns Nothing; appends at most one diagnostic.
 */
function requireId(work: NormalizationWork, descriptor: NormalizedDescriptor): void {
  if (descriptor.exportFact?.factory?.idOptional !== false) return;
  if (!descriptor.id.startsWith("unbound.")) return;
  add(
    work,
    descriptor,
    NORMALIZE_CODES.identityAmbiguous,
    `This ${descriptor.kind} has no id, and its service declares member maps.`,
    "error",
    undefined,
    "Add an id, or move the service to the name form: export it by name and list its members.",
  );
}

/**
 * Marks an identity as explicit or eligible for source inference.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @returns Identity evidence marked explicit or eligible for source inference.
 */
function candidate(descriptor: NormalizedDescriptor): IdentityCandidate {
  const factory = descriptor.exportFact?.factory;
  const presence = descriptor.exportFact?.errorBinding?.id ?? factory?.id;
  const inferred =
    SOURCE_SCOPED_KINDS.has(descriptor.kind) &&
    (presence === "omitted" ||
      ((presence !== "explicit" || descriptor.kind === "middleware") &&
        descriptor.id.startsWith("unbound.")));
  return { descriptor, originalId: descriptor.id, inferred };
}

/**
 * Selects route, service, error, or export source identity derivation.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @returns A lazy effect that selects route, service, error, or export source identity derivation; unexpected access failures remain defects.
 */
const deriveEffect = Effect.fn("Compiler.derive")(function* (
  descriptor: NormalizedDescriptor,
  work: NormalizationWork,
) {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  const fact = descriptor.exportFact;
  if (fact === undefined) return undefined;
  if (descriptor.kind === "app") return work.input.appId;
  const binding = fact?.binding ?? fact?.factory?.binding;
  if (descriptor.kind === "error" || fact?.errorBinding !== undefined) {
    const errorBinding = fact?.errorBinding?.binding ?? binding;
    return errorBinding === undefined
      ? undefined
      : yield* encodeErrorIdEffect(
          descriptor.source.file,
          errorBinding,
          undefined,
          work.input.projectRoot,
        );
  }
  if (!SOURCE_SCOPED_KINDS.has(descriptor.kind) || fact.factory?.idOptional !== true)
    return undefined;
  const route =
    descriptor.kind === "route"
      ? {
          ...(typeof value.method === "string" ? { method: value.method } : {}),
          ...(typeof value.path === "string" ? { path: value.path } : {}),
        }
      : {};
  return yield* encodeSourceIdEffect({
    kind: descriptor.kind as Parameters<typeof encodeSourceId>[0]["kind"],
    source: descriptor.source.file,
    ...(work.input.projectRoot === undefined ? {} : { projectRoot: work.input.projectRoot }),
    exportName: descriptor.exportName,
    exportKind: descriptor.exportKind,
    ...(binding === undefined ? {} : { binding }),
    ...route,
  }).pipe(Effect.map((id) => importedServiceId(descriptor.kind, value, id)));
});
