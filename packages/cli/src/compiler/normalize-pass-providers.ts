import { Effect } from "effect";
import { runCompilerSync } from "./compatibility.js";
import { observeCompiler } from "./observability.js";
import { providerProfiles } from "./normalize-compat.js";
import { requestedProviderProfile, selectedProviderProfile } from "./normalize-graph-app.js";
import {
  validateProviderSingletonsEffect,
  validateProviderReleaseSourcesEffect,
  validateProviderProfileEffect,
} from "./normalize-provider-validation.js";
import { add } from "./normalize-pass-utils.js";
import { checkStore, entryNames, runsInProcess } from "./normalize-stores.js";
import {
  NORMALIZE_CODES,
  type NormalizationWork,
  type NormalizedDescriptor,
} from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/**
 * Checks provider profiles, ownership, and release sources.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @returns A lazy effect that checks provider profiles, ownership, and release sources; unexpected access failures remain defects.
 * @see {@link normalizeCompilationEffect} for shared lazy composition and the execution boundary.
 */
export const passProvidersEffect = Effect.fn("Compiler.passProviders")(
  function* (work: NormalizationWork) {
    yield* validateProviderSingletonsEffect(work);
    yield* validateProviderReleaseSourcesEffect(work);
    if (!work.descriptors.some((entry) => entry.kind === "app")) return;
    const profiles = providerProfiles({
      ...work.input,
      descriptors: work.descriptors.map((entry) => entry.value),
    });
    const application = work.descriptors.find((entry) => entry.kind === "app")?.value;
    yield* Effect.forEach(
      work.descriptors,
      (descriptor) =>
        Effect.gen(function* () {
          const value = isRecord(descriptor.value) ? descriptor.value : {};
          const profileCapability =
            descriptor.kind === "agent" &&
            (value.execution === "graph" ||
              (value.model !== undefined && typeof value.model !== "string"))
              ? undefined
              : capabilityFor(descriptor.kind);
          if (profileCapability !== undefined) {
            const requested = requestedProviderProfile(descriptor.kind, value);
            const selected = selectedProviderProfile(application, profileCapability, requested);
            if (selected === undefined && requested === undefined) {
              if (runsInProcess(work, descriptor)) return;
              if (checkStore(work, descriptor, profileCapability)) return;
            }
            if (selected === undefined) {
              add(
                work,
                descriptor,
                NORMALIZE_CODES.providerProfile,
                // A named entry that does not exist is not an unqualified use.
                requested === undefined
                  ? `${descriptor.kind} "${descriptor.id}" needs a connection: ${entryList(application, profileCapability)} can serve it, and none is keyed "default".`
                  : `No entry "${requested}" serves ${profileCapability}; use one of ${entryList(application, profileCapability)}.`,
              );
              return;
            }
            const capabilities = profiles.get(selected);
            if (capabilities === undefined || !capabilities.includes(profileCapability)) {
              add(
                work,
                descriptor,
                NORMALIZE_CODES.providerProfile,
                `Provider profile "${selected}" does not provide ${profileCapability}.`,
              );
            }
          }
          if (descriptor.kind === "service") checkDatabaseService(work, descriptor, application);
          if (
            descriptor.kind === "agent" &&
            value.client !== undefined &&
            !(value.stateProfile === undefined && checkStore(work, descriptor, "agent-state"))
          ) {
            yield* validateProviderProfileEffect(
              work,
              descriptor,
              profiles,
              application,
              "agent-state",
              value.stateProfile,
            );
          }
        }),
      { discard: true },
    );
  },
  (effect, work) =>
    observeCompiler("normalization", "passProviders", effect, () => ({
      descriptors: work.descriptors.length,
      diagnostics: work.diagnostics.length,
    })),
);

/**
 * Checks provider profiles, ownership, and release sources.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @returns Nothing; updates only the supplied diagnostics, indexes, or accumulators.
 */
export function passProviders(work: NormalizationWork): void {
  return runCompilerSync(passProvidersEffect(work));
}

/**
 * Lists the entry names that serve a capability, for a check error.
 * @param application - Application descriptor metadata.
 * @param capability - Required provider capability.
 * @returns The quoted names joined with commas, or `none`.
 */
function entryList(application: unknown, capability: string): string {
  const names = entryNames(application, capability);
  return names.length === 0 ? "none" : names.map((name) => `"${name}"`).join(", ");
}

/**
 * Checks the `database` entry of a database service that opens its client from one.
 * @param work - Invocation-owned normalization state and diagnostics.
 * @param descriptor - Service descriptor.
 * @param application - Application descriptor metadata.
 * @returns Nothing; adds a diagnostic when no entry can be chosen.
 */
function checkDatabaseService(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  application: unknown,
): void {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  const capability = isRecord(value.capability) ? value.capability : {};
  if (capability.opensFrom !== "database") return;
  const requested = typeof capability.connection === "string" ? capability.connection : undefined;
  if (requested === undefined && checkStore(work, descriptor, "database")) return;
  const names = entryNames(application, "database");
  const defaults =
    isRecord(application) && isRecord(application.defaults) ? application.defaults : {};
  const selected =
    requested ??
    (typeof defaults.database === "string" ? defaults.database : undefined) ??
    (names.length === 1 ? names[0] : undefined);
  if (selected !== undefined && names.includes(selected)) return;
  add(
    work,
    descriptor,
    NORMALIZE_CODES.providerProfile,
    requested === undefined
      ? `database service "${descriptor.id}" needs a connection: ${entryList(application, "database")} can serve it, and none is keyed "default".`
      : `No entry "${requested}" serves database; use one of ${entryList(application, "database")}.`,
  );
}

/**
 * Maps a descriptor kind to its required provider capability.
 * @param kind - Descriptor or syntax category.
 * @returns The kind's provider capability, or undefined.
 */
function capabilityFor(kind: string): string | undefined {
  return (
    {
      bucket: "bucket",
      cache: "cache",
      channel: "realtime",
      job: "job",
      event: "event",
      "event-trigger": "event",
      agent: "model",
    } as Record<string, string>
  )[kind];
}
