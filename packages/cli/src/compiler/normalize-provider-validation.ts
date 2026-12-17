import { Effect } from "effect";
import { runCompilerSync } from "./compatibility.js";
import { observeCompiler } from "./observability.js";
import { isImportedMember } from "./imported-members.js";
import { add } from "./normalize-pass-utils.js";
import { providerMaps, selectedProviderProfile } from "./normalize-graph-app.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "./normalize-types.js";
import { connectionRequired, entryNames } from "./normalize-stores.js";
import { isRecord } from "./normalize-utils.js";

/**
 * Checks singleton provider declarations across the application.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @returns A lazy effect yielding the checked result; findings append to the workspace diagnostics.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export const validateProviderSingletonsEffect = Effect.fn("Compiler.validateProviderSingletons")(
  function* (work: NormalizationWork) {
    const apps = work.descriptors.filter((entry) => entry.kind === "app");
    for (const descriptor of apps.slice(1)) {
      add(
        work,
        descriptor,
        NORMALIZE_CODES.appDuplicate,
        "Exactly one application config may be exported.",
      );
    }
    const auth = work.descriptors.filter((entry) => {
      const value = isRecord(entry.value) ? entry.value : {};
      return entry.kind === "route" && isRecord(value.auth) && value.auth.kind === "better-auth";
    });
    for (const descriptor of auth.slice(1)) {
      add(
        work,
        descriptor,
        NORMALIZE_CODES.authDuplicate,
        "At most one Better Auth capability may be registered.",
      );
    }
    const authService = work.descriptors.some(
      (entry) => isRecord(entry.value) && entry.value.capability?.kind === "better-auth",
    );
    if (auth.length === 0 && !authService)
      for (const descriptor of work.descriptors)
        if (
          descriptor.kind === "route" &&
          isRecord(descriptor.value) &&
          descriptor.value.auth === "required"
        )
          add(
            work,
            descriptor,
            NORMALIZE_CODES.routeAuthUnavailable,
            'This route sets auth: "required", but the application has no Better Auth service.',
          );
  },
  (effect, work) =>
    observeCompiler("normalization", "validateProviderSingletons", effect, () => ({
      descriptors: work.descriptors.length,
      diagnostics: work.diagnostics.length,
    })),
);

/**
 * Checks singleton provider declarations across the application.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @returns The checked result after executing the Effect at the compatibility boundary.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export function validateProviderSingletons(work: NormalizationWork): void {
  return runCompilerSync(validateProviderSingletonsEffect(work));
}

/**
 * Checks a descriptor provider selection against declared profiles.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @param descriptor - Descriptor whose contract is checked.
 * @param profiles - Declared profiles for the validation.
 * @param application - Declared application for the validation.
 * @param capability - Required provider capability.
 * @param requested - Declared requested for the validation.
 * @returns A lazy effect yielding the checked result; findings append to the workspace diagnostics.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export const validateProviderProfileEffect = Effect.fn("Compiler.validateProviderProfile")(
  function* (
    work: NormalizationWork,
    descriptor: NormalizedDescriptor,
    profiles: ReadonlyMap<string, readonly string[]>,
    application: unknown,
    capability: string,
    requested: unknown,
  ) {
    const selected = selectedProviderProfile(
      application,
      capability,
      typeof requested === "string" ? requested : undefined,
    );
    if (selected !== undefined && profiles.get(selected)?.includes(capability)) return;
    if (requested === undefined && entryNames(application, capability).length > 1) {
      // An import names its entry in importService, and its own check says so.
      if (!isImportedMember(descriptor.kind, descriptor.reference))
        add(
          work,
          descriptor,
          NORMALIZE_CODES.connectionRequired,
          connectionRequired(descriptor, application, capability),
        );
      return;
    }
    add(
      work,
      descriptor,
      NORMALIZE_CODES.providerProfile,
      `Provider profile ${JSON.stringify(selected ?? requested)} does not provide ${capability}.`,
    );
  },
  (effect, work, descriptor, profiles, application, capability, requested) =>
    observeCompiler("normalization", "validateProviderProfile", effect, () => ({
      descriptors: work.descriptors.length,
      diagnostics: work.diagnostics.length,
    })),
);

/**
 * Checks a descriptor provider selection against declared profiles.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @param descriptor - Descriptor whose contract is checked.
 * @param profiles - Declared profiles for the validation.
 * @param application - Declared application for the validation.
 * @param capability - Required provider capability.
 * @param requested - Declared requested for the validation.
 * @returns The checked result after executing the Effect at the compatibility boundary.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export function validateProviderProfile(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  profiles: ReadonlyMap<string, readonly string[]>,
  application: unknown,
  capability: string,
  requested: unknown,
): void {
  return runCompilerSync(
    validateProviderProfileEffect(work, descriptor, profiles, application, capability, requested),
  );
}
