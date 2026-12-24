/**
 * Members of an imported service as the compiler sees them (design D8, Labs): instances of a
 * package's descriptors, evaluated from the import's `service.ts` and reached as entries of its export
 * (`module.<export>["<kind>:<word>"]`). Their files are the package's, so the rules that read an
 * authored file (its directory, suffix, export name and declared `id`) do not apply to them.
 */

import { camelCaseSegment } from "relkit/contracts";
import type { GraphImportProvenance } from "relkit/graph";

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
  readonly import?: GraphImportProvenance;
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
  return {
    import: {
      package: String(record["package"]),
      version: String(record["version"]),
      export: String(record["export"]),
      packageName: String(record["packageName"]),
      ...(record["builtIn"] === true ? { builtIn: true } : {}),
    },
  };
}

/**
 * The ID of an import's service: its folder in camelCase, as `importService` names its members
 * (design D8), so `src/services/payments-eu/service.ts` is `paymentsEu`. Any other ID is kept.
 * @typeParam Id - The ID's type, kept so a defined ID stays defined.
 * @param kind - The descriptor's kind.
 * @param value - The normalized descriptor's value.
 * @param id - The ID its source gives.
 * @returns The ID the graph uses.
 */
export function importedServiceId<Id extends string | undefined>(
  kind: string,
  value: Readonly<Record<string, unknown>>,
  id: Id,
): Id {
  if (id === undefined || kind !== "service" || importProvenance(value).import === undefined)
    return id;
  return camelCaseSegment(id) as Id;
}

/**
 * The job name of an import's task: the import and the task's word, as `paymentsEuSettle`, so two
 * imports of one export each keep a job of their own, wherever the import exports the task.
 * @param taskId - The task's stored ID, such as `task.paymentsEu.settle`.
 * @param value - The task's value.
 * @returns The name; undefined for a task of the application.
 */
export function importedJobName(
  taskId: string,
  value: Readonly<Record<string, unknown>>,
): string | undefined {
  const packageName = importProvenance(value).import?.["packageName"];
  if (packageName === undefined) return undefined;
  const word = packageName.slice(packageName.indexOf(".") + 1);
  const service = taskId.replace(/^task\./u, "").split(".")[0] ?? "";
  return `${service}${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}
