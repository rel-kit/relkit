/**
 * The members a built export carries (design D8, Labs). The library build makes each built `export.ts`
 * import the modules of its service's members and attach them here with their names, so an importing
 * application reaches every member from the export it imports, without reading the package's files.
 * The store is shared across package copies.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { ExportedServiceAny } from "./export-service.types.js";

/**
 * One member of a built export: its name in the package, its kind and the module that defines it.
 * @experimental
 */
export interface ExportMemberEntry {
  /** The member's name in the package, such as `moyasar.charge`. */
  readonly name: string;
  /** Its kind, such as `function`. */
  readonly kind: string;
  /** The built module that exports it. */
  readonly module: Readonly<Record<string, unknown>>;
}

/**
 * A member found in its module: the entry and the descriptor it names.
 * @experimental
 */
export interface ExportMember {
  /** The member's name in the package. */
  readonly name: string;
  /** Its kind. */
  readonly kind: string;
  /** The package's own descriptor; never bound in an importing application. */
  readonly descriptor: object;
}

/** This copy of `relkit`: a package that installs its own copy attaches its members with another. */
const THIS_COPY = Object.freeze({});

const members = sharedAcrossCopies(
  "exported-service-members@2",
  () =>
    new WeakMap<
      ExportedServiceAny,
      { readonly entries: readonly ExportMemberEntry[]; readonly copy: object }
    >(),
);

/**
 * Records the members of a built export; the built `export.ts` calls it.
 * @param exported - The export.
 * @param entries - Each member's name, kind and module.
 * @returns The export.
 * @example attachExportMembers(exported, [{ name: "moyasar.charge", kind: "function", module }]);
 * @experimental
 */
export function attachExportMembers<Exported extends ExportedServiceAny>(
  exported: Exported,
  entries: readonly ExportMemberEntry[],
): Exported {
  members.set(exported, { entries: Object.freeze([...entries]), copy: THIS_COPY });
  return exported;
}

/**
 * The members of a built export, each found in its module.
 * @param exported - The export.
 * @returns The members; undefined for an export that was not built as a library.
 * @throws TypeError when a module does not export the member its entry names.
 * @example exportMembersOf(exported)?.map((member) => member.name);
 * @experimental
 */
export function exportMembersOf(exported: ExportedServiceAny): readonly ExportMember[] | undefined {
  return members.get(exported)?.entries.map((entry) => ({
    name: entry.name,
    kind: entry.kind,
    descriptor: memberIn(entry),
  }));
}

/**
 * Whether a built export's members were attached by another copy of `relkit`: the package installs
 * its own copy instead of sharing the application's.
 * @param exported - The export.
 * @returns True when another copy attached them; false for this copy or an unbuilt export.
 * @experimental
 */
export function isFromOtherRuntimeCopy(exported: ExportedServiceAny): boolean {
  const attached = members.get(exported);
  return attached !== undefined && attached.copy !== THIS_COPY;
}

/** The descriptor of the entry's kind in its module: the export named by its word, else the only one. */
function memberIn(entry: ExportMemberEntry): object {
  const word = entry.name.slice(entry.name.indexOf(".") + 1);
  const ofKind = Object.entries(entry.module).filter(([, value]) => kindOf(value) === entry.kind);
  const found =
    ofKind.find(([key]) => key === word) ?? (ofKind.length === 1 ? ofKind[0] : undefined);
  if (found === undefined)
    throw new TypeError(
      `The built module of ${entry.name} exports no ${entry.kind} under ${word}.`,
    );
  return found[1] as object;
}

/** The kind a descriptor carries, on itself or on its reference. */
function kindOf(value: unknown): string | undefined {
  if (value === null || (typeof value !== "object" && typeof value !== "function"))
    return undefined;
  const candidate = value as {
    readonly kind?: unknown;
    readonly ref?: { readonly kind?: unknown };
  };
  const kind = candidate.ref?.kind ?? candidate.kind;
  return typeof kind === "string" ? kind : undefined;
}
