/**
 * Members of an imported service as the compiler sees them (design D8, Labs): instances of a
 * package's descriptors, evaluated from the import's `service.ts` and reached as entries of its export
 * (`module.<export>["<kind>:<word>"]`). Their files are the package's, so the rules that read an
 * authored file (its directory, suffix, export name and declared `id`) do not apply to them.
 */

/** What tells an imported member: an entry of an export that is not a route of a route map. */
export interface MemberEvidence {
  readonly kind: string;
  readonly reference?: { readonly container?: string } | undefined;
}

/**
 * Whether a descriptor is a member of an imported service.
 * @param kind - The descriptor's kind.
 * @param reference - Where the manifest reaches it.
 * @returns True for an instance made by `importService`.
 */
export function isImportedMember(kind: string, reference: MemberEvidence["reference"]): boolean {
  return reference?.container !== undefined && kind !== "route";
}
