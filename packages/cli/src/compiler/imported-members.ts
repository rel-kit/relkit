/**
 * Members of an imported service as the compiler sees them (design D8, Labs): instances of a
 * package's descriptors, evaluated from the import's `service.ts` and reached as entries of its export
 * (`module.<export>["<kind>:<word>"]`). Their files are the package's, so the rules that read an
 * authored file (its directory, suffix, export name and declared `id`) do not apply to them.
 */

/** Where the manifest reaches a descriptor: an imported member is an entry of an export. */
type MemberReference = { readonly container?: string } | undefined;

/**
 * Whether a descriptor is a member of an imported service.
 * @param kind - The descriptor's kind.
 * @param reference - Where the manifest reaches it.
 * @returns True for an instance made by `importService`.
 */
export function isImportedMember(kind: string, reference: MemberReference): boolean {
  return reference?.container !== undefined && kind !== "route";
}

/**
 * The graph field of a node an import made (design D8, Labs): its package, version, export and name
 * in the package, which the evaluator records in the descriptor's metadata.
 * @param value - The normalized descriptor's value.
 * @returns `{ import }` for an imported node; empty otherwise.
 */
export function importProvenance(value: Readonly<Record<string, unknown>>): {
  readonly import?: Readonly<Record<string, string>>;
} {
  const metadata = value["metadata"];
  const found =
    value["import"] ??
    (metadata !== null && typeof metadata === "object"
      ? (metadata as Readonly<Record<string, unknown>>)["import"]
      : undefined);
  if (found === null || typeof found !== "object") return {};
  const record = found as Readonly<Record<string, unknown>>;
  const keys = ["package", "version", "export", "packageName"] as const;
  if (!keys.every((key) => typeof record[key] === "string")) return {};
  return { import: Object.fromEntries(keys.map((key) => [key, String(record[key])])) };
}
