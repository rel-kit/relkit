/**
 * The members a built export carries (design D8, Labs). The library build makes each built `export.ts`
 * import the modules of its service's members and attach them here with their names, so an importing
 * application reaches every member from the export it imports, without reading the package's files.
 * The store is shared across package copies. The built `export.ts` also gives its own URL, so the
 * check can tell whether the package resolves the application's `relkit` (design D20).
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

const members = sharedAcrossCopies(
  "exported-service-members@3",
  () =>
    new WeakMap<
      ExportedServiceAny,
      { readonly entries: readonly ExportMemberEntry[]; readonly url: string | undefined }
    >(),
);

/**
 * Records the members of a built export; the built `export.ts` calls it.
 * @param exported - The export.
 * @param entries - Each member's name, kind and module.
 * @param url - The URL of the built `export.ts`, `import.meta.url`.
 * @returns The export.
 * @example attachExportMembers(exported, [{ name: "moyasar.charge", kind: "function", module }]);
 * @experimental
 */
export function attachExportMembers<Exported extends ExportedServiceAny>(
  exported: Exported,
  entries: readonly ExportMemberEntry[],
  url?: string,
): Exported {
  members.set(exported, { entries: Object.freeze([...entries]), url });
  return exported;
}

/**
 * The members of a built export, each found in its module.
 * @param exported - The export.
 * @returns The members, without the jobs that tasks make; undefined for an export that was not
 * built as a library.
 * @throws TypeError when a module does not export the member its entry names.
 * @example exportMembersOf(exported)?.map((member) => member.name);
 * @experimental
 */
export function exportMembersOf(exported: ExportedServiceAny): readonly ExportMember[] | undefined {
  return members.get(exported)?.entries.flatMap((entry) =>
    // A task's `job` option makes its job: the task's instance makes the import's job.
    isTaskJob(entry) ? [] : [{ name: entry.name, kind: entry.kind, descriptor: memberIn(entry) }],
  );
}

/**
 * Whether a job entry is made by its task's `job` option: its module exports no job, and a task
 * there has the option.
 * @param entry - A member entry of the built export.
 * @returns True for a job the task's instance makes.
 */
function isTaskJob(entry: ExportMemberEntry): boolean {
  if (entry.kind !== "job") return false;
  const values = Object.values(entry.module);
  return (
    !values.some((value) => kindOf(value) === "job") &&
    values.some(
      (value) =>
        kindOf(value) === "task" && (value as { readonly job?: unknown }).job !== undefined,
    )
  );
}

/**
 * Where a built export lives.
 * @param exported - The export.
 * @returns The URL of its built `export.ts`; undefined for an unbuilt export or an older build.
 * @experimental
 */
export function exportLocationOf(exported: ExportedServiceAny): string | undefined {
  return members.get(exported)?.url;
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
