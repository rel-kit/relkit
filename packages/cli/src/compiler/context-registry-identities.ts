/** Resolved descriptor IDs by source binding, which the generated registries key their entries by. */

/**
 * Keys a descriptor by its source module and export name.
 * @param module - Authored source module.
 * @param exportName - Export binding.
 * @returns The lookup key used by `identities`.
 */
export function identityKey(module: string, exportName: string): string {
  return `${module}\0${exportName}`;
}

/**
 * The stored ID of an extracted descriptor: the ID normalization resolved for its binding, else the
 * ID it was evaluated with.
 * @param identities - Resolved IDs from `resolvedIdentities`.
 * @param entry - An extracted descriptor with its source binding.
 * @returns The stored ID.
 */
export function storedIdOf(
  identities: ReadonlyMap<string, string>,
  entry: {
    readonly descriptor: { readonly id: string };
    readonly reference: { readonly module: string };
    readonly exportName: string;
  },
): string {
  return (
    identities.get(identityKey(entry.reference.module, entry.exportName)) ?? entry.descriptor.id
  );
}

/**
 * Maps each normalized descriptor's source binding to its resolved ID, for `identities`.
 * @param descriptors - Descriptors after normalization resolved their IDs.
 * @returns Resolved IDs keyed by `<module>\0<export name>`.
 */
export function resolvedIdentities(
  descriptors: readonly {
    readonly id: string;
    readonly exportName: string;
    readonly reference?: { readonly module: string };
  }[],
): ReadonlyMap<string, string> {
  return new Map(
    descriptors.flatMap((descriptor) =>
      descriptor.reference === undefined
        ? []
        : [
            [
              identityKey(descriptor.reference.module, descriptor.exportName),
              descriptor.id,
            ] as const,
          ],
    ),
  );
}

/**
 * The public functions of a compilation, keyed as the context registry looks them up.
 * @param descriptors - Normalized descriptors with their exposure.
 * @returns `<module>\0<export name>` keys of functions exposed by a service.
 */
export function publicFunctionKeys(
  descriptors: readonly {
    readonly kind: string;
    readonly exportName: string;
    readonly exposure?: string;
    readonly reference?: { readonly module: string };
  }[],
): ReadonlySet<string> {
  return new Set(
    descriptors.flatMap((descriptor) =>
      descriptor.kind === "function" &&
      descriptor.exposure === "public" &&
      descriptor.reference !== undefined
        ? [identityKey(descriptor.reference.module, descriptor.exportName)]
        : [],
    ),
  );
}
